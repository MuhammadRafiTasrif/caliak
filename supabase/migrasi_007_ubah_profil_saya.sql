-- Migrasi untuk database yang dibuat sebelum ada halaman Profil Saya.
-- Database baru tidak perlu file ini (sudah ada di functions.sql).
-- Aman dijalankan ulang.
--
-- Isi tabel tidak diubah. File ini hanya membuat satu fungsi baru.

-- Sama dengan yang ada di functions.sql.
CREATE OR REPLACE FUNCTION ubah_profil_saya(p_nama TEXT, p_unit_kerja TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Silakan masuk dulu.';
    END IF;
    IF length(trim(COALESCE(p_nama, ''))) < 3 THEN
        RAISE EXCEPTION 'Nama lengkap minimal 3 huruf.';
    END IF;
    IF length(trim(COALESCE(p_unit_kerja, ''))) = 0 THEN
        RAISE EXCEPTION 'Unit kerja wajib diisi.';
    END IF;
    IF length(trim(p_nama)) > 120 OR length(trim(p_unit_kerja)) > 120 THEN
        RAISE EXCEPTION 'Nama dan unit kerja paling panjang 120 huruf.';
    END IF;

    UPDATE profiles
    SET nama = trim(p_nama), unit_kerja = trim(p_unit_kerja)
    WHERE id = auth.uid();
END;
$$;

REVOKE EXECUTE ON FUNCTION ubah_profil_saya(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION ubah_profil_saya(TEXT, TEXT) TO authenticated;
