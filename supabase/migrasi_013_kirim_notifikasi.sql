-- Migrasi agar database mengirim notifikasi ke HP saat ada permintaan atau
-- usulan baru, dan saat statusnya berubah. Butuh migrasi_012 sudah dijalankan
-- dan ekstensi pg_net sudah dinyalakan (Database > Extensions).
-- Database baru tidak perlu file ini (sudah ada di schema.sql, functions.sql,
-- dan policies.sql). Aman dijalankan ulang.
--
-- Isi tabel yang sudah ada tidak diubah. Setelah file ini, jalankan sekali
-- (ganti RAHASIA dengan nilai NOTIF_RAHASIA yang sama dengan di Vercel):
--
--   SELECT atur_notifikasi('https://caliak.vercel.app/api/kirim-notifikasi', 'RAHASIA');

BEGIN;

DO $$
BEGIN
    IF to_regclass('public.push_subscriptions') IS NULL THEN
        RAISE EXCEPTION 'Jalankan migrasi_012_notifikasi_push.sql dulu, lalu jalankan file ini lagi.';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_net') THEN
        RAISE EXCEPTION 'Nyalakan ekstensi pg_net dulu (Database > Extensions), lalu jalankan file ini lagi.';
    END IF;
END;
$$;

-- Sama dengan yang ada di schema.sql.
CREATE TABLE IF NOT EXISTS pengaturan_notifikasi (
    id      BOOLEAN PRIMARY KEY DEFAULT true CHECK (id),
    url     TEXT NOT NULL,
    rahasia TEXT NOT NULL
);

-- Sama dengan yang ada di policies.sql.
ALTER TABLE pengaturan_notifikasi ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON pengaturan_notifikasi FROM anon, authenticated;

-- Sama dengan yang ada di functions.sql.
CREATE OR REPLACE FUNCTION atur_notifikasi(p_url TEXT, p_rahasia TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF p_url IS NULL OR p_url NOT LIKE 'https://%' THEN
        RAISE EXCEPTION 'Alamat pengirim notifikasi harus diawali https://';
    END IF;
    IF length(coalesce(p_rahasia, '')) < 32 THEN
        RAISE EXCEPTION 'Rahasia notifikasi minimal 32 karakter.';
    END IF;
    INSERT INTO pengaturan_notifikasi (id, url, rahasia) VALUES (true, p_url, p_rahasia)
    ON CONFLICT (id) DO UPDATE SET url = EXCLUDED.url, rahasia = EXCLUDED.rahasia;
END;
$$;

CREATE OR REPLACE FUNCTION kirim_notifikasi(p_penerima UUID[], p_judul TEXT, p_isi TEXT, p_url TEXT, p_tag TEXT)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_atur      pengaturan_notifikasi;
    v_langganan JSONB;
BEGIN
    SELECT * INTO v_atur FROM pengaturan_notifikasi WHERE id;
    IF NOT FOUND THEN
        RETURN NULL;
    END IF;

    SELECT jsonb_agg(jsonb_build_object('endpoint', endpoint, 'p256dh', p256dh, 'auth', auth))
    INTO v_langganan
    FROM push_subscriptions
    WHERE user_id = ANY (p_penerima);
    IF v_langganan IS NULL THEN
        RETURN 0;
    END IF;

    PERFORM net.http_post(
        url := v_atur.url,
        body := jsonb_build_object('judul', p_judul, 'isi', p_isi, 'url', p_url, 'tag', p_tag, 'langganan', v_langganan),
        headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_atur.rahasia),
        timeout_milliseconds := 10000
    );
    RETURN jsonb_array_length(v_langganan);
EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'Notifikasi tidak terkirim: %', SQLERRM;
    RETURN 0;
END;
$$;

CREATE OR REPLACE FUNCTION kabari_perubahan()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_nama  TEXT;
    v_admin UUID[];
