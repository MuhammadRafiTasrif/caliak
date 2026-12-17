-- Migrasi untuk database yang dibuat sebelum ada Mode perbaikan.
-- Database baru tidak perlu file ini (sudah ada di schema.sql, functions.sql,
-- dan policies.sql). Aman dijalankan ulang.
--
-- File ini hanya menambah satu tabel dan dua fungsi baru. Tabel yang sudah
-- ada (barang, permintaan, mutasi, pengguna) tidak dibaca maupun diubah.

-- Selalu berisi tepat satu baris (id = true).
CREATE TABLE IF NOT EXISTS mode_perbaikan (
    id          BOOLEAN PRIMARY KEY DEFAULT true CHECK (id),
    aktif       BOOLEAN NOT NULL DEFAULT false,
    diubah_pada TIMESTAMPTZ NOT NULL DEFAULT now(),
    diubah_oleh UUID REFERENCES profiles(id) ON DELETE SET NULL
);
INSERT INTO mode_perbaikan DEFAULT VALUES ON CONFLICT (id) DO NOTHING;

-- Tanpa policy: tabel hanya bisa diakses lewat dua fungsi di bawah.
ALTER TABLE mode_perbaikan ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON mode_perbaikan FROM anon, authenticated;

-- Dibaca semua orang, termasuk yang belum login, karena halaman perbaikan
-- juga menggantikan halaman Masuk. Nama admin sengaja tidak ikut dikirim.
CREATE OR REPLACE FUNCTION status_perbaikan()
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT jsonb_build_object('aktif', aktif, 'diubah_pada', diubah_pada) FROM mode_perbaikan;
$$;

CREATE OR REPLACE FUNCTION atur_mode_perbaikan(p_aktif BOOLEAN)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    PERFORM wajib_admin();

    IF p_aktif IS NULL THEN
        RAISE EXCEPTION 'Pilih mode perbaikan dinyalakan atau dimatikan.';
    END IF;

    -- Bila statusnya sudah sama (dua admin menekan bersamaan), waktu mulai
    -- yang pertama dipertahankan.
    UPDATE mode_perbaikan
    SET aktif = p_aktif, diubah_pada = now(), diubah_oleh = auth.uid()
    WHERE aktif <> p_aktif;

    RETURN status_perbaikan();
END;
$$;

REVOKE EXECUTE ON FUNCTION status_perbaikan(), atur_mode_perbaikan(BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION status_perbaikan() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION atur_mode_perbaikan(BOOLEAN) TO authenticated;

-- Minta API Supabase mengenali fungsi baru saat ini juga.
NOTIFY pgrst, 'reload schema';
