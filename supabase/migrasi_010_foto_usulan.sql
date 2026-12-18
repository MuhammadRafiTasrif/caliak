-- Migrasi untuk database yang dibuat sebelum usulan pengadaan bisa diberi foto.
-- Butuh migrasi_008 (tabel usulan_pengadaan) sudah dijalankan. Database baru
-- tidak perlu file ini (sudah ada di schema.sql, functions.sql, dan
-- policies.sql). Aman dijalankan ulang.
--
-- Isi tabel tidak diubah. File ini menambah satu kolom kosong, mengganti
-- buat_usulan dengan versi yang menerima foto (panggilan lama tetap jalan),
-- dan mengizinkan pengguna mengunggah foto ke foldernya sendiri.

BEGIN;

-- Sama dengan yang ada di schema.sql.
ALTER TABLE usulan_pengadaan ADD COLUMN IF NOT EXISTS foto_url TEXT;

-- Sama dengan yang ada di functions.sql.
-- Versi tanpa p_foto_url dihapus dulu: bila keduanya ada, panggilan tanpa
-- foto jadi ambigu.
DROP FUNCTION IF EXISTS buat_usulan(UUID, TEXT, TEXT, INTEGER, TEXT, TEXT);
CREATE OR REPLACE FUNCTION buat_usulan(
    p_item_id     UUID,
    p_nama_barang TEXT,
    p_spesifikasi TEXT,
    p_jumlah      INTEGER,
    p_satuan      TEXT,
    p_keperluan   TEXT,
    p_foto_url    TEXT DEFAULT NULL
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
    -- Hanya foto di folder pengguna sendiri, supaya admin tidak diarahkan ke
    -- gambar dari situs lain.
    IF p_foto_url IS NOT NULL AND (
        length(p_foto_url) > 500
        OR p_foto_url !~ ('^https?://[^\s]+/storage/v1/object/public/foto-barang/usulan/' || auth.uid()::TEXT || '/[^/\s]+$')
    ) THEN
        RAISE EXCEPTION 'Alamat foto tidak sah. Unggah ulang fotonya.';
    END IF;

    INSERT INTO usulan_counters (tahun, terakhir) VALUES (v_tahun, 1)
    ON CONFLICT (tahun) DO UPDATE SET terakhir = usulan_counters.terakhir + 1
    RETURNING terakhir INTO v_urut;
    v_nomor := 'USL-' || v_tahun || '-' || lpad(v_urut::TEXT, 4, '0');

    INSERT INTO usulan_pengadaan
        (nomor, requester_id, item_id, nama_barang, spesifikasi, jumlah, satuan, keperluan, foto_url)
    VALUES
        (v_nomor, auth.uid(), p_item_id, v_nama, NULLIF(trim(p_spesifikasi), ''), p_jumlah, v_satuan, trim(p_keperluan), p_foto_url);

    INSERT INTO usulan_status_logs (usulan_id, status, catatan, changed_by)
    SELECT id, 'diajukan', 'Usulan diajukan', auth.uid() FROM usulan_pengadaan WHERE nomor = v_nomor;

    RETURN v_nomor;
END;
$$;

REVOKE EXECUTE ON FUNCTION buat_usulan(UUID, TEXT, TEXT, INTEGER, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION buat_usulan(UUID, TEXT, TEXT, INTEGER, TEXT, TEXT, TEXT) TO authenticated;

-- Sama dengan yang ada di policies.sql.
DROP POLICY IF EXISTS "foto-barang: pengguna mengunggah foto usulan" ON storage.objects;
CREATE POLICY "foto-barang: pengguna mengunggah foto usulan"
    ON storage.objects FOR INSERT TO authenticated
    WITH CHECK (
        bucket_id = 'foto-barang'
        AND (storage.foldername(name))[1] = 'usulan'
        AND (storage.foldername(name))[2] = auth.uid()::TEXT
        AND public.is_verified_user()
    );

-- Untuk membersihkan foto bila usulannya gagal dikirim. Foto yang sudah
-- dipakai usulan tidak bisa dihapus pemiliknya.
DROP POLICY IF EXISTS "foto-barang: pengguna menghapus foto usulan yang belum dipakai" ON storage.objects;
CREATE POLICY "foto-barang: pengguna menghapus foto usulan yang belum dipakai"
    ON storage.objects FOR DELETE TO authenticated
    USING (
        bucket_id = 'foto-barang'
        AND (storage.foldername(name))[1] = 'usulan'
        AND (storage.foldername(name))[2] = auth.uid()::TEXT
        AND NOT EXISTS (
            SELECT 1 FROM public.usulan_pengadaan u
            WHERE u.foto_url LIKE '%/foto-barang/' || name
        )
    );

COMMIT;
