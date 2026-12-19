-- CALIAK: fungsi RPC untuk logika stok dan status permintaan.
-- Jalankan setelah schema.sql.
--
-- Semua perubahan stok dan status lewat fungsi di file ini, supaya:
--   1. stok tidak pernah dobel dikurangi (baris barang dikunci FOR UPDATE),
--   2. setiap perubahan stok selalu punya baris di stock_movements,
--   3. hak akses dicek di dalam fungsi, bukan hanya di frontend.
--
-- Fungsi memakai SECURITY DEFINER agar bisa menulis ke tabel yang
-- tertutup untuk pengguna biasa. Karena itu setiap fungsi WAJIB
-- memeriksa siapa pemanggilnya (auth.uid()) sebelum mengubah data.
--
-- File ini aman dijalankan ulang (semua memakai CREATE OR REPLACE).

-- Tanggal hari ini menurut WIB. Server Supabase memakai UTC, jadi
-- current_date bisa tertinggal satu hari antara pukul 00.00 dan 07.00 WIB.
CREATE OR REPLACE FUNCTION hari_ini()
RETURNS DATE
LANGUAGE sql
STABLE
AS $$
    SELECT (now() AT TIME ZONE 'Asia/Jakarta')::DATE;
$$;

-- Pembantu hak akses. Juga dipakai di policies.sql.
CREATE OR REPLACE FUNCTION is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM profiles
        WHERE id = auth.uid() AND role = 'admin' AND is_verified
    );
$$;

CREATE OR REPLACE FUNCTION is_verified_user()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM profiles
        WHERE id = auth.uid() AND is_verified
    );
$$;

CREATE OR REPLACE FUNCTION wajib_admin()
RETURNS VOID
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NOT is_admin() THEN
        RAISE EXCEPTION 'Hanya admin yang boleh melakukan aksi ini.';
    END IF;
END;
$$;

-- Admin yang terdaftar di tabel super_admin. Dibaca aplikasi untuk
-- menampilkan tombol khusus superadmin.
CREATE OR REPLACE FUNCTION is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT is_admin() AND EXISTS (SELECT 1 FROM super_admin WHERE user_id = auth.uid());
$$;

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

