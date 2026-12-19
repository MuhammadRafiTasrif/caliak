-- CALIAK: skema database
-- Urutan menjalankan: schema.sql -> functions.sql -> policies.sql -> seed.sql

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Profil pengguna. Satu baris per akun di auth.users, dibuat otomatis
-- oleh trigger di bagian bawah file ini.
CREATE TABLE profiles (
    id          UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email       TEXT,
    nip         TEXT UNIQUE,
    nama        TEXT NOT NULL,
    unit_kerja  TEXT,
    role        TEXT NOT NULL DEFAULT 'pemohon' CHECK (role IN ('pemohon', 'admin')),
    is_verified BOOLEAN NOT NULL DEFAULT false,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- Diisi bila admin menolak pendaftaran akun yang belum diverifikasi.
    ditolak_pada   TIMESTAMPTZ,
    alasan_ditolak TEXT
);

CREATE TABLE categories (
    id   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nama TEXT NOT NULL UNIQUE CHECK (length(trim(nama)) > 0),
    -- Kode barang 10 digit SAKTI (misalnya 1010301001), diisi saat impor Excel.
    kode TEXT UNIQUE
);

-- Barang. Kolom stok hanya boleh diubah lewat fungsi di functions.sql.
-- kode_bmn dan nup diisi bila barang punya kode BMN resmi.
CREATE TABLE items (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    kode_unik    TEXT NOT NULL UNIQUE CHECK (length(trim(kode_unik)) > 0),
    kode_bmn     TEXT,
    nup          INTEGER CHECK (nup > 0),
    nama         TEXT NOT NULL CHECK (length(trim(nama)) > 0),
    category_id  BIGINT REFERENCES categories(id) ON DELETE SET NULL,
    satuan       TEXT NOT NULL DEFAULT 'unit',
    stok         INTEGER NOT NULL DEFAULT 0 CHECK (stok >= 0),
    stok_minimum INTEGER NOT NULL DEFAULT 0 CHECK (stok_minimum >= 0),
    -- Jumlah di permintaan yang masih menunggu, dihitung pemicu di functions.sql.
    -- Stok gudang (stok) baru berkurang saat permintaan disetujui.
    stok_diajukan     INTEGER NOT NULL DEFAULT 0 CHECK (stok_diajukan >= 0),
    stok_bisa_diminta INTEGER GENERATED ALWAYS AS (GREATEST(stok - stok_diajukan, 0)) STORED,
    lokasi       TEXT,
    deskripsi    TEXT,
    foto_url     TEXT,
    is_active    BOOLEAN NOT NULL DEFAULT true,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Permintaan barang.
-- ada_pembaruan = true bila admin mengubah status dan pemohon belum
-- membuka halaman "Permintaan Saya". Dipakai untuk badge notifikasi.
CREATE TABLE requests (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nomor              TEXT NOT NULL UNIQUE,
    requester_id       UUID NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
    keperluan          TEXT NOT NULL CHECK (length(trim(keperluan)) > 0),
    tanggal_dibutuhkan DATE NOT NULL,
    status             TEXT NOT NULL DEFAULT 'menunggu'
                       CHECK (status IN ('menunggu', 'disetujui', 'diterima', 'ditolak', 'selesai', 'dibatalkan')),
    catatan_admin      TEXT,
    handled_by         UUID REFERENCES profiles(id) ON DELETE SET NULL,
    ada_pembaruan      BOOLEAN NOT NULL DEFAULT false,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- menggantikan diisi bila admin mengganti barang saat menyetujui: baris baru
-- ini menunjuk baris yang diminta pemohon. Baris asli tetap disimpan dengan
-- jumlah_disetujui 0, jadi permintaan awal selalu bisa dilihat.
CREATE TABLE request_items (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    request_id       UUID NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
    item_id          UUID NOT NULL REFERENCES items(id) ON DELETE RESTRICT,
    jumlah_diminta   INTEGER NOT NULL,
    jumlah_disetujui INTEGER CHECK (jumlah_disetujui >= 0),
    menggantikan     BIGINT UNIQUE REFERENCES request_items(id) ON DELETE CASCADE,
    UNIQUE (request_id, item_id),
    CONSTRAINT request_items_jumlah_diminta_check
        CHECK (jumlah_diminta > 0 OR (jumlah_diminta = 0 AND menggantikan IS NOT NULL))
);

-- Riwayat status permintaan (append-only).
CREATE TABLE request_status_logs (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    request_id UUID NOT NULL REFERENCES requests(id) ON DELETE RESTRICT,
    status     TEXT NOT NULL,
    catatan    TEXT,
    changed_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Mutasi stok (append-only).
-- jumlah bertanda: positif untuk masuk, negatif untuk keluar,
-- dan bisa keduanya untuk koreksi.
CREATE TABLE stock_movements (
    id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    item_id        UUID NOT NULL REFERENCES items(id) ON DELETE RESTRICT,
    jenis          TEXT NOT NULL CHECK (jenis IN ('masuk', 'keluar', 'koreksi')),
    jumlah         INTEGER NOT NULL CHECK (jumlah <> 0),
    saldo_sebelum  INTEGER NOT NULL CHECK (saldo_sebelum >= 0),
    saldo_sesudah  INTEGER NOT NULL CHECK (saldo_sesudah >= 0),
    tanggal        DATE NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Jakarta')::DATE,
    request_id     UUID REFERENCES requests(id) ON DELETE RESTRICT,
    dokumen_ref    TEXT,
    foto_bukti_url TEXT,
    catatan        TEXT,
    created_by     UUID REFERENCES profiles(id) ON DELETE SET NULL,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (saldo_sesudah = saldo_sebelum + jumlah),
    CHECK (jenis <> 'masuk' OR jumlah > 0),
    CHECK (jenis <> 'keluar' OR jumlah < 0)
);

-- Penghitung nomor permintaan per tahun (REQ-2026-0001, REQ-2026-0002, ...).
CREATE TABLE request_counters (
    tahun    INTEGER PRIMARY KEY,
    terakhir INTEGER NOT NULL
);

-- Mode perbaikan: bila aktif, selain admin hanya melihat halaman perbaikan.
-- Selalu berisi tepat satu baris (id = true).
CREATE TABLE mode_perbaikan (
    id          BOOLEAN PRIMARY KEY DEFAULT true CHECK (id),
    aktif       BOOLEAN NOT NULL DEFAULT false,
    diubah_pada TIMESTAMPTZ NOT NULL DEFAULT now(),
    diubah_oleh UUID REFERENCES profiles(id) ON DELETE SET NULL
);
INSERT INTO mode_perbaikan DEFAULT VALUES;

-- Index untuk kolom yang sering difilter.
CREATE INDEX items_category_idx          ON items (category_id);
CREATE INDEX items_aktif_nama_idx        ON items (is_active, nama);
CREATE INDEX requests_requester_idx      ON requests (requester_id, created_at DESC);
CREATE INDEX requests_status_idx         ON requests (status, created_at DESC);
CREATE INDEX requests_pembaruan_idx      ON requests (requester_id) WHERE ada_pembaruan;
CREATE INDEX request_items_request_idx   ON request_items (request_id);
CREATE INDEX request_items_item_idx      ON request_items (item_id);
CREATE INDEX status_logs_request_idx     ON request_status_logs (request_id, created_at);
CREATE INDEX movements_item_idx          ON stock_movements (item_id, created_at DESC);
CREATE INDEX movements_created_idx       ON stock_movements (created_at DESC);
CREATE INDEX movements_jenis_idx         ON stock_movements (jenis);
CREATE INDEX movements_request_idx       ON stock_movements (request_id);
CREATE INDEX profiles_verified_idx       ON profiles (is_verified);

-- updated_at otomatis
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$;

-- Tidak berjalan bila yang berubah hanya stok_diajukan (dihitung otomatis
-- dari permintaan), supaya updated_at tetap menunjukkan perubahan data barang.
CREATE TRIGGER items_updated_at BEFORE UPDATE ON items
    FOR EACH ROW WHEN (OLD.stok_diajukan IS NOT DISTINCT FROM NEW.stok_diajukan)
    EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER requests_updated_at BEFORE UPDATE ON requests
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Buat baris profiles saat user baru mendaftar.
-- Data NIP, nama, dan unit kerja dikirim dari form registrasi lewat
-- options.data di supabase.auth.signUp. Role selalu 'pemohon' dan
-- belum terverifikasi, apa pun isi metadata yang dikirim.
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO profiles (id, email, nip, nama, unit_kerja)
    VALUES (
        NEW.id,
        NEW.email,
        NULLIF(trim(NEW.raw_user_meta_data->>'nip'), ''),
        COALESCE(NULLIF(trim(NEW.raw_user_meta_data->>'nama'), ''), split_part(NEW.email, '@', 1)),
        NULLIF(trim(NEW.raw_user_meta_data->>'unit_kerja'), '')
    );
    RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- Admin tidak boleh mencabut role admin atau verifikasi akunnya sendiri,
-- supaya tidak ada yang terkunci di luar aplikasi karena salah klik.
CREATE OR REPLACE FUNCTION cegah_ubah_akun_sendiri()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.id = auth.uid() AND (NEW.role <> OLD.role OR NEW.is_verified <> OLD.is_verified) THEN
        RAISE EXCEPTION 'Anda tidak bisa mengubah role atau verifikasi akun Anda sendiri.';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER profiles_cegah_ubah_sendiri
    BEFORE UPDATE ON profiles
    FOR EACH ROW EXECUTE FUNCTION cegah_ubah_akun_sendiri();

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

CREATE TRIGGER profiles_bersihkan_penolakan
    BEFORE UPDATE ON profiles
    FOR EACH ROW EXECUTE FUNCTION bersihkan_penolakan();

REVOKE EXECUTE ON FUNCTION bersihkan_penolakan() FROM PUBLIC, anon, authenticated;

-- Usulan barang yang stoknya habis (item_id terisi) atau belum ada di
-- katalog (item_id kosong). Diproses admin lewat Pengadaan Barang/Jasa (PBJ),
-- stok tidak berubah di sini: barang yang sudah dibeli dicatat lewat Barang Masuk.
CREATE TABLE usulan_pengadaan (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nomor         TEXT NOT NULL UNIQUE,
    requester_id  UUID NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
    item_id       UUID REFERENCES items(id) ON DELETE RESTRICT,
    nama_barang   TEXT NOT NULL CHECK (length(trim(nama_barang)) > 0),
    spesifikasi   TEXT,
    jumlah        INTEGER NOT NULL CHECK (jumlah > 0),
    satuan        TEXT NOT NULL CHECK (length(trim(satuan)) > 0),
    keperluan     TEXT NOT NULL CHECK (length(trim(keperluan)) > 0),
    status        TEXT NOT NULL DEFAULT 'diajukan'
                  CHECK (status IN ('diajukan', 'akan_dibeli', 'sudah_dibeli', 'ditolak', 'dibatalkan')),
    catatan_admin TEXT,
    handled_by    UUID REFERENCES profiles(id) ON DELETE SET NULL,
    ada_pembaruan BOOLEAN NOT NULL DEFAULT false,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- Foto contoh dari pengguna (opsional), di foto-barang/usulan/<id pengguna>/.
    foto_url      TEXT
);

-- Riwayat status usulan (append-only).
CREATE TABLE usulan_status_logs (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usulan_id  UUID NOT NULL REFERENCES usulan_pengadaan(id) ON DELETE RESTRICT,
    status     TEXT NOT NULL,
    catatan    TEXT,
    changed_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Nomor urut usulan per tahun (USL-2026-0001).
CREATE TABLE usulan_counters (
    tahun    INTEGER PRIMARY KEY,
    terakhir INTEGER NOT NULL
);

CREATE INDEX usulan_requester_idx  ON usulan_pengadaan (requester_id, created_at DESC);
CREATE INDEX usulan_status_idx     ON usulan_pengadaan (status, created_at DESC);
CREATE INDEX usulan_pembaruan_idx  ON usulan_pengadaan (requester_id) WHERE ada_pembaruan;
CREATE INDEX usulan_logs_usulan_idx ON usulan_status_logs (usulan_id, created_at);

CREATE TRIGGER usulan_updated_at BEFORE UPDATE ON usulan_pengadaan
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Langganan notifikasi web (Web Push), satu baris per browser atau HP.
-- Hanya diakses lewat fungsi; pengirim notifikasi membacanya di server.
CREATE TABLE push_subscriptions (
    endpoint   TEXT PRIMARY KEY,
    user_id    UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    p256dh     TEXT NOT NULL,
    auth       TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX push_subscriptions_user_idx ON push_subscriptions(user_id);

-- Alamat fungsi pengirim notifikasi di Vercel dan rahasia bersamanya.
-- Diisi lewat atur_notifikasi(), hanya dibaca fungsi database.
CREATE TABLE pengaturan_notifikasi (
    id      BOOLEAN PRIMARY KEY DEFAULT true CHECK (id),
    url     TEXT NOT NULL,
    rahasia TEXT NOT NULL
);

-- Superadmin: admin yang boleh melakukan aksi paling berisiko, misalnya
-- menghapus permintaan yang sudah disetujui. Hanya diisi lewat SQL Editor,
-- tidak bisa dibaca atau diubah dari aplikasi. Tetap harus berperan admin.
CREATE TABLE IF NOT EXISTS super_admin (
    user_id    UUID PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
