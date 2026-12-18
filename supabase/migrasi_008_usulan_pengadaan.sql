-- Migrasi untuk database yang dibuat sebelum ada Usulan Pengadaan.
-- Database baru tidak perlu file ini (sudah ada di schema.sql, functions.sql,
-- dan policies.sql). Aman dijalankan ulang.
--
-- Isi tabel yang sudah ada tidak diubah. File ini membuat tiga tabel baru,
-- fungsi untuk mengisinya, dan memperluas tandai_permintaan_dilihat supaya
-- badge usulan ikut hilang saat pemohon membuka Permintaan Saya.

BEGIN;

-- Sama dengan yang ada di schema.sql.

-- Usulan barang yang stoknya habis (item_id terisi) atau belum ada di
-- katalog (item_id kosong). Diproses admin lewat Pengadaan Barang/Jasa (PBJ),
-- stok tidak berubah di sini: barang yang sudah dibeli dicatat lewat Barang Masuk.
CREATE TABLE IF NOT EXISTS usulan_pengadaan (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nomor         TEXT NOT NULL UNIQUE,
    requester_id  UUID NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
    item_id       UUID REFERENCES items(id) ON DELETE RESTRICT,
    nama_barang   TEXT NOT NULL CHECK (length(trim(nama_barang)) > 0),
    spesifikasi   TEXT,
    jumlah        INTEGER NOT NULL CHECK (jumlah > 0),
    satuan        TEXT NOT NULL CHECK (length(trim(satuan)) > 0),
    keperluan     TEXT NOT NULL CHECK (length(trim(keperluan)) > 0),
    status        TEXT NOT NULL DEFAULT 'diajukan'
                  CHECK (status IN ('diajukan', 'akan_dibeli', 'sudah_dibeli', 'ditolak', 'dibatalkan')),
    catatan_admin TEXT,
    handled_by    UUID REFERENCES profiles(id) ON DELETE SET NULL,
    ada_pembaruan BOOLEAN NOT NULL DEFAULT false,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Riwayat status usulan (append-only).
CREATE TABLE IF NOT EXISTS usulan_status_logs (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usulan_id  UUID NOT NULL REFERENCES usulan_pengadaan(id) ON DELETE RESTRICT,
    status     TEXT NOT NULL,
    catatan    TEXT,
    changed_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Nomor urut usulan per tahun (USL-2026-0001).
CREATE TABLE IF NOT EXISTS usulan_counters (
    tahun    INTEGER PRIMARY KEY,
    terakhir INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS usulan_requester_idx  ON usulan_pengadaan (requester_id, created_at DESC);
CREATE INDEX IF NOT EXISTS usulan_status_idx     ON usulan_pengadaan (status, created_at DESC);
CREATE INDEX IF NOT EXISTS usulan_pembaruan_idx  ON usulan_pengadaan (requester_id) WHERE ada_pembaruan;
CREATE INDEX IF NOT EXISTS usulan_logs_usulan_idx ON usulan_status_logs (usulan_id, created_at);

DROP TRIGGER IF EXISTS usulan_updated_at ON usulan_pengadaan;
CREATE TRIGGER usulan_updated_at BEFORE UPDATE ON usulan_pengadaan
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Sama dengan yang ada di functions.sql.

-- Pengguna mengusulkan pengadaan barang.
--   Barang katalog yang stoknya habis: isi p_item_id. Nama dan satuan diambil
--   dari katalog, p_nama_barang dan p_satuan diabaikan.
--   Barang yang belum ada di katalog: p_item_id NULL, nama dan satuan wajib.
-- Mengembalikan nomor usulan.
CREATE OR REPLACE FUNCTION buat_usulan(
    p_item_id     UUID,
    p_nama_barang TEXT,
    p_spesifikasi TEXT,
    p_jumlah      INTEGER,
    p_satuan      TEXT,
    p_keperluan   TEXT
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_tahun  INTEGER := extract(year FROM hari_ini())::INTEGER;
    v_urut   INTEGER;
    v_nomor  TEXT;
    v_nama   TEXT := trim(COALESCE(p_nama_barang, ''));
    v_satuan TEXT := trim(COALESCE(p_satuan, ''));
    v_barang RECORD;
BEGIN
    IF NOT is_verified_user() THEN
        RAISE EXCEPTION 'Akun Anda belum diverifikasi Admin, sehingga belum bisa mengajukan usulan.';
    END IF;
    IF p_jumlah IS NULL OR p_jumlah <= 0 THEN
        RAISE EXCEPTION 'Jumlah harus lebih dari 0.';
    END IF;
    IF p_keperluan IS NULL OR length(trim(p_keperluan)) = 0 THEN
        RAISE EXCEPTION 'Keperluan wajib diisi.';
    END IF;

    IF p_item_id IS NOT NULL THEN
        SELECT nama, satuan, stok INTO v_barang FROM items WHERE id = p_item_id AND is_active;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'Barang tidak ditemukan di katalog.';
        END IF;
        IF v_barang.stok > 0 THEN
            RAISE EXCEPTION 'Stok "%" masih ada. Ajukan lewat permintaan biasa.', v_barang.nama;
        END IF;
        v_nama := v_barang.nama;
        v_satuan := v_barang.satuan;
    ELSE
        IF length(v_nama) < 3 THEN
            RAISE EXCEPTION 'Nama barang minimal 3 huruf.';
        END IF;
        IF v_satuan = '' THEN
            RAISE EXCEPTION 'Satuan wajib diisi.';
        END IF;
    END IF;

    IF length(v_nama) > 200 OR length(v_satuan) > 30
       OR length(COALESCE(p_spesifikasi, '')) > 1000 OR length(p_keperluan) > 1000 THEN
        RAISE EXCEPTION 'Isian terlalu panjang.';
    END IF;

    INSERT INTO usulan_counters (tahun, terakhir) VALUES (v_tahun, 1)
    ON CONFLICT (tahun) DO UPDATE SET terakhir = usulan_counters.terakhir + 1
    RETURNING terakhir INTO v_urut;
    v_nomor := 'USL-' || v_tahun || '-' || lpad(v_urut::TEXT, 4, '0');

    INSERT INTO usulan_pengadaan
        (nomor, requester_id, item_id, nama_barang, spesifikasi, jumlah, satuan, keperluan)
    VALUES
        (v_nomor, auth.uid(), p_item_id, v_nama, NULLIF(trim(p_spesifikasi), ''), p_jumlah, v_satuan, trim(p_keperluan));

    INSERT INTO usulan_status_logs (usulan_id, status, catatan, changed_by)
    SELECT id, 'diajukan', 'Usulan diajukan', auth.uid() FROM usulan_pengadaan WHERE nomor = v_nomor;

    RETURN v_nomor;
END;
$$;

-- Pemohon membatalkan usulannya sendiri, hanya saat masih diajukan.
CREATE OR REPLACE FUNCTION batalkan_usulan(p_usulan_id UUID, p_catatan TEXT DEFAULT NULL)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_status  TEXT;
    v_pemohon UUID;
BEGIN
    SELECT status, requester_id INTO v_status, v_pemohon
    FROM usulan_pengadaan WHERE id = p_usulan_id
    FOR UPDATE;

    IF NOT FOUND OR v_pemohon IS DISTINCT FROM auth.uid() THEN
        RAISE EXCEPTION 'Usulan tidak ditemukan.';
    END IF;
    IF v_status <> 'diajukan' THEN
        RAISE EXCEPTION 'Usulan hanya bisa dibatalkan selama belum diproses admin.';
    END IF;

    UPDATE usulan_pengadaan SET status = 'dibatalkan' WHERE id = p_usulan_id;

    INSERT INTO usulan_status_logs (usulan_id, status, catatan, changed_by)
    VALUES (p_usulan_id, 'dibatalkan',
            COALESCE(NULLIF(trim(p_catatan), ''), 'Dibatalkan oleh pemohon'), auth.uid());
END;
$$;

-- Admin memproses usulan.
--   diajukan    -> akan_dibeli, sudah_dibeli, atau ditolak
--   akan_dibeli -> sudah_dibeli atau ditolak
-- Ditolak wajib dengan alasan. Stok tidak berubah: barang yang sudah dibeli
-- dicatat lewat Barang Masuk.
CREATE OR REPLACE FUNCTION ubah_status_usulan(p_usulan_id UUID, p_status_baru TEXT, p_catatan TEXT DEFAULT NULL)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_status TEXT;
BEGIN
    PERFORM wajib_admin();

    SELECT status INTO v_status FROM usulan_pengadaan WHERE id = p_usulan_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Usulan tidak ditemukan.';
    END IF;

    IF NOT (
        (v_status = 'diajukan' AND p_status_baru IN ('akan_dibeli', 'sudah_dibeli', 'ditolak'))
        OR (v_status = 'akan_dibeli' AND p_status_baru IN ('sudah_dibeli', 'ditolak'))
    ) THEN
        RAISE EXCEPTION 'Status usulan ini tidak bisa diubah ke %.', p_status_baru;
    END IF;
    IF p_status_baru = 'ditolak' AND length(trim(COALESCE(p_catatan, ''))) = 0 THEN
        RAISE EXCEPTION 'Alasan penolakan wajib diisi.';
    END IF;

    UPDATE usulan_pengadaan
    SET status = p_status_baru,
        catatan_admin = COALESCE(NULLIF(trim(p_catatan), ''), catatan_admin),
        handled_by = auth.uid(),
        ada_pembaruan = true
    WHERE id = p_usulan_id;

    INSERT INTO usulan_status_logs (usulan_id, status, catatan, changed_by)
    VALUES (p_usulan_id, p_status_baru, NULLIF(trim(p_catatan), ''), auth.uid());
END;
$$;

-- Hilangkan badge notifikasi setelah pemohon membuka "Permintaan Saya",
-- untuk permintaan dan usulan.
CREATE OR REPLACE FUNCTION tandai_permintaan_dilihat()
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
    UPDATE requests SET ada_pembaruan = false
    WHERE requester_id = auth.uid() AND ada_pembaruan;
    UPDATE usulan_pengadaan SET ada_pembaruan = false
    WHERE requester_id = auth.uid() AND ada_pembaruan;
$$;

REVOKE EXECUTE ON FUNCTION
    buat_usulan(UUID, TEXT, TEXT, INTEGER, TEXT, TEXT),
    batalkan_usulan(UUID, TEXT),
    ubah_status_usulan(UUID, TEXT, TEXT),
    tandai_permintaan_dilihat()
FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION
    buat_usulan(UUID, TEXT, TEXT, INTEGER, TEXT, TEXT),
    batalkan_usulan(UUID, TEXT),
    ubah_status_usulan(UUID, TEXT, TEXT),
    tandai_permintaan_dilihat()
TO authenticated;

-- Sama dengan yang ada di policies.sql.
ALTER TABLE usulan_pengadaan   ENABLE ROW LEVEL SECURITY;
ALTER TABLE usulan_status_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE usulan_counters    ENABLE ROW LEVEL SECURITY;

-- Perubahan hanya lewat fungsi di atas, jadi pengguna hanya diberi hak baca.
REVOKE ALL ON usulan_pengadaan, usulan_status_logs, usulan_counters FROM anon, authenticated;
GRANT SELECT ON usulan_pengadaan, usulan_status_logs TO authenticated;

DROP POLICY IF EXISTS "usulan: pemohon lihat miliknya, admin lihat semua" ON usulan_pengadaan;
CREATE POLICY "usulan: pemohon lihat miliknya, admin lihat semua"
    ON usulan_pengadaan FOR SELECT TO authenticated
    USING (requester_id = auth.uid() OR is_admin());

DROP POLICY IF EXISTS "log usulan: ikut hak baca usulannya" ON usulan_status_logs;
CREATE POLICY "log usulan: ikut hak baca usulannya"
    ON usulan_status_logs FOR SELECT TO authenticated
    USING (EXISTS (
        SELECT 1 FROM usulan_pengadaan u
        WHERE u.id = usulan_status_logs.usulan_id
          AND (u.requester_id = auth.uid() OR is_admin())
    ));

COMMIT;
