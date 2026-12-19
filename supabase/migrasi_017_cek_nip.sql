-- Migrasi agar halaman Daftar bisa memberi tahu bila NIP sudah dipakai,
-- bukan pesan "Database error saving new user".
-- Database baru tidak perlu file ini (sudah ada di functions.sql). Aman
-- dijalankan ulang. Isi tabel tidak diubah.

BEGIN;

-- Sama dengan yang ada di functions.sql.
-- Dipanggil halaman Daftar sebelum signUp. NIP bersifat unik, dan bila NIP
-- sudah dipakai, Supabase hanya membalas "Database error saving new user"
-- tanpa alasan. Hanya menjawab ya atau tidak, tanpa data akunnya.
-- Database lama: jalankan migrasi_017 dulu.
CREATE OR REPLACE FUNCTION nip_sudah_terdaftar(p_nip TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (SELECT 1 FROM profiles WHERE nip = NULLIF(trim(p_nip), ''));
$$;

REVOKE EXECUTE ON FUNCTION nip_sudah_terdaftar(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION nip_sudah_terdaftar(TEXT) TO anon, authenticated;

COMMIT;
