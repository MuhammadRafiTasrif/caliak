-- Migrasi agar Kelola Pengguna bisa menandai akun superadmin. Butuh
-- migrasi_015 sudah dijalankan.
-- Database baru tidak perlu file ini (sudah ada di functions.sql). Aman
-- dijalankan ulang. Isi tabel tidak diubah.

BEGIN;

DO $$
BEGIN
    IF to_regclass('public.super_admin') IS NULL THEN
        RAISE EXCEPTION 'Jalankan migrasi_015_hapus_permintaan.sql dulu, lalu jalankan file ini lagi.';
    END IF;
END;
$$;

-- Sama dengan yang ada di functions.sql.
-- Id superadmin, untuk label "Superadmin" di Kelola Pengguna. Hanya admin
-- yang mendapat isinya; selain admin mendapat daftar kosong.
-- Database lama: jalankan migrasi_016 dulu.
CREATE OR REPLACE FUNCTION daftar_super_admin()
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT s.user_id FROM super_admin s
    JOIN profiles p ON p.id = s.user_id AND p.role = 'admin' AND p.is_verified
    WHERE is_admin();
$$;

REVOKE EXECUTE ON FUNCTION daftar_super_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION daftar_super_admin() TO authenticated;

COMMIT;
