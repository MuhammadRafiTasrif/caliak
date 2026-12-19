-- Migrasi agar barang yang sudah diajukan di permintaan berstatus menunggu
-- tidak bisa diminta lagi oleh orang lain. Stok gudang tidak berubah sampai
-- permintaan disetujui; yang berubah hanya jumlah yang masih bisa diminta.
-- Database baru tidak perlu file ini (sudah ada di schema.sql dan
-- functions.sql). Aman dijalankan ulang.
--
-- Isi tabel yang sudah ada tidak diubah, kecuali dua kolom baru di items
-- yang langsung dihitung dari permintaan yang sedang menunggu. File ini juga
-- memperbarui buat_permintaan dan ubah_status_permintaan.

BEGIN;

-- Sama dengan yang ada di schema.sql.
ALTER TABLE items ADD COLUMN IF NOT EXISTS stok_diajukan INTEGER NOT NULL DEFAULT 0 CHECK (stok_diajukan >= 0);
ALTER TABLE items ADD COLUMN IF NOT EXISTS stok_bisa_diminta INTEGER
    GENERATED ALWAYS AS (GREATEST(stok - stok_diajukan, 0)) STORED;

-- Sama dengan yang ada di schema.sql.
DROP TRIGGER IF EXISTS items_updated_at ON items;
-- Tidak berjalan bila yang berubah hanya stok_diajukan (dihitung otomatis
-- dari permintaan), supaya updated_at tetap menunjukkan perubahan data barang.
CREATE TRIGGER items_updated_at BEFORE UPDATE ON items
    FOR EACH ROW WHEN (OLD.stok_diajukan IS NOT DISTINCT FROM NEW.stok_diajukan)
    EXECUTE FUNCTION set_updated_at();

-- Sama dengan yang ada di functions.sql.
CREATE OR REPLACE FUNCTION hitung_stok_diajukan(p_item_ids UUID[])
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
    UPDATE items i
    SET stok_diajukan = h.jumlah
    FROM (
        SELECT x.id, COALESCE(SUM(ri.jumlah_diminta) FILTER (WHERE r.status = 'menunggu'), 0)::INTEGER AS jumlah
        FROM unnest(p_item_ids) AS x(id)
        LEFT JOIN request_items ri ON ri.item_id = x.id
        LEFT JOIN requests r ON r.id = ri.request_id
        GROUP BY x.id
    ) h
    WHERE i.id = h.id AND i.stok_diajukan IS DISTINCT FROM h.jumlah;
$$;

CREATE OR REPLACE FUNCTION perbarui_stok_diajukan()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF TG_TABLE_NAME = 'requests' THEN
        PERFORM hitung_stok_diajukan(ARRAY(SELECT item_id FROM request_items WHERE request_id = NEW.id));
    ELSIF TG_OP = 'DELETE' THEN
        PERFORM hitung_stok_diajukan(ARRAY[OLD.item_id]);
    ELSE
        PERFORM hitung_stok_diajukan(ARRAY[NEW.item_id]);
    END IF;
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS requests_stok_diajukan ON requests;
CREATE TRIGGER requests_stok_diajukan AFTER UPDATE OF status ON requests
    FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status) EXECUTE FUNCTION perbarui_stok_diajukan();
DROP TRIGGER IF EXISTS request_items_stok_diajukan ON request_items;
CREATE TRIGGER request_items_stok_diajukan AFTER INSERT OR DELETE OR UPDATE OF jumlah_diminta ON request_items
    FOR EACH ROW EXECUTE FUNCTION perbarui_stok_diajukan();

REVOKE EXECUTE ON FUNCTION hitung_stok_diajukan(UUID[]), perbarui_stok_diajukan() FROM PUBLIC, anon, authenticated;

