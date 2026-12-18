-- Migrasi untuk database yang dibuat sebelum admin bisa menolak pendaftaran.
-- Database baru tidak perlu file ini (sudah ada di schema.sql dan
-- functions.sql). Aman dijalankan ulang.
--
-- Isi tabel tidak diubah. File ini menambah dua kolom kosong di profiles,
-- satu trigger, dan dua fungsi baru. Akun yang ditolak tidak dihapus.

BEGIN;

-- Sama dengan yang ada di schema.sql.

-- Diisi bila admin menolak pendaftaran akun yang belum diverifikasi.
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS ditolak_pada TIMESTAMPTZ;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS alasan_ditolak TEXT;

-- Akun yang diverifikasi tidak lagi berstatus ditolak, lewat jalan mana pun
-- verifikasinya dilakukan.
CREATE OR REPLACE FUNCTION bersihkan_penolakan()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.is_verified THEN
        NEW.ditolak_pada := NULL;
        NEW.alasan_ditolak := NULL;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_bersihkan_penolakan ON profiles;
CREATE TRIGGER profiles_bersihkan_penolakan
    BEFORE UPDATE ON profiles
    FOR EACH ROW EXECUTE FUNCTION bersihkan_penolakan();

REVOKE EXECUTE ON FUNCTION bersihkan_penolakan() FROM PUBLIC, anon, authenticated;

-- Sama dengan yang ada di functions.sql.

-- Admin menolak pendaftaran akun yang belum diverifikasi, dengan alasan.
-- Akun tidak dihapus: pemiliknya tetap bisa masuk, tetapi berhenti di
-- halaman tunggu dan membaca alasannya di sana.
CREATE OR REPLACE FUNCTION tolak_pendaftaran(p_user_id UUID, p_alasan TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_terverifikasi BOOLEAN;
BEGIN
    PERFORM wajib_admin();

    IF p_user_id = auth.uid() THEN
        RAISE EXCEPTION 'Anda tidak bisa menolak akun Anda sendiri.';
    END IF;
    IF length(trim(COALESCE(p_alasan, ''))) = 0 THEN
        RAISE EXCEPTION 'Alasan penolakan wajib diisi.';
    END IF;
    IF length(p_alasan) > 500 THEN
        RAISE EXCEPTION 'Alasan paling panjang 500 huruf.';
    END IF;

    SELECT is_verified INTO v_terverifikasi FROM profiles WHERE id = p_user_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Akun tidak ditemukan.';
    END IF;
    IF v_terverifikasi THEN
        RAISE EXCEPTION 'Akun ini sudah diverifikasi. Pakai Cabut verifikasi bila akun tidak boleh dipakai lagi.';
    END IF;

    UPDATE profiles SET ditolak_pada = now(), alasan_ditolak = trim(p_alasan) WHERE id = p_user_id;
END;
$$;

-- Admin membatalkan penolakan: akun kembali ke antrean verifikasi.
CREATE OR REPLACE FUNCTION pulihkan_pendaftaran(p_user_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    PERFORM wajib_admin();

    UPDATE profiles SET ditolak_pada = NULL, alasan_ditolak = NULL
    WHERE id = p_user_id AND ditolak_pada IS NOT NULL;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Akun ini tidak sedang ditolak.';
    END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION tolak_pendaftaran(UUID, TEXT), pulihkan_pendaftaran(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION tolak_pendaftaran(UUID, TEXT), pulihkan_pendaftaran(UUID) TO authenticated;

COMMIT;