-- Barang masuk: stok bertambah dan tercatat sebagai mutasi 'masuk'.
-- Juga dipakai untuk mencatat stok awal barang baru.
CREATE OR REPLACE FUNCTION tambah_barang_masuk(
    p_item_id        UUID,
    p_jumlah         INTEGER,
    p_dokumen_ref    TEXT DEFAULT NULL,
    p_foto_bukti_url TEXT DEFAULT NULL,
    p_catatan        TEXT DEFAULT NULL,
    p_tanggal        DATE DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_stok_lama INTEGER;
    v_aktif     BOOLEAN;
    v_tanggal   DATE := COALESCE(p_tanggal, hari_ini());
BEGIN
    PERFORM wajib_admin();

    IF p_jumlah IS NULL OR p_jumlah <= 0 THEN
        RAISE EXCEPTION 'Jumlah barang masuk harus lebih dari 0.';
    END IF;
    IF v_tanggal > hari_ini() THEN
        RAISE EXCEPTION 'Tanggal barang masuk tidak boleh di masa depan.';
    END IF;

    SELECT stok, is_active INTO v_stok_lama, v_aktif
    FROM items WHERE id = p_item_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Barang tidak ditemukan.';
    END IF;
    IF NOT v_aktif THEN
        RAISE EXCEPTION 'Barang sudah dinonaktifkan. Aktifkan dulu sebelum mencatat barang masuk.';
    END IF;

    UPDATE items SET stok = v_stok_lama + p_jumlah WHERE id = p_item_id;

    INSERT INTO stock_movements
        (item_id, jenis, jumlah, saldo_sebelum, saldo_sesudah, tanggal,
         dokumen_ref, foto_bukti_url, catatan, created_by)
    VALUES
        (p_item_id, 'masuk', p_jumlah, v_stok_lama, v_stok_lama + p_jumlah, v_tanggal,
         NULLIF(trim(p_dokumen_ref), ''), NULLIF(p_foto_bukti_url, ''),
         NULLIF(trim(p_catatan), ''), auth.uid());

    RETURN v_stok_lama + p_jumlah;
END;
$$;

-- Koreksi stok (misalnya setelah stock opname). Alasan wajib diisi.
CREATE OR REPLACE FUNCTION koreksi_stok(
    p_item_id   UUID,
    p_stok_baru INTEGER,
    p_alasan    TEXT
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_stok_lama INTEGER;
BEGIN
    PERFORM wajib_admin();

    IF p_stok_baru IS NULL OR p_stok_baru < 0 THEN
        RAISE EXCEPTION 'Stok baru tidak boleh kurang dari 0.';
    END IF;
    IF p_alasan IS NULL OR length(trim(p_alasan)) = 0 THEN
        RAISE EXCEPTION 'Alasan koreksi stok wajib diisi.';
    END IF;

    SELECT stok INTO v_stok_lama FROM items WHERE id = p_item_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Barang tidak ditemukan.';
    END IF;
    IF v_stok_lama = p_stok_baru THEN
        RAISE EXCEPTION 'Stok baru sama dengan stok sekarang, tidak ada yang dikoreksi.';
    END IF;

    UPDATE items SET stok = p_stok_baru WHERE id = p_item_id;

    INSERT INTO stock_movements
        (item_id, jenis, jumlah, saldo_sebelum, saldo_sesudah, tanggal, catatan, created_by)
    VALUES
        (p_item_id, 'koreksi', p_stok_baru - v_stok_lama, v_stok_lama, p_stok_baru,
         hari_ini(), trim(p_alasan), auth.uid());

    RETURN p_stok_baru;
END;
$$;

-- Pemohon membuat permintaan.
-- p_items berbentuk: [{"item_id": "...", "jumlah": 2}, ...]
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

-- Pemohon membatalkan permintaannya sendiri, hanya saat masih 'menunggu'.
CREATE OR REPLACE FUNCTION batalkan_permintaan(
    p_request_id UUID,
    p_catatan    TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_status    TEXT;
    v_pemohon   UUID;
BEGIN
    SELECT status, requester_id INTO v_status, v_pemohon
    FROM requests WHERE id = p_request_id
    FOR UPDATE;

    IF NOT FOUND OR v_pemohon <> auth.uid() THEN
        RAISE EXCEPTION 'Permintaan tidak ditemukan.';
    END IF;
    IF v_status <> 'menunggu' THEN
        RAISE EXCEPTION 'Permintaan hanya bisa dibatalkan saat statusnya masih menunggu.';
    END IF;

    UPDATE requests SET status = 'dibatalkan' WHERE id = p_request_id;

    INSERT INTO request_status_logs (request_id, status, catatan, changed_by)
    VALUES (p_request_id, 'dibatalkan',
            COALESCE(NULLIF(trim(p_catatan), ''), 'Dibatalkan oleh pemohon'), auth.uid());
END;
$$;

-- Admin menyetujui atau menolak permintaan yang masih menunggu.
--   p_status_baru: 'disetujui' atau 'ditolak'
--   p_jumlah_disetujui (opsional, hanya untuk 'disetujui'):
--     [{"item_id": "...", "jumlah": 1}, ...]
--     Barang yang tidak disebut disetujui sebesar jumlah yang diminta.
--     Jumlahnya boleh lebih dari yang diminta, batasnya stok.
--   p_barang_pengganti (opsional, hanya untuk 'disetujui'):
--     [{"menggantikan": "<item_id yang diminta>", "item_id": "...", "jumlah": 1}, ...]
--     Barang yang diganti otomatis disetujui 0.
-- Disetujui berarti barang langsung diserahkan: stok berkurang saat itu
-- juga dan tercatat sebagai mutasi keluar. Gagal seluruhnya (tidak ada
-- yang berubah) bila salah satu stok tidak cukup.
-- Status 'dibatalkan' lewat batalkan_permintaan, 'diterima' lewat
-- tandai_diterima. Status 'selesai' hanya ada pada data lama, dari versi
-- yang masih memisahkan penyerahan.
-- Database lama: jalankan migrasi_005 dulu (kolom menggantikan).
-- Versi dengan 4 parameter dihapus, supaya tidak ada dua fungsi bernama sama.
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

-- Versi lama memisahkan "disetujui" dan "diserahkan". Sekarang penyerahan
-- terjadi di ubah_status_permintaan, jadi fungsi lama ini dihapus.
DROP FUNCTION IF EXISTS selesaikan_permintaan(UUID, TEXT);

-- Pemohon menandai barang sudah diterima. Admin juga boleh, misalnya bila
-- pemohon lupa; pemohon lalu mendapat badge notifikasi. Hanya dari 'disetujui'.
-- Database lama: jalankan migrasi_006 dulu (status 'diterima').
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

-- Superadmin menghapus permintaan yang sudah disetujui atau sudah diterima,
-- misalnya karena salah input atau barangnya dikembalikan. Semua barang yang
-- disetujui kembali ke stok, dicatat sebagai mutasi koreksi dengan alasannya.
-- Permintaan tidak dibuang dari database, karena mutasi stok mengacu ke
-- nomornya; statusnya menjadi 'dibatalkan' dan alasannya tampil ke pemohon.
-- Hanya superadmin (tabel super_admin), bukan semua admin.
-- Database lama: jalankan migrasi_015 dulu.
CREATE OR REPLACE FUNCTION hapus_permintaan_disetujui(
    p_request_id UUID,
    p_alasan     TEXT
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
BEGIN
    IF NOT is_super_admin() THEN
        RAISE EXCEPTION 'Hanya superadmin yang boleh menghapus permintaan yang sudah disetujui.';
    END IF;

    SELECT status, nomor INTO v_status, v_nomor FROM requests WHERE id = p_request_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Permintaan tidak ditemukan.';
    END IF;
    IF v_status NOT IN ('disetujui', 'diterima', 'selesai') THEN
        RAISE EXCEPTION 'Hanya permintaan yang sudah disetujui atau sudah diterima yang bisa dihapus di sini.';
    END IF;
    IF p_alasan IS NULL OR length(trim(p_alasan)) = 0 THEN
        RAISE EXCEPTION 'Alasan menghapus wajib diisi.';
    END IF;

    -- Kunci barang berurutan menurut id, sama dengan persetujuan.
    FOR v_baris IN
        SELECT ri.item_id, ri.jumlah, i.stok
        FROM (SELECT item_id, SUM(jumlah_disetujui)::INTEGER AS jumlah
              FROM request_items
              WHERE request_id = p_request_id AND jumlah_disetujui > 0
              GROUP BY item_id) ri
        JOIN items i ON i.id = ri.item_id
        ORDER BY ri.item_id
        FOR UPDATE OF i
    LOOP
        UPDATE items SET stok = v_baris.stok + v_baris.jumlah WHERE id = v_baris.item_id;

        INSERT INTO stock_movements
            (item_id, jenis, jumlah, saldo_sebelum, saldo_sesudah, tanggal, request_id, catatan, created_by)
        VALUES
            (v_baris.item_id, 'koreksi', v_baris.jumlah, v_baris.stok, v_baris.stok + v_baris.jumlah,
             hari_ini(), p_request_id,
             'Stok dikembalikan, ' || v_nomor || ' dihapus admin. Alasan: ' || trim(p_alasan), auth.uid());
    END LOOP;

    UPDATE requests
    SET status = 'dibatalkan',
        catatan_admin = trim(p_alasan),
        handled_by = auth.uid(),
        ada_pembaruan = true
    WHERE id = p_request_id;

    INSERT INTO request_status_logs (request_id, status, catatan, changed_by)
    VALUES (p_request_id, 'dibatalkan',
            'Dihapus admin, stok dikembalikan. Alasan: ' || trim(p_alasan), auth.uid());
END;
$$;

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

-- Pengguna mengubah nama dan unit kerjanya sendiri dari halaman Profil Saya.
-- NIP, role, dan verifikasi tetap hanya bisa diubah admin.
-- Database lama: jalankan migrasi_007 (atau file ini) dulu.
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

-- Usulan pengadaan. Database lama: jalankan migrasi_008 dulu (tabel usulan).
-- Pengguna mengusulkan pengadaan barang.
--   Barang yang sudah ada di katalog (stok habis atau perlu ditambah, sejak
--   migrasi_011): isi p_item_id. Nama dan satuan diambil dari katalog,
--   p_nama_barang dan p_satuan diabaikan.
--   Barang yang belum ada di katalog: p_item_id NULL, nama dan satuan wajib.
--   p_foto_url (opsional, migrasi_010): foto contoh barang yang sudah diunggah
--   pengguna ke foto-barang/usulan/<id pengguna>/.
-- Mengembalikan nomor usulan.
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
        SELECT nama, satuan INTO v_barang FROM items WHERE id = p_item_id AND is_active;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'Barang tidak ditemukan di katalog.';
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

-- Pemohon membatalkan usulannya sendiri, hanya saat masih diajukan.
CREATE OR REPLACE FUNCTION batalkan_usulan(p_usulan_id UUID, p_catatan TEXT DEFAULT NULL)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_status  TEXT;
    v_pemohon UUID;
BEGIN
    SELECT status, requester_id INTO v_status, v_pemohon
    FROM usulan_pengadaan WHERE id = p_usulan_id
    FOR UPDATE;

    IF NOT FOUND OR v_pemohon IS DISTINCT FROM auth.uid() THEN
        RAISE EXCEPTION 'Usulan tidak ditemukan.';
    END IF;
    IF v_status <> 'diajukan' THEN
        RAISE EXCEPTION 'Usulan hanya bisa dibatalkan selama belum diproses admin.';
    END IF;

    UPDATE usulan_pengadaan SET status = 'dibatalkan' WHERE id = p_usulan_id;

    INSERT INTO usulan_status_logs (usulan_id, status, catatan, changed_by)
    VALUES (p_usulan_id, 'dibatalkan',
            COALESCE(NULLIF(trim(p_catatan), ''), 'Dibatalkan oleh pemohon'), auth.uid());
END;
$$;

-- Admin memproses usulan.
--   diajukan    -> akan_dibeli, sudah_dibeli, atau ditolak
--   akan_dibeli -> sudah_dibeli atau ditolak
-- Ditolak wajib dengan alasan. Stok tidak berubah: barang yang sudah dibeli
-- dicatat lewat Barang Masuk.
CREATE OR REPLACE FUNCTION ubah_status_usulan(p_usulan_id UUID, p_status_baru TEXT, p_catatan TEXT DEFAULT NULL)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_status TEXT;
BEGIN
    PERFORM wajib_admin();

    SELECT status INTO v_status FROM usulan_pengadaan WHERE id = p_usulan_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Usulan tidak ditemukan.';
    END IF;

    IF NOT (
        (v_status = 'diajukan' AND p_status_baru IN ('akan_dibeli', 'sudah_dibeli', 'ditolak'))
        OR (v_status = 'akan_dibeli' AND p_status_baru IN ('sudah_dibeli', 'ditolak'))
    ) THEN
        RAISE EXCEPTION 'Status usulan ini tidak bisa diubah ke %.', p_status_baru;
    END IF;
    IF p_status_baru = 'ditolak' AND length(trim(COALESCE(p_catatan, ''))) = 0 THEN
        RAISE EXCEPTION 'Alasan penolakan wajib diisi.';
    END IF;

    UPDATE usulan_pengadaan
    SET status = p_status_baru,
        catatan_admin = COALESCE(NULLIF(trim(p_catatan), ''), catatan_admin),
        handled_by = auth.uid(),
        ada_pembaruan = true
    WHERE id = p_usulan_id;

    INSERT INTO usulan_status_logs (usulan_id, status, catatan, changed_by)
    VALUES (p_usulan_id, p_status_baru, NULLIF(trim(p_catatan), ''), auth.uid());
END;
$$;

-- Hilangkan badge notifikasi setelah pemohon membuka "Permintaan Saya",
-- untuk permintaan dan usulan.
CREATE OR REPLACE FUNCTION tandai_permintaan_dilihat()
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
    UPDATE requests SET ada_pembaruan = false
    WHERE requester_id = auth.uid() AND ada_pembaruan;
    UPDATE usulan_pengadaan SET ada_pembaruan = false
    WHERE requester_id = auth.uid() AND ada_pembaruan;
$$;

-- Impor daftar barang dari Excel (misalnya Referensi Barang SAKTI).
--   p_kategori: [{"kode": "1010301001", "nama": "Alat Tulis"}, ...]
--   p_barang:   [{"kode_unik": "1010301001.000005", "kode_bmn": "1010301001",
--                 "nup": 5, "nama": "...", "kategori_kode": "1010301001",
--                 "satuan": "Buah", "stok": 10, "stok_minimum": 0, "lokasi": null}, ...]
-- Barang yang kode uniknya sudah ada dilewati, tidak ditimpa: perubahan stok
-- barang lama tetap harus lewat Barang Masuk atau Koreksi stok.
-- Satu transaksi: bila satu baris gagal, tidak ada yang tersimpan.
CREATE OR REPLACE FUNCTION impor_barang(p_kategori JSONB, p_barang JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_k        RECORD;
    v_b        RECORD;
    v_id_kat   BIGINT;
    v_item     UUID;
    v_baru     INTEGER := 0;
    v_dilewati INTEGER := 0;
    v_berstok  INTEGER := 0;
BEGIN
    PERFORM wajib_admin();

    IF p_barang IS NULL OR jsonb_array_length(p_barang) = 0 THEN
        RAISE EXCEPTION 'Tidak ada barang untuk diimpor.';
    END IF;
    IF jsonb_array_length(p_barang) > 5000 THEN
        RAISE EXCEPTION 'Maksimal 5.000 barang per impor. Bagi file menjadi beberapa bagian.';
    END IF;

    FOR v_k IN
        SELECT trim(e->>'kode') AS kode, trim(e->>'nama') AS nama
        FROM jsonb_array_elements(COALESCE(p_kategori, '[]'::JSONB)) AS e
    LOOP
        IF v_k.nama IS NULL OR v_k.nama = '' THEN
            RAISE EXCEPTION 'Nama kategori untuk kode % wajib diisi.', v_k.kode;
        END IF;
        BEGIN
            SELECT id INTO v_id_kat FROM categories WHERE kode = v_k.kode;
            IF FOUND THEN
                UPDATE categories SET nama = v_k.nama WHERE id = v_id_kat AND nama <> v_k.nama;
            ELSE
                -- Kategori yang dulu dibuat manual dengan nama sama, dipasangi kode.
                SELECT id INTO v_id_kat FROM categories WHERE lower(nama) = lower(v_k.nama) AND kode IS NULL;
                IF FOUND THEN
                    UPDATE categories SET kode = v_k.kode WHERE id = v_id_kat;
                ELSE
                    INSERT INTO categories (nama, kode) VALUES (v_k.nama, v_k.kode);
                END IF;
            END IF;
        EXCEPTION WHEN unique_violation THEN
            RAISE EXCEPTION 'Nama kategori "%" sudah dipakai kategori lain. Pilih nama lain untuk kode %.',
                v_k.nama, v_k.kode;
        END;
    END LOOP;

    FOR v_b IN
        SELECT * FROM jsonb_to_recordset(p_barang) AS x(
            kode_unik TEXT, kode_bmn TEXT, nup INTEGER, nama TEXT, kategori_kode TEXT,
            satuan TEXT, stok INTEGER, stok_minimum INTEGER, lokasi TEXT)
    LOOP
        IF v_b.stok < 0 OR v_b.stok_minimum < 0 THEN
            RAISE EXCEPTION 'Stok barang % tidak boleh negatif.', v_b.kode_unik;
        END IF;

        -- RETURNING INTO tidak mengosongkan variabel bila tidak ada baris baru.
        v_item := NULL;
        INSERT INTO items (kode_unik, kode_bmn, nup, nama, category_id, satuan, stok_minimum, lokasi)
        VALUES (
            upper(trim(v_b.kode_unik)),
            NULLIF(trim(v_b.kode_bmn), ''),
            v_b.nup,
            trim(v_b.nama),
            (SELECT id FROM categories WHERE kode = v_b.kategori_kode),
            COALESCE(NULLIF(trim(v_b.satuan), ''), 'unit'),
            COALESCE(v_b.stok_minimum, 0),
            NULLIF(trim(v_b.lokasi), '')
        )
        ON CONFLICT (kode_unik) DO NOTHING
        RETURNING id INTO v_item;

        IF v_item IS NULL THEN
            v_dilewati := v_dilewati + 1;
            CONTINUE;
        END IF;
        v_baru := v_baru + 1;

        IF COALESCE(v_b.stok, 0) > 0 THEN
            UPDATE items SET stok = v_b.stok WHERE id = v_item;
            INSERT INTO stock_movements
                (item_id, jenis, jumlah, saldo_sebelum, saldo_sesudah, tanggal, catatan, created_by)
            VALUES
                (v_item, 'masuk', v_b.stok, 0, v_b.stok, hari_ini(), 'Stok awal (impor Excel)', auth.uid());
            v_berstok := v_berstok + 1;
        END IF;
    END LOOP;

    RETURN jsonb_build_object('baru', v_baru, 'dilewati', v_dilewati, 'berstok', v_berstok);
END;
$$;

-- Admin memberi kata sandi baru untuk akun pegawai yang lupa kata sandinya.
-- Dilakukan di database karena aplikasi web tidak boleh memegang kunci
-- service role yang dibutuhkan API admin Supabase.
CREATE OR REPLACE FUNCTION atur_ulang_sandi(p_user_id UUID, p_sandi_baru TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
    PERFORM wajib_admin();

    IF p_sandi_baru IS NULL OR length(p_sandi_baru) < 8 THEN
        RAISE EXCEPTION 'Kata sandi baru minimal 8 karakter.';
    END IF;

    UPDATE auth.users
    SET encrypted_password = extensions.crypt(p_sandi_baru, extensions.gen_salt('bf')),
        updated_at = now()
    WHERE id = p_user_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Akun tidak ditemukan.';
    END IF;
END;
$$;

-- Database lama: jalankan migrasi_009 dulu (kolom ditolak_pada).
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

-- Angka ringkasan Dashboard admin. Tanpa SECURITY DEFINER: RLS tetap
-- berlaku, jadi hanya admin yang mendapat angka lengkap.
CREATE OR REPLACE FUNCTION ringkasan_dashboard()
RETURNS JSONB
LANGUAGE sql
STABLE
SET search_path = public
AS $$
    SELECT jsonb_build_object(
        'menunggu', (SELECT count(*) FROM requests WHERE status = 'menunggu'),
        'disetujui_bulan_ini', (SELECT count(*) FROM request_status_logs
                                WHERE status = 'disetujui'
                                  AND created_at >= date_trunc('month', hari_ini()) AT TIME ZONE 'Asia/Jakarta'),
        'menipis', (SELECT count(*) FROM items
                    WHERE is_active AND stok_minimum > 0 AND stok <= stok_minimum),
        'barang_aktif', (SELECT count(*) FROM items WHERE is_active),
        'mutasi_bulan_ini', (SELECT count(*) FROM stock_movements
                             WHERE tanggal >= date_trunc('month', hari_ini())::DATE)
    );
$$;

-- Barang aktif yang stoknya sama dengan atau di bawah stok minimum.
-- Supabase tidak bisa membandingkan dua kolom lewat filter biasa,
-- jadi perbandingannya dilakukan di sini.
CREATE OR REPLACE FUNCTION barang_stok_menipis(p_batas INTEGER DEFAULT 10)
RETURNS TABLE (id UUID, kode_unik TEXT, nama TEXT, satuan TEXT, stok INTEGER, stok_minimum INTEGER)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
    SELECT id, kode_unik, nama, satuan, stok, stok_minimum
    FROM items
    WHERE is_active AND stok_minimum > 0 AND stok <= stok_minimum
    ORDER BY (stok::NUMERIC / stok_minimum), nama
    LIMIT p_batas;
$$;

-- Mode perbaikan. Database lama: jalankan migrasi_004 dulu, karena fungsi ini
-- membutuhkan tabel mode_perbaikan.
-- Status dibaca semua orang, termasuk yang belum login, karena halaman perbaikan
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

-- Stok yang sudah diajukan di permintaan menunggu. Dihitung ulang dari
-- request_items setiap kali isinya atau status permintaannya berubah.
-- Database lama: jalankan migrasi_014 dulu (kolom stok_diajukan).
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

-- Notifikasi web: menyimpan dan melepas langganan browser milik pengguna
-- yang sedang login. Endpoint yang sama dipakai akun lain (HP bersama)
-- dipindahkan ke akun yang terakhir mengaktifkan.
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

-- Notifikasi web: database mengabari fungsi Vercel lewat pg_net, dan Vercel
-- yang mengirim ke HP. Butuh ekstensi pg_net dan atur_notifikasi() sekali.
CREATE OR REPLACE FUNCTION atur_notifikasi(p_url TEXT, p_rahasia TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF p_url IS NULL OR p_url NOT LIKE 'https://%' THEN
        RAISE EXCEPTION 'Alamat pengirim notifikasi harus diawali https://';
    END IF;
    IF length(coalesce(p_rahasia, '')) < 32 THEN
        RAISE EXCEPTION 'Rahasia notifikasi minimal 32 karakter.';
    END IF;
    INSERT INTO pengaturan_notifikasi (id, url, rahasia) VALUES (true, p_url, p_rahasia)
    ON CONFLICT (id) DO UPDATE SET url = EXCLUDED.url, rahasia = EXCLUDED.rahasia;
END;
$$;

CREATE OR REPLACE FUNCTION kirim_notifikasi(p_penerima UUID[], p_judul TEXT, p_isi TEXT, p_url TEXT, p_tag TEXT)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_atur      pengaturan_notifikasi;
    v_langganan JSONB;
BEGIN
    SELECT * INTO v_atur FROM pengaturan_notifikasi WHERE id;
    IF NOT FOUND THEN
        RETURN NULL;
    END IF;

    SELECT jsonb_agg(jsonb_build_object('endpoint', endpoint, 'p256dh', p256dh, 'auth', auth))
    INTO v_langganan
    FROM push_subscriptions
    WHERE user_id = ANY (p_penerima);
    IF v_langganan IS NULL THEN
        RETURN 0;
    END IF;

    PERFORM net.http_post(
        url := v_atur.url,
        body := jsonb_build_object('judul', p_judul, 'isi', p_isi, 'url', p_url, 'tag', p_tag, 'langganan', v_langganan),
        headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_atur.rahasia),
        timeout_milliseconds := 10000
    );
    RETURN jsonb_array_length(v_langganan);
EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'Notifikasi tidak terkirim: %', SQLERRM;
    RETURN 0;
END;
$$;

CREATE OR REPLACE FUNCTION kabari_perubahan()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_nama  TEXT;
    v_admin UUID[];
BEGIN
    BEGIN
        SELECT nama INTO v_nama FROM profiles WHERE id = NEW.requester_id;
        v_nama := coalesce(v_nama, 'Pegawai');
        v_admin := ARRAY(
            SELECT id FROM profiles
            WHERE role = 'admin' AND is_verified AND id <> NEW.requester_id
        );

        IF TG_TABLE_NAME = 'requests' THEN
            IF TG_OP = 'INSERT' THEN
                PERFORM kirim_notifikasi(v_admin,
                    'Permintaan baru ' || NEW.nomor,
                    v_nama || ': ' || left(NEW.keperluan, 140),
                    '/admin/persetujuan', 'req-' || NEW.id);
            ELSIF NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('disetujui', 'ditolak')
                  AND NEW.requester_id IS DISTINCT FROM auth.uid() THEN
                PERFORM kirim_notifikasi(ARRAY[NEW.requester_id],
                    'Permintaan ' || NEW.nomor || ' ' || NEW.status,
                    CASE NEW.status
                        WHEN 'disetujui' THEN coalesce('Catatan admin: ' || left(NEW.catatan_admin, 140),
                                                       'Lihat barang yang disetujui di Permintaan Saya.')
                        ELSE coalesce('Alasan: ' || left(NEW.catatan_admin, 140), 'Lihat alasannya di Permintaan Saya.')
                    END,
                    '/permintaan-saya', 'req-' || NEW.id);
            ELSIF NEW.status = 'dibatalkan' AND OLD.status IN ('disetujui', 'diterima', 'selesai')
                  AND NEW.requester_id IS DISTINCT FROM auth.uid() THEN
                PERFORM kirim_notifikasi(ARRAY[NEW.requester_id],
                    'Permintaan ' || NEW.nomor || ' dihapus admin',
                    coalesce('Alasan: ' || left(NEW.catatan_admin, 140), 'Lihat alasannya di Permintaan Saya.'),
                    '/permintaan-saya', 'req-' || NEW.id);
            END IF;

        ELSIF TG_TABLE_NAME = 'usulan_pengadaan' THEN
            IF TG_OP = 'INSERT' THEN
                PERFORM kirim_notifikasi(v_admin,
                    'Usulan pengadaan baru ' || NEW.nomor,
                    v_nama || ': ' || NEW.nama_barang || ', ' || NEW.jumlah || coalesce(' ' || NEW.satuan, ''),
                    '/admin/usulan', 'usl-' || NEW.id);
            ELSIF NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('akan_dibeli', 'sudah_dibeli', 'ditolak')
                  AND NEW.requester_id IS DISTINCT FROM auth.uid() THEN
                PERFORM kirim_notifikasi(ARRAY[NEW.requester_id],
                    'Usulan ' || NEW.nomor || ' ' || CASE NEW.status
                        WHEN 'akan_dibeli' THEN 'akan dibeli PBJ'
                        WHEN 'sudah_dibeli' THEN 'sudah dibeli PBJ'
                        ELSE 'ditolak'
                    END,
                    NEW.nama_barang || CASE
                        WHEN NEW.status = 'ditolak' THEN coalesce('. Alasan: ' || left(NEW.catatan_admin, 140), '')
                        ELSE coalesce('. Catatan: ' || left(NEW.catatan_admin, 140), '')
                    END,
                    '/permintaan-saya?tab=usulan', 'usl-' || NEW.id);
            END IF;
        END IF;
    EXCEPTION WHEN OTHERS THEN
        -- Notifikasi tidak boleh menggagalkan permintaan atau persetujuan.
        RAISE WARNING 'Notifikasi dilewati: %', SQLERRM;
    END;
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS requests_notifikasi ON requests;
CREATE TRIGGER requests_notifikasi AFTER INSERT OR UPDATE OF status ON requests
    FOR EACH ROW EXECUTE FUNCTION kabari_perubahan();
DROP TRIGGER IF EXISTS usulan_notifikasi ON usulan_pengadaan;
CREATE TRIGGER usulan_notifikasi AFTER INSERT OR UPDATE OF status ON usulan_pengadaan
    FOR EACH ROW EXECUTE FUNCTION kabari_perubahan();

-- Dipanggil fungsi Vercel untuk membuang HP yang sudah tidak terdaftar
-- (aplikasi dihapus atau izin dicabut). Hanya jalan bila rahasianya benar.
CREATE OR REPLACE FUNCTION hapus_langganan_kedaluwarsa(p_rahasia TEXT, p_endpoint TEXT[])
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_jumlah INTEGER;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pengaturan_notifikasi WHERE id AND rahasia = p_rahasia) THEN
        RAISE EXCEPTION 'Tidak diizinkan.';
    END IF;
    DELETE FROM push_subscriptions WHERE endpoint = ANY (p_endpoint);
    GET DIAGNOSTICS v_jumlah = ROW_COUNT;
    RETURN v_jumlah;
END;
$$;

-- Tombol "Kirim notifikasi uji" di Profil. Mengembalikan jumlah perangkat.
CREATE OR REPLACE FUNCTION uji_notifikasi_saya()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_jumlah INTEGER;
BEGIN
    IF NOT is_verified_user() THEN
        RAISE EXCEPTION 'Akun Anda belum diverifikasi.';
    END IF;
    v_jumlah := kirim_notifikasi(ARRAY[auth.uid()], 'Notifikasi CALIAK berfungsi',
        'Pemberitahuan permintaan dan usulan akan muncul seperti ini.', '/profil', 'uji');
    IF v_jumlah IS NULL THEN
        RAISE EXCEPTION 'Pengiriman notifikasi belum diatur di database. Admin perlu menjalankan atur_notifikasi.';
    END IF;
    RETURN v_jumlah;
END;
$$;

REVOKE EXECUTE ON FUNCTION
    atur_notifikasi(TEXT, TEXT),
    kirim_notifikasi(UUID[], TEXT, TEXT, TEXT, TEXT),
    kabari_perubahan(),
    hapus_langganan_kedaluwarsa(TEXT, TEXT[]),
    uji_notifikasi_saya()
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION hapus_langganan_kedaluwarsa(TEXT, TEXT[]) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION uji_notifikasi_saya() TO authenticated;

-- Hak menjalankan fungsi: hanya pengguna yang sudah login, kecuali
-- status_perbaikan() yang juga dibaca pengunjung yang belum login.
REVOKE EXECUTE ON FUNCTION status_perbaikan(), atur_mode_perbaikan(BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION status_perbaikan() TO anon, authenticated;

-- Halaman Daftar dibuka sebelum login.
REVOKE EXECUTE ON FUNCTION nip_sudah_terdaftar(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION nip_sudah_terdaftar(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION atur_mode_perbaikan(BOOLEAN) TO authenticated;

REVOKE EXECUTE ON FUNCTION
    ringkasan_dashboard(), barang_stok_menipis(INTEGER),
    atur_ulang_sandi(UUID, TEXT),
    tolak_pendaftaran(UUID, TEXT), pulihkan_pendaftaran(UUID),
    is_admin(), is_verified_user(), wajib_admin(),
    impor_barang(JSONB, JSONB),
    tambah_barang_masuk(UUID, INTEGER, TEXT, TEXT, TEXT, DATE),
    koreksi_stok(UUID, INTEGER, TEXT),
    buat_permintaan(TEXT, DATE, JSONB),
    batalkan_permintaan(UUID, TEXT),
    tandai_diterima(UUID, TEXT),
    hapus_permintaan_disetujui(UUID, TEXT), is_super_admin(), daftar_super_admin(),
    ubah_profil_saya(TEXT, TEXT),
    buat_usulan(UUID, TEXT, TEXT, INTEGER, TEXT, TEXT, TEXT),
    batalkan_usulan(UUID, TEXT),
    ubah_status_usulan(UUID, TEXT, TEXT),
    ubah_status_permintaan(UUID, TEXT, TEXT, JSONB, JSONB),
    tandai_permintaan_dilihat(),
    simpan_langganan_push(TEXT, TEXT, TEXT), hapus_langganan_push(TEXT)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
    ringkasan_dashboard(), barang_stok_menipis(INTEGER),
    atur_ulang_sandi(UUID, TEXT),
    tolak_pendaftaran(UUID, TEXT), pulihkan_pendaftaran(UUID),
    is_admin(), is_verified_user(),
    impor_barang(JSONB, JSONB),
    tambah_barang_masuk(UUID, INTEGER, TEXT, TEXT, TEXT, DATE),
    koreksi_stok(UUID, INTEGER, TEXT),
    buat_permintaan(TEXT, DATE, JSONB),
    batalkan_permintaan(UUID, TEXT),
    tandai_diterima(UUID, TEXT),
    hapus_permintaan_disetujui(UUID, TEXT), is_super_admin(), daftar_super_admin(),
    ubah_profil_saya(TEXT, TEXT),
    buat_usulan(UUID, TEXT, TEXT, INTEGER, TEXT, TEXT, TEXT),
    batalkan_usulan(UUID, TEXT),
    ubah_status_usulan(UUID, TEXT, TEXT),
    ubah_status_permintaan(UUID, TEXT, TEXT, JSONB, JSONB),
    tandai_permintaan_dilihat(),
    simpan_langganan_push(TEXT, TEXT, TEXT), hapus_langganan_push(TEXT)
TO authenticated;

-- Fungsi trigger, tidak untuk dipanggil langsung.
-- cegah_ubah_akun_sendiri dibuat di schema.sql (atau migrasi_002), jadi
-- jalankan file itu dulu sebelum file ini.
REVOKE EXECUTE ON FUNCTION set_updated_at(), handle_new_user(), cegah_ubah_akun_sendiri()
FROM PUBLIC, anon, authenticated;