-- Sama dengan yang ada di functions.sql.
CREATE OR REPLACE FUNCTION buat_permintaan(
    p_keperluan          TEXT,
    p_tanggal_dibutuhkan DATE,
    p_items              JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_request_id UUID;
    v_tahun      INTEGER := extract(year FROM hari_ini())::INTEGER;
    v_urut       INTEGER;
    v_baris      RECORD;
BEGIN
    IF NOT is_verified_user() THEN
        RAISE EXCEPTION 'Akun Anda belum diverifikasi Admin, sehingga belum bisa mengajukan permintaan.';
    END IF;
    IF p_keperluan IS NULL OR length(trim(p_keperluan)) = 0 THEN
        RAISE EXCEPTION 'Keperluan wajib diisi.';
    END IF;
    IF p_tanggal_dibutuhkan IS NULL OR p_tanggal_dibutuhkan < hari_ini() THEN
        RAISE EXCEPTION 'Tanggal dibutuhkan tidak boleh sebelum hari ini.';
    END IF;
    IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
        RAISE EXCEPTION 'Pilih minimal satu barang.';
    END IF;

    -- Cek setiap barang. Barang yang sama dijumlahkan jadi satu baris.
    -- Baris barang dikunci (berurutan menurut id) supaya dua permintaan yang
    -- dikirim bersamaan tidak sama-sama memakai stok yang tersisa.
    -- Yang dicek stok_bisa_diminta: stok gudang dikurangi jumlah yang sudah
    -- diajukan di permintaan lain yang masih menunggu.
    PERFORM 1 FROM items
    WHERE id IN (SELECT (x->>'item_id')::UUID FROM jsonb_array_elements(p_items) AS x)
    ORDER BY id
    FOR UPDATE;

    FOR v_baris IN
        SELECT e.item_id, e.jumlah, i.nama, i.satuan, i.is_active, i.stok, i.stok_diajukan, i.stok_bisa_diminta
        FROM (
            SELECT (x->>'item_id')::UUID AS item_id, SUM((x->>'jumlah')::INTEGER) AS jumlah
            FROM jsonb_array_elements(p_items) AS x
            GROUP BY 1
        ) e
        LEFT JOIN items i ON i.id = e.item_id
        ORDER BY e.item_id
    LOOP
        IF v_baris.jumlah IS NULL OR v_baris.jumlah <= 0 THEN
            RAISE EXCEPTION 'Jumlah setiap barang harus lebih dari 0.';
        END IF;
        IF v_baris.is_active IS NOT TRUE THEN
            RAISE EXCEPTION 'Barang "%" tidak tersedia.', COALESCE(v_baris.nama, 'yang dipilih');
        END IF;
        IF v_baris.stok = 0 THEN
            RAISE EXCEPTION 'Stok "%" habis.', v_baris.nama;
        END IF;
        IF v_baris.stok_bisa_diminta = 0 THEN
            RAISE EXCEPTION 'Barang "%" belum bisa diminta: seluruh stoknya (% %) sudah diajukan di permintaan lain yang menunggu persetujuan admin.',
                v_baris.nama, v_baris.stok, v_baris.satuan;
        END IF;
        IF v_baris.jumlah > v_baris.stok_bisa_diminta THEN
            RAISE EXCEPTION 'Barang "%" hanya bisa diminta % % lagi: % % sudah diajukan di permintaan lain yang menunggu persetujuan admin.',
                v_baris.nama, v_baris.stok_bisa_diminta, v_baris.satuan, v_baris.stok_diajukan, v_baris.satuan;
        END IF;
    END LOOP;

    -- Nomor urut per tahun. ON CONFLICT mengunci baris tahun tersebut,
    -- jadi dua permintaan bersamaan tidak akan mendapat nomor yang sama.
    INSERT INTO request_counters (tahun, terakhir) VALUES (v_tahun, 1)
    ON CONFLICT (tahun) DO UPDATE SET terakhir = request_counters.terakhir + 1
    RETURNING terakhir INTO v_urut;

    INSERT INTO requests (nomor, requester_id, keperluan, tanggal_dibutuhkan)
    VALUES ('REQ-' || v_tahun || '-' || lpad(v_urut::TEXT, 4, '0'),
            auth.uid(), trim(p_keperluan), p_tanggal_dibutuhkan)
    RETURNING id INTO v_request_id;

    INSERT INTO request_items (request_id, item_id, jumlah_diminta)
    SELECT v_request_id, (e->>'item_id')::UUID, SUM((e->>'jumlah')::INTEGER)
    FROM jsonb_array_elements(p_items) AS e
    GROUP BY 2;

    INSERT INTO request_status_logs (request_id, status, catatan, changed_by)
    VALUES (v_request_id, 'menunggu', 'Permintaan diajukan', auth.uid());

    RETURN v_request_id;
END;
$$;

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
            SELECT ri.jumlah_disetujui, i.nama
            FROM request_items ri JOIN items i ON i.id = ri.item_id
            WHERE ri.request_id = p_request_id
        LOOP
            IF v_baris.jumlah_disetujui < 0 THEN
                RAISE EXCEPTION 'Jumlah disetujui untuk "%" tidak boleh negatif.', v_baris.nama;
            END IF;
        END LOOP;

        IF NOT EXISTS (SELECT 1 FROM request_items
                       WHERE request_id = p_request_id AND jumlah_disetujui > 0) THEN
            RAISE EXCEPTION 'Minimal satu barang harus disetujui. Jika tidak ada, tolak permintaan ini.';
        END IF;

        -- Penyerahan: kurangi stok. Baris barang dikunci berurutan menurut id
        -- agar tidak saling menunggu (deadlock) dengan transaksi lain, dan
        -- stok dicek ulang setelah dikunci.
        -- Batasnya stok gudang dikurangi jumlah yang diajukan permintaan lain
        -- yang masih menunggu, supaya jatah mereka tetap ada.
        FOR v_baris IN
            SELECT ri.item_id, ri.jumlah_disetujui AS jumlah, i.nama, i.satuan, i.stok,
                   i.stok_diajukan - COALESCE((SELECT SUM(x.jumlah_diminta) FROM request_items x
                                               WHERE x.request_id = p_request_id AND x.item_id = ri.item_id), 0) AS diajukan_lain
            FROM request_items ri JOIN items i ON i.id = ri.item_id
            WHERE ri.request_id = p_request_id AND ri.jumlah_disetujui > 0
            ORDER BY ri.item_id
            FOR UPDATE OF i
        LOOP
            IF v_baris.jumlah > v_baris.stok THEN
                RAISE EXCEPTION 'Stok "%" saat ini hanya %, kurangi jumlah yang disetujui.',
                    v_baris.nama, v_baris.stok;
            END IF;
            IF v_baris.jumlah > v_baris.stok - GREATEST(v_baris.diajukan_lain, 0) THEN
                RAISE EXCEPTION 'Stok "%" yang bisa disetujui hanya % %: % % sudah diajukan di permintaan lain yang menunggu. Kurangi jumlahnya, atau proses permintaan lain itu dulu.',
                    v_baris.nama, GREATEST(v_baris.stok - GREATEST(v_baris.diajukan_lain, 0), 0), v_baris.satuan,
                    v_baris.diajukan_lain, v_baris.satuan;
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

-- Isi awal dari permintaan yang sedang menunggu.
SELECT hitung_stok_diajukan(ARRAY(SELECT id FROM items));

COMMIT;