BEGIN
    BEGIN
        SELECT nama INTO v_nama FROM profiles WHERE id = NEW.requester_id;
        v_nama := coalesce(v_nama, 'Pegawai');
        v_admin := ARRAY(
            SELECT id FROM profiles
            WHERE role = 'admin' AND is_verified AND id <> NEW.requester_id
        );

        IF TG_TABLE_NAME = 'requests' THEN
            IF TG_OP = 'INSERT' THEN
                PERFORM kirim_notifikasi(v_admin,
                    'Permintaan baru ' || NEW.nomor,
                    v_nama || ': ' || left(NEW.keperluan, 140),
                    '/admin/persetujuan', 'req-' || NEW.id);
            ELSIF NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('disetujui', 'ditolak')
                  AND NEW.requester_id IS DISTINCT FROM auth.uid() THEN
                PERFORM kirim_notifikasi(ARRAY[NEW.requester_id],
                    'Permintaan ' || NEW.nomor || ' ' || NEW.status,
                    CASE NEW.status
                        WHEN 'disetujui' THEN coalesce('Catatan admin: ' || left(NEW.catatan_admin, 140),
                                                       'Lihat barang yang disetujui di Permintaan Saya.')
                        ELSE coalesce('Alasan: ' || left(NEW.catatan_admin, 140), 'Lihat alasannya di Permintaan Saya.')
                    END,
                    '/permintaan-saya', 'req-' || NEW.id);
            END IF;

        ELSIF TG_TABLE_NAME = 'usulan_pengadaan' THEN
            IF TG_OP = 'INSERT' THEN
                PERFORM kirim_notifikasi(v_admin,
                    'Usulan pengadaan baru ' || NEW.nomor,
                    v_nama || ': ' || NEW.nama_barang || ', ' || NEW.jumlah || coalesce(' ' || NEW.satuan, ''),
                    '/admin/usulan', 'usl-' || NEW.id);
            ELSIF NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('akan_dibeli', 'sudah_dibeli', 'ditolak')
                  AND NEW.requester_id IS DISTINCT FROM auth.uid() THEN
                PERFORM kirim_notifikasi(ARRAY[NEW.requester_id],
                    'Usulan ' || NEW.nomor || ' ' || CASE NEW.status
                        WHEN 'akan_dibeli' THEN 'akan dibeli PBJ'
                        WHEN 'sudah_dibeli' THEN 'sudah dibeli PBJ'
                        ELSE 'ditolak'
                    END,
                    NEW.nama_barang || CASE
                        WHEN NEW.status = 'ditolak' THEN coalesce('. Alasan: ' || left(NEW.catatan_admin, 140), '')
                        ELSE coalesce('. Catatan: ' || left(NEW.catatan_admin, 140), '')
                    END,
                    '/permintaan-saya?tab=usulan', 'usl-' || NEW.id);
            END IF;
        END IF;
    EXCEPTION WHEN OTHERS THEN
        -- Notifikasi tidak boleh menggagalkan permintaan atau persetujuan.
        RAISE WARNING 'Notifikasi dilewati: %', SQLERRM;
    END;
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS requests_notifikasi ON requests;
CREATE TRIGGER requests_notifikasi AFTER INSERT OR UPDATE OF status ON requests
    FOR EACH ROW EXECUTE FUNCTION kabari_perubahan();
DROP TRIGGER IF EXISTS usulan_notifikasi ON usulan_pengadaan;
CREATE TRIGGER usulan_notifikasi AFTER INSERT OR UPDATE OF status ON usulan_pengadaan
    FOR EACH ROW EXECUTE FUNCTION kabari_perubahan();

-- Dipanggil fungsi Vercel untuk membuang HP yang sudah tidak terdaftar
-- (aplikasi dihapus atau izin dicabut). Hanya jalan bila rahasianya benar.
CREATE OR REPLACE FUNCTION hapus_langganan_kedaluwarsa(p_rahasia TEXT, p_endpoint TEXT[])
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_jumlah INTEGER;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pengaturan_notifikasi WHERE id AND rahasia = p_rahasia) THEN
        RAISE EXCEPTION 'Tidak diizinkan.';
    END IF;
    DELETE FROM push_subscriptions WHERE endpoint = ANY (p_endpoint);
    GET DIAGNOSTICS v_jumlah = ROW_COUNT;
    RETURN v_jumlah;
END;
$$;

-- Tombol "Kirim notifikasi uji" di Profil. Mengembalikan jumlah perangkat.
CREATE OR REPLACE FUNCTION uji_notifikasi_saya()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_jumlah INTEGER;
BEGIN
    IF NOT is_verified_user() THEN
        RAISE EXCEPTION 'Akun Anda belum diverifikasi.';
    END IF;
    v_jumlah := kirim_notifikasi(ARRAY[auth.uid()], 'Notifikasi CALIAK berfungsi',
        'Pemberitahuan permintaan dan usulan akan muncul seperti ini.', '/profil', 'uji');
    IF v_jumlah IS NULL THEN
        RAISE EXCEPTION 'Pengiriman notifikasi belum diatur di database. Admin perlu menjalankan atur_notifikasi.';
    END IF;
    RETURN v_jumlah;
END;
$$;

REVOKE EXECUTE ON FUNCTION
    atur_notifikasi(TEXT, TEXT),
    kirim_notifikasi(UUID[], TEXT, TEXT, TEXT, TEXT),
    kabari_perubahan(),
    hapus_langganan_kedaluwarsa(TEXT, TEXT[]),
    uji_notifikasi_saya()
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION hapus_langganan_kedaluwarsa(TEXT, TEXT[]) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION uji_notifikasi_saya() TO authenticated;

COMMIT;
