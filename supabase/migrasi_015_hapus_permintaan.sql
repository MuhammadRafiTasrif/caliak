-- Migrasi agar superadmin bisa menghapus permintaan yang sudah disetujui
-- atau sudah diterima, dan stoknya kembali. Pemohon mendapat notifikasi
-- berisi alasannya. Butuh migrasi_013 sudah dijalankan.
-- Database baru tidak perlu file ini (sudah ada di schema.sql,
-- functions.sql, dan policies.sql). Aman dijalankan ulang.
--
-- Isi tabel yang sudah ada tidak diubah. Setelah file ini, daftarkan
-- superadmin (lihat bagian paling bawah file ini).

BEGIN;

DO $$
BEGIN
    IF to_regprocedure('public.kirim_notifikasi(uuid[], text, text, text, text)') IS NULL THEN
        RAISE EXCEPTION 'Jalankan migrasi_013_kirim_notifikasi.sql dulu, lalu jalankan file ini lagi.';
    END IF;
END;
$$;

-- Sama dengan yang ada di schema.sql.
-- Superadmin: admin yang boleh melakukan aksi paling berisiko, misalnya
-- menghapus permintaan yang sudah disetujui. Hanya diisi lewat SQL Editor,
-- tidak bisa dibaca atau diubah dari aplikasi. Tetap harus berperan admin.
CREATE TABLE IF NOT EXISTS super_admin (
    user_id    UUID PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Sama dengan yang ada di policies.sql.
ALTER TABLE super_admin ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON super_admin FROM anon, authenticated;

-- Sama dengan yang ada di functions.sql.
-- Admin yang terdaftar di tabel super_admin. Dibaca aplikasi untuk
-- menampilkan tombol khusus superadmin.
CREATE OR REPLACE FUNCTION is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT is_admin() AND EXISTS (SELECT 1 FROM super_admin WHERE user_id = auth.uid());
$$;

-- Sama dengan yang ada di functions.sql.
-- Superadmin menghapus permintaan yang sudah disetujui atau sudah diterima,
-- misalnya karena salah input atau barangnya dikembalikan. Semua barang yang
-- disetujui kembali ke stok, dicatat sebagai mutasi koreksi dengan alasannya.
-- Permintaan tidak dibuang dari database, karena mutasi stok mengacu ke
-- nomornya; statusnya menjadi 'dibatalkan' dan alasannya tampil ke pemohon.
-- Hanya superadmin (tabel super_admin), bukan semua admin.
-- Database lama: jalankan migrasi_015 dulu.
CREATE OR REPLACE FUNCTION hapus_permintaan_disetujui(
    p_request_id UUID,
    p_alasan     TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_status TEXT;
    v_nomor  TEXT;
    v_baris  RECORD;
BEGIN
    IF NOT is_super_admin() THEN
        RAISE EXCEPTION 'Hanya superadmin yang boleh menghapus permintaan yang sudah disetujui.';
    END IF;

    SELECT status, nomor INTO v_status, v_nomor FROM requests WHERE id = p_request_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Permintaan tidak ditemukan.';
    END IF;
    IF v_status NOT IN ('disetujui', 'diterima', 'selesai') THEN
        RAISE EXCEPTION 'Hanya permintaan yang sudah disetujui atau sudah diterima yang bisa dihapus di sini.';
    END IF;
    IF p_alasan IS NULL OR length(trim(p_alasan)) = 0 THEN
        RAISE EXCEPTION 'Alasan menghapus wajib diisi.';
    END IF;

    -- Kunci barang berurutan menurut id, sama dengan persetujuan.
    FOR v_baris IN
        SELECT ri.item_id, ri.jumlah, i.stok
        FROM (SELECT item_id, SUM(jumlah_disetujui)::INTEGER AS jumlah
              FROM request_items
              WHERE request_id = p_request_id AND jumlah_disetujui > 0
              GROUP BY item_id) ri
        JOIN items i ON i.id = ri.item_id
        ORDER BY ri.item_id
        FOR UPDATE OF i
    LOOP
        UPDATE items SET stok = v_baris.stok + v_baris.jumlah WHERE id = v_baris.item_id;

        INSERT INTO stock_movements
            (item_id, jenis, jumlah, saldo_sebelum, saldo_sesudah, tanggal, request_id, catatan, created_by)
        VALUES
            (v_baris.item_id, 'koreksi', v_baris.jumlah, v_baris.stok, v_baris.stok + v_baris.jumlah,
             hari_ini(), p_request_id,
             'Stok dikembalikan, ' || v_nomor || ' dihapus admin. Alasan: ' || trim(p_alasan), auth.uid());
    END LOOP;

    UPDATE requests
    SET status = 'dibatalkan',
        catatan_admin = trim(p_alasan),
        handled_by = auth.uid(),
        ada_pembaruan = true
    WHERE id = p_request_id;

    INSERT INTO request_status_logs (request_id, status, catatan, changed_by)
    VALUES (p_request_id, 'dibatalkan',
            'Dihapus admin, stok dikembalikan. Alasan: ' || trim(p_alasan), auth.uid());
END;
$$;

-- Sama dengan yang ada di functions.sql.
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
            ELSIF NEW.status = 'dibatalkan' AND OLD.status IN ('disetujui', 'diterima', 'selesai')
                  AND NEW.requester_id IS DISTINCT FROM auth.uid() THEN
                PERFORM kirim_notifikasi(ARRAY[NEW.requester_id],
                    'Permintaan ' || NEW.nomor || ' dihapus admin',
                    coalesce('Alasan: ' || left(NEW.catatan_admin, 140), 'Lihat alasannya di Permintaan Saya.'),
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

REVOKE EXECUTE ON FUNCTION hapus_permintaan_disetujui(UUID, TEXT), is_super_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION hapus_permintaan_disetujui(UUID, TEXT), is_super_admin() TO authenticated;
REVOKE EXECUTE ON FUNCTION kabari_perubahan() FROM PUBLIC, anon, authenticated;

COMMIT;

-- Mendaftarkan superadmin. Jalankan terpisah setelah bagian di atas.
-- 1. Cari akunnya:
--      SELECT nama, email, role, is_verified FROM profiles
--      WHERE nama ILIKE '%rafi%' OR nama ILIKE '%ulvi%';
-- 2. Daftarkan dengan email yang benar (harus berperan admin):
--      INSERT INTO super_admin (user_id)
--      SELECT id FROM profiles WHERE email IN ('email-pertama', 'email-kedua')
--      ON CONFLICT DO NOTHING;
-- 3. Periksa:
--      SELECT p.nama, p.email, p.role FROM super_admin s JOIN profiles p ON p.id = s.user_id;
-- Mencabut: DELETE FROM super_admin WHERE user_id = (SELECT id FROM profiles WHERE email = '...');
