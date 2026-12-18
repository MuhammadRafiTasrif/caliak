-- Migrasi untuk database yang dibuat sebelum ada status 'diterima'. Database
-- baru tidak perlu file ini (sudah ada di schema.sql dan functions.sql).
-- Aman dijalankan ulang.
--
-- Isi tabel tidak diubah. Permintaan yang sudah disetujui tetap 'disetujui'
-- sampai pemohon atau admin menandainya diterima. File ini hanya menambah
-- 'diterima' ke daftar status yang boleh dipakai dan membuat satu fungsi baru.

BEGIN;

-- Aturan status lama dibuang lalu dibuat lagi dengan 'diterima'. Dicari lewat
-- isinya, bukan namanya, karena namanya dibuat otomatis oleh Postgres.
DO $$
DECLARE
    v_nama TEXT;
BEGIN
    FOR v_nama IN
        SELECT conname FROM pg_constraint
        WHERE conrelid = 'public.requests'::regclass
          AND contype = 'c'
          AND pg_get_constraintdef(oid) LIKE '%status%'
    LOOP
        EXECUTE format('ALTER TABLE public.requests DROP CONSTRAINT %I', v_nama);
    END LOOP;
END $$;

ALTER TABLE requests ADD CONSTRAINT requests_status_check
    CHECK (status IN ('menunggu', 'disetujui', 'diterima', 'ditolak', 'selesai', 'dibatalkan'));

-- Sama dengan yang ada di functions.sql.
CREATE OR REPLACE FUNCTION tandai_diterima(
    p_request_id UUID,
    p_catatan    TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_status  TEXT;
    v_pemohon UUID;
    v_admin   BOOLEAN := is_admin();
BEGIN
    SELECT status, requester_id INTO v_status, v_pemohon
    FROM requests WHERE id = p_request_id
    FOR UPDATE;

    IF NOT FOUND OR (v_pemohon IS DISTINCT FROM auth.uid() AND NOT v_admin) THEN
        RAISE EXCEPTION 'Permintaan tidak ditemukan.';
    END IF;
    IF v_status <> 'disetujui' THEN
        RAISE EXCEPTION 'Hanya permintaan berstatus disetujui yang bisa ditandai diterima.';
    END IF;

    UPDATE requests
    SET status = 'diterima',
        ada_pembaruan = ada_pembaruan OR v_pemohon IS DISTINCT FROM auth.uid()
    WHERE id = p_request_id;

    INSERT INTO request_status_logs (request_id, status, catatan, changed_by)
    VALUES (p_request_id, 'diterima',
            COALESCE(NULLIF(trim(p_catatan), ''),
                     CASE WHEN v_pemohon = auth.uid() THEN 'Barang diterima pemohon'
                          ELSE 'Ditandai diterima oleh admin' END),
            auth.uid());
END;
$$;

REVOKE EXECUTE ON FUNCTION tandai_diterima(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION tandai_diterima(UUID, TEXT) TO authenticated;

COMMIT;
