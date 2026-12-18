-- Migrasi untuk notifikasi web (Web Push) di HP dan komputer.
-- Database baru tidak perlu file ini (sudah ada di schema.sql, functions.sql,
-- dan policies.sql). Aman dijalankan ulang.
--
-- Isi tabel yang sudah ada tidak diubah. File ini menambah tabel
-- push_subscriptions dan dua fungsi untuk menyimpan dan melepas langganan.

BEGIN;

-- Sama dengan yang ada di schema.sql.
CREATE TABLE IF NOT EXISTS push_subscriptions (
    endpoint   TEXT PRIMARY KEY,
    user_id    UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    p256dh     TEXT NOT NULL,
    auth       TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS push_subscriptions_user_idx ON push_subscriptions(user_id);

-- Sama dengan yang ada di policies.sql.
ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON push_subscriptions FROM anon, authenticated;

-- Sama dengan yang ada di functions.sql.
CREATE OR REPLACE FUNCTION simpan_langganan_push(p_endpoint TEXT, p_p256dh TEXT, p_auth TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NOT is_verified_user() THEN
        RAISE EXCEPTION 'Akun Anda belum diverifikasi.';
    END IF;
    IF p_endpoint IS NULL OR p_endpoint NOT LIKE 'https://%' OR length(p_endpoint) > 1000
       OR coalesce(p_p256dh, '') = '' OR coalesce(p_auth, '') = '' THEN
        RAISE EXCEPTION 'Data langganan notifikasi tidak valid.';
    END IF;

    INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth)
    VALUES (p_endpoint, auth.uid(), p_p256dh, p_auth)
    ON CONFLICT (endpoint) DO UPDATE
        SET user_id = EXCLUDED.user_id, p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth, created_at = now();
END;
$$;

CREATE OR REPLACE FUNCTION hapus_langganan_push(p_endpoint TEXT)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
    DELETE FROM push_subscriptions WHERE endpoint = p_endpoint AND user_id = auth.uid();
$$;

REVOKE EXECUTE ON FUNCTION simpan_langganan_push(TEXT, TEXT, TEXT), hapus_langganan_push(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION simpan_langganan_push(TEXT, TEXT, TEXT), hapus_langganan_push(TEXT) TO authenticated;

COMMIT;
