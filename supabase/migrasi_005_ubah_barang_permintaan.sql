-- Migrasi untuk database yang dibuat sebelum admin bisa mengganti barang dan
-- menambah jumlah saat menyetujui permintaan. Database baru tidak perlu file
-- ini (sudah ada di schema.sql dan functions.sql). Aman dijalankan ulang.
--
-- Isi tabel tidak diubah. File ini menambah satu kolom kosong di request_items,
-- melonggarkan satu aturan kolom, dan memperbarui fungsi persetujuan.

BEGIN;

-- Diisi bila admin mengganti barang: menunjuk baris yang diminta pemohon.
ALTER TABLE request_items
    ADD COLUMN IF NOT EXISTS menggantikan BIGINT UNIQUE REFERENCES request_items(id) ON DELETE CASCADE;

-- Barang pengganti tidak diminta pemohon, jadi jumlah_diminta-nya 0.
ALTER TABLE request_items DROP CONSTRAINT IF EXISTS request_items_jumlah_diminta_check;
ALTER TABLE request_items ADD CONSTRAINT request_items_jumlah_diminta_check
    CHECK (jumlah_diminta > 0 OR (jumlah_diminta = 0 AND menggantikan IS NOT NULL));

-- Sama dengan yang ada di functions.sql.
DROP FUNCTION IF EXISTS ubah_status_permintaan(UUID, TEXT, TEXT, JSONB);
CREATE OR REPLACE FUNCTION ubah_status_permintaan(
    p_request_id       UUID,
    p_status_baru      TEXT,
    p_catatan          TEXT DEFAULT NULL,
    p_jumlah_disetujui JSONB DEFAULT NULL,
    p_barang_pengganti JSONB DEFAULT NULL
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
    v_asal   BIGINT;
BEGIN
    PERFORM wajib_admin();

    SELECT status, nomor INTO v_status, v_nomor FROM requests WHERE id = p_request_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Permintaan tidak ditemukan.';
    END IF;

    IF p_status_baru = 'disetujui' THEN
        IF v_status <> 'menunggu' THEN
            RAISE EXCEPTION 'Hanya permintaan berstatus menunggu yang bisa disetujui.';
        END IF;

        UPDATE request_items ri
        SET jumlah_disetujui = COALESCE(
            (SELECT (e->>'jumlah')::INTEGER
             FROM jsonb_array_elements(COALESCE(p_jumlah_disetujui, '[]'::JSONB)) AS e
             WHERE (e->>'item_id')::UUID = ri.item_id
             LIMIT 1),
            ri.jumlah_diminta)
        WHERE ri.request_id = p_request_id;

        FOR v_baris IN
            SELECT (e->>'menggantikan')::UUID AS lama, (e->>'item_id')::UUID AS baru,
                   (e->>'jumlah')::INTEGER AS jumlah, i.nama, i.is_active
            FROM jsonb_array_elements(COALESCE(p_barang_pengganti, '[]'::JSONB)) AS e
            LEFT JOIN items i ON i.id = (e->>'item_id')::UUID
        LOOP
            IF v_baris.is_active IS NOT TRUE THEN
                RAISE EXCEPTION 'Barang pengganti "%" tidak tersedia.', COALESCE(v_baris.nama, 'tidak dikenal');
            END IF;
            IF v_baris.jumlah IS NULL OR v_baris.jumlah <= 0 THEN
                RAISE EXCEPTION 'Jumlah barang pengganti "%" harus lebih dari 0.', v_baris.nama;
            END IF;
            IF EXISTS (SELECT 1 FROM request_items
                       WHERE request_id = p_request_id AND item_id = v_baris.baru) THEN
                RAISE EXCEPTION 'Barang "%" sudah ada di permintaan ini. Ubah jumlahnya saja.', v_baris.nama;
            END IF;

            UPDATE request_items SET jumlah_disetujui = 0
            WHERE request_id = p_request_id AND item_id = v_baris.lama AND menggantikan IS NULL
            RETURNING id INTO v_asal;
            IF NOT FOUND THEN
                RAISE EXCEPTION 'Barang yang diganti tidak ada di permintaan ini.';
            END IF;

            INSERT INTO request_items (request_id, item_id, jumlah_diminta, jumlah_disetujui, menggantikan)
            VALUES (p_request_id, v_baris.baru, 0, v_baris.jumlah, v_asal);
        END LOOP;

        FOR v_baris IN
            SELECT ri.jumlah_disetujui, i.nama, i.stok
            FROM request_items ri JOIN items i ON i.id = ri.item_id
            WHERE ri.request_id = p_request_id
        LOOP
            IF v_baris.jumlah_disetujui < 0 THEN
                RAISE EXCEPTION 'Jumlah disetujui untuk "%" tidak boleh negatif.', v_baris.nama;
            END IF;
            IF v_baris.jumlah_disetujui > v_baris.stok THEN
                RAISE EXCEPTION 'Stok "%" saat ini hanya %, kurangi jumlah yang disetujui.',
                    v_baris.nama, v_baris.stok;
            END IF;
        END LOOP;

        IF NOT EXISTS (SELECT 1 FROM request_items
                       WHERE request_id = p_request_id AND jumlah_disetujui > 0) THEN
            RAISE EXCEPTION 'Minimal satu barang harus disetujui. Jika tidak ada, tolak permintaan ini.';
        END IF;

        -- Penyerahan: kurangi stok. Baris barang dikunci berurutan menurut id
        -- agar tidak saling menunggu (deadlock) dengan transaksi lain, dan
        -- stok dicek ulang setelah dikunci.
        FOR v_baris IN
            SELECT ri.item_id, ri.jumlah_disetujui AS jumlah, i.nama, i.stok
            FROM request_items ri JOIN items i ON i.id = ri.item_id
            WHERE ri.request_id = p_request_id AND ri.jumlah_disetujui > 0
            ORDER BY ri.item_id
            FOR UPDATE OF i
        LOOP
            IF v_baris.stok < v_baris.jumlah THEN
                RAISE EXCEPTION 'Stok "%" tidak cukup: tersedia %, disetujui %.',
                    v_baris.nama, v_baris.stok, v_baris.jumlah;
            END IF;

            UPDATE items SET stok = v_baris.stok - v_baris.jumlah WHERE id = v_baris.item_id;

            INSERT INTO stock_movements
                (item_id, jenis, jumlah, saldo_sebelum, saldo_sesudah, tanggal, request_id, catatan, created_by)
            VALUES
                (v_baris.item_id, 'keluar', -v_baris.jumlah, v_baris.stok, v_baris.stok - v_baris.jumlah,
                 hari_ini(), p_request_id, 'Disetujui dan diserahkan ' || v_nomor, auth.uid());
        END LOOP;

    ELSIF p_status_baru = 'ditolak' THEN
        IF v_status <> 'menunggu' THEN
            RAISE EXCEPTION 'Hanya permintaan berstatus menunggu yang bisa ditolak.';
        END IF;
        IF p_catatan IS NULL OR length(trim(p_catatan)) = 0 THEN
            RAISE EXCEPTION 'Alasan penolakan wajib diisi.';
        END IF;

    ELSE
        RAISE EXCEPTION 'Status % tidak dikenal untuk aksi ini.', p_status_baru;
    END IF;

    UPDATE requests
    SET status = p_status_baru,
        catatan_admin = COALESCE(NULLIF(trim(p_catatan), ''), catatan_admin),
        handled_by = auth.uid(),
        ada_pembaruan = true
    WHERE id = p_request_id;

    INSERT INTO request_status_logs (request_id, status, catatan, changed_by)
    VALUES (p_request_id, p_status_baru, NULLIF(trim(p_catatan), ''), auth.uid());
END;
$$;

REVOKE EXECUTE ON FUNCTION ubah_status_permintaan(UUID, TEXT, TEXT, JSONB, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION ubah_status_permintaan(UUID, TEXT, TEXT, JSONB, JSONB) TO authenticated;

COMMIT;

-- Minta API Supabase mengenali perubahan ini saat ini juga.
NOTIFY pgrst, 'reload schema';
