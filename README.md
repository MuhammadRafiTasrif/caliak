# CALIAK

**Catatan Logistik Akurat dan Informasi Ketersediaan.** Aplikasi web untuk mengelola permintaan dan mutasi Barang Milik Negara (barang persediaan) di instansi.

- Pegawai mengajukan permintaan barang dari katalog dan memantau statusnya.
- Admin menyetujui atau menolak permintaan. **Permintaan yang disetujui dianggap langsung diserahkan, dan stok berkurang saat itu juga.**
- Admin mencatat barang masuk, mengoreksi stok, dan mengimpor daftar barang dari Referensi Barang SAKTI (Excel).
- Setiap perubahan stok dan status tercatat permanen dan bisa diekspor ke Excel.

Teknologi: Vite + React, Tailwind CSS, Supabase (PostgreSQL, Auth, Storage, Row Level Security).

## Memasang dari nol

### 1. Buat project Supabase

1. Masuk ke [supabase.com](https://supabase.com), klik **New project**. Pilih region **Southeast Asia (Singapore)**.
2. Simpan kata sandi database di tempat aman.

### 2. Jalankan file SQL secara berurutan

Di **SQL Editor**, buka **New query** untuk setiap file, tempel seluruh isinya, lalu **Run**:

| Urutan | File | Isi |
|---|---|---|
| 1 | `supabase/schema.sql` | Tabel, constraint, index, trigger profil |
| 2 | `supabase/functions.sql` | Fungsi stok, permintaan, impor, dashboard |
| 3 | `supabase/policies.sql` | Row Level Security dan bucket foto `foto-barang` |
| 4 | `supabase/seed.sql` | Opsional: akun dan data contoh. Hanya untuk database kosong |

`schema.sql` dan `seed.sql` hanya dijalankan sekali. `functions.sql` aman dijalankan ulang.

**Database yang dibuat sebelum versi terbaru** cukup menjalankan file migrasi yang belum pernah dijalankan, lalu `functions.sql` lagi:

- `supabase/migrasi_001_kode_kategori.sql` (impor Excel)
- `supabase/migrasi_002_email_pengguna.sql` (Kelola Pengguna)
- `supabase/migrasi_004_mode_perbaikan.sql` (Mode perbaikan). File ini hanya menambah tabel dan fungsi baru, data yang sudah ada tidak diubah
- `supabase/migrasi_005_ubah_barang_permintaan.sql` (admin mengubah barang permintaan). Isi tabel yang sudah ada tidak diubah
- `supabase/migrasi_006_barang_diterima.sql` (status Diterima). Isi tabel yang sudah ada tidak diubah; permintaan yang sudah disetujui tetap Disetujui sampai ditandai diterima
- `supabase/migrasi_007_ubah_profil_saya.sql` (halaman Profil Saya). Hanya menambah satu fungsi, isi tabel tidak diubah
- `supabase/migrasi_008_usulan_pengadaan.sql` (Usulan Pengadaan). Menambah tabel dan fungsi baru, isi tabel yang sudah ada tidak diubah
- `supabase/migrasi_009_tolak_pendaftaran.sql` (tolak pendaftaran di Kelola Pengguna). Menambah dua kolom kosong di `profiles` dan dua fungsi, tidak ada akun yang diubah atau dihapus
- `supabase/migrasi_010_foto_usulan.sql` (foto pada usulan pengadaan, butuh migrasi_008). Menambah satu kolom kosong, memperbarui `buat_usulan`, dan izin unggah foto ke folder `usulan/<id pengguna>/`. Isi tabel tidak diubah
- `supabase/migrasi_011_usulan_tambah_stok.sql` (usulan tambah stok untuk barang katalog yang stoknya masih ada, butuh migrasi_010). Hanya memperbarui `buat_usulan`, isi tabel tidak diubah
- `supabase/migrasi_012_notifikasi_push.sql` (notifikasi di HP). Menambah tabel `push_subscriptions` dan dua fungsi, isi tabel yang sudah ada tidak diubah
- `supabase/migrasi_013_kirim_notifikasi.sql` (pengiriman notifikasi, butuh migrasi_012 dan ekstensi pg_net). Menambah pemicu pada `requests` dan `usulan_pengadaan`, isi tabel tidak diubah. Setelahnya jalankan `atur_notifikasi`, lihat bagian Notifikasi di HP
- `supabase/migrasi_014_stok_diajukan.sql` (barang yang sudah diajukan tidak bisa diminta orang lain). Menambah kolom `stok_diajukan` dan `stok_bisa_diminta` di `items`, yang langsung dihitung dari permintaan berstatus menunggu, serta memperbarui `buat_permintaan` dan `ubah_status_permintaan`. Stok gudang dan isi tabel lain tidak diubah
- `supabase/migrasi_015_hapus_permintaan.sql` (superadmin bisa menghapus permintaan yang sudah disetujui atau diterima). Menambah tabel `super_admin` (hanya diisi lewat SQL Editor, caranya ada di bagian bawah file), fungsi `is_super_admin` dan `hapus_permintaan_disetujui` yang mengembalikan stok lewat mutasi koreksi dan mengubah status menjadi dibatalkan, serta memperbarui `kabari_perubahan` agar pemohon mendapat notifikasi. Butuh migrasi_013. Isi tabel lain tidak diubah
- `supabase/migrasi_016_tanda_superadmin.sql` (label Superadmin di Kelola Pengguna). Menambah fungsi `daftar_super_admin` yang hanya memberi isi ke admin. Butuh migrasi_015. Isi tabel tidak diubah
- `supabase/migrasi_017_cek_nip.sql` (pesan jelas bila NIP sudah dipakai saat mendaftar). Menambah fungsi `nip_sudah_terdaftar` yang bisa dipanggil sebelum login. Isi tabel tidak diubah

### 3. Atur login di Supabase

Di **Authentication**:

- **Sign In / Providers**, bagian **Email**: matikan **Confirm email** selama pengembangan. Nyalakan lagi saat aplikasi dipakai sungguhan, dan atur pengirim email (SMTP) sendiri, karena pengirim bawaan Supabase dibatasi beberapa email per jam.
- **URL Configuration**: isi **Site URL** dengan alamat aplikasi, misalnya `http://localhost:5173`.

### 4. Isi file `.env`

Salin `.env.example` menjadi `.env`, lalu isi dari **Project Settings > API**:

```
VITE_SUPABASE_URL=https://xxxxxxxx.supabase.co
VITE_SUPABASE_ANON_KEY=kunci-anon-atau-publishable

# Notifikasi di HP (opsional). Buat pasangan kunci sekali, lihat bagian Notifikasi di HP.
VITE_VAPID_PUBLIC_KEY=kunci-publik
VAPID_PRIVATE_KEY=kunci-privat
NOTIF_RAHASIA=teks-acak-minimal-32-karakter
```

Gunakan alamat dasar project (tanpa `/rest/v1/`). Jangan pernah memakai kunci `service_role` atau secret key di sini: kunci itu menembus semua aturan keamanan.

### 5. Jalankan aplikasi

```bash
npm install
npm run dev
```

Buka `http://localhost:5173`. Perintah dijalankan dari folder `caliak` (folder yang berisi `package.json`).

## Hosting di Vercel

1. Di [vercel.com](https://vercel.com), pilih **Add New > Project**, lalu impor repo GitHub CALIAK. Vercel mengenali Vite secara otomatis (build `npm run build`, folder hasil `dist`).
2. Di **Environment Variables**, isi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` dengan nilai yang sama seperti di `.env`, lalu **Deploy**.
3. Di Supabase, **Authentication > URL Configuration**: ganti **Site URL** dengan alamat Vercel (misalnya `https://caliak.vercel.app`), dan tambahkan alamat itu di **Redirect URLs**.

`vercel.json` mengarahkan semua alamat ke `index.html` (kecuali `/api/...`), sehingga halaman seperti `/katalog` bisa dibuka langsung dan di-refresh tanpa error 404. Setiap `git push` ke branch `main` otomatis memicu deploy ulang.

### Supabase tetap aktif

Supabase paket gratis mem-pause proyek yang tidak dipakai 7 hari. Vercel Cron memanggil `api/jaga-aktif.js` setiap hari pukul 08.00 WIB (01.00 UTC), dan fungsi itu membaca database lewat `status_perbaikan`. Riwayatnya bisa dilihat di Vercel: **Settings > Cron Jobs**. Agar alamat `/api/jaga-aktif` tidak bisa dipanggil orang lain, isi `CRON_SECRET` di Environment Variables Vercel dengan teks acak; Vercel Cron mengirimkannya otomatis.

## Akun

**Bila memakai `seed.sql`:**

| Email | Kata sandi | Peran |
|---|---|---|
| admin@caliak.test | Admin12345 | Admin |
| pegawai1@caliak.test | Pegawai12345 | Pemohon |
| pegawai2@caliak.test | Pegawai12345 | Pemohon |

Ganti kata sandinya atau hapus akun-akun ini sebelum aplikasi dipakai sungguhan.

**Tanpa `seed.sql`**, buat admin pertama dengan mendaftar di `/daftar`, lalu jalankan di SQL Editor:

```sql
UPDATE profiles SET role = 'admin', is_verified = true
WHERE id = (SELECT id FROM auth.users WHERE email = 'email-anda@instansi.go.id');
```

Akun berikutnya diverifikasi admin lewat menu **Kelola Pengguna**.

## Alur kerja

1. Pegawai mendaftar. Akun berstatus menunggu verifikasi sampai admin memverifikasinya.
2. Pegawai memilih barang di **Katalog**, lalu **Buat Permintaan**. Nomor `REQ-TAHUN-0001` dibuat otomatis.
3. Admin membuka **Persetujuan**: menyetujui atau menolak dengan alasan. Sebelum menyetujui, admin bisa mengubah jumlah (sampai batas stok) dan mengganti barang yang tidak sesuai. Permintaan awal tetap tercatat, dan pemohon melihat barang penggantinya.
4. Permintaan yang disetujui dianggap langsung diserahkan: stok berkurang saat itu juga dan tercatat sebagai mutasi keluar. Permintaan yang sudah disetujui tidak bisa ditolak lagi.
5. Setelah barangnya diambil, pegawai menekan **Barang sudah saya terima** di **Permintaan Saya**, dan statusnya menjadi **Diterima**. Bila pegawai lupa, admin bisa menandainya dari Persetujuan. Stok tidak berubah di langkah ini.
6. Barang yang stoknya habis bisa diusulkan lewat tombol **Usulkan pengadaan** di Katalog, dan barang yang belum ada di katalog lewat **Usulkan barang baru**. Admin memprosesnya di **Usulan Pengadaan**: akan dibeli PBJ, sudah dibeli PBJ, atau ditolak dengan alasan. Stok tidak bertambah otomatis; barang yang sudah dibeli dicatat lewat Barang Masuk (barang baru ditambahkan dulu di Kelola Barang).
7. Pegawai melihat perubahan status di **Permintaan Saya** (ada angka penanda di menu).

## Notifikasi di HP

Setiap pengguna menekan **Aktifkan notifikasi** di halaman **Profil**, sekali per HP atau komputer. Di Android cukup dari Chrome. Di iPhone dan iPad (iOS 16.4 atau lebih baru), CALIAK harus dipasang dulu lewat Safari: **Bagikan > Tambahkan ke Layar Utama**, lalu dibuka dari ikon itu. Saat pengguna keluar, langganan di perangkat itu dilepas, jadi HP yang dipakai bergantian tidak menerima notifikasi akun sebelumnya.

Notifikasi memakai sepasang kunci VAPID. Buat sekali dengan perintah ini, lalu isi keduanya di `.env` dan di Environment Variables Vercel:

```
node -e "const {privateKey}=require('crypto').generateKeyPairSync('ec',{namedCurve:'prime256v1'});const j=privateKey.export({format:'jwk'});console.log('VITE_VAPID_PUBLIC_KEY='+Buffer.concat([Buffer.from([4]),Buffer.from(j.x,'base64url'),Buffer.from(j.y,'base64url')]).toString('base64url'));console.log('VAPID_PRIVATE_KEY='+j.d)"
```

`VAPID_PRIVATE_KEY` rahasia: jangan diberi awalan `VITE_` dan jangan di-commit. Bila kuncinya diganti, semua pengguna perlu mengaktifkan notifikasi lagi.

**Pengiriman.** Pemicu di database (`kabari_perubahan`) memanggil `api/kirim-notifikasi.js` di Vercel lewat ekstensi pg_net, dan fungsi itu yang mengirim ke setiap HP:

| Kejadian | Penerima | Ketuk membuka |
|---|---|---|
| Permintaan baru | Semua admin | Persetujuan |
| Usulan pengadaan baru | Semua admin | Usulan Pengadaan |
| Permintaan disetujui atau ditolak | Pemohon | Permintaan Saya |
| Usulan akan dibeli, sudah dibeli, atau ditolak | Pemohon | Permintaan Saya, tab Usulan |

Orang yang melakukan aksinya tidak dikabari tentang aksinya sendiri. Bila pengiriman gagal, permintaan dan persetujuan tetap tersimpan.

Pengaturan sekali:

1. Supabase, **Database > Extensions**: nyalakan **pg_net**, lalu jalankan `migrasi_013_kirim_notifikasi.sql` (database baru: sudah ada di file utama).
2. Buat teks acak untuk `NOTIF_RAHASIA`, misalnya `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Isi di Vercel (tipe Secret) dan di `.env`, lalu redeploy.
3. Di SQL Editor, simpan alamat pengirim dan rahasia yang sama:

```sql
SELECT atur_notifikasi('https://caliak.vercel.app/api/kirim-notifikasi', 'NILAI_NOTIF_RAHASIA');
```

Uji dengan tombol **Kirim notifikasi uji** di Profil. Bila notifikasi tidak muncul, cek **Logs** di Vercel untuk `/api/kirim-notifikasi`, dan di SQL Editor: `SELECT status_code, content FROM net._http_response ORDER BY created DESC LIMIT 5;`. Jawaban 401 berarti rahasia di Vercel dan di database berbeda.

## Mode perbaikan

Admin menekan **Nyalakan mode perbaikan** di bagian bawah sidebar. Semua orang selain admin, termasuk yang belum login, lalu hanya melihat halaman perbaikan. Halaman yang sudah terbuka ikut berganti dalam sekitar 30 detik, dan kembali sendiri setelah mode dimatikan.

Admin yang sudah keluar tetap bisa masuk lewat tautan **Masuk sebagai admin** di halaman perbaikan (alamat `/login?admin`). Bila tidak ada admin yang bisa masuk, matikan lewat SQL Editor:

```sql
UPDATE mode_perbaikan SET aktif = false WHERE id;
```

Mode ini menutup tampilan aplikasi, bukan database. Permintaan yang dikirim tepat sebelum halaman berganti tetap tersimpan.

## Impor barang dari SAKTI

Menu **Kelola Barang > Impor Excel** menerima file ekspor laporan Referensi Barang SAKTI apa adanya (kolom Kd Brng, Kd Barang, Satuan, Deskripsi). Judul laporan, nomor halaman, dan judul kolom yang berulang dilewati otomatis. Kode unik barang dibentuk dari Kd Barang dan Kd Brng, contoh `1010301001.000005`. Barang yang kodenya sudah ada tidak ditimpa.

## Keamanan

- Semua tabel memakai Row Level Security. Pengguna yang belum login hanya bisa membaca status mode perbaikan.
- Stok tidak bisa diubah langsung dari aplikasi. Semua perubahan stok lewat fungsi database (`functions.sql`) yang mengunci baris barang dan selalu mencatat mutasinya.
- Riwayat mutasi dan riwayat status tidak punya izin ubah atau hapus.
- Pengguna hanya bisa mengubah nama dan unit kerjanya sendiri, lewat halaman Profil Saya (fungsi `ubah_profil_saya`). NIP, role, dan verifikasi tetap hanya diubah admin. Admin tidak bisa mencabut role atau verifikasi akunnya sendiri.

## Struktur folder

```
supabase/        SQL: skema, fungsi, RLS, data contoh, migrasi
src/
  components/    Komponen tampilan bersama (Layout, Modal, ImageUpload, ...)
  context/       AuthContext (login, profil), PermintaanContext (keranjang, angka di menu), dan PerbaikanContext (mode perbaikan)
  pages/         Halaman: umum, pemohon/, admin/
  services/      Semua query Supabase, dipisah dari tampilan
  utils/         Format tanggal dan angka, kompres foto, baca dan tulis Excel
scripts/         Alat uji: screenshot, pemeriksaan tampilan HP, uji alur lengkap
DESIGN.md        Arah desain dan alasan setiap keputusan visual
```

## Pengujian

Dengan `npm run dev` berjalan:

```bash
# Screenshot desktop dan HP, sekaligus mencatat error console
node scripts/screenshot.mjs /login /daftar

# Pemeriksaan HP: tidak ada scroll ke samping, tombol minimal 44px, garis fokus terlihat
node scripts/cek-tampilan.mjs /login /daftar
```

Untuk halaman yang butuh login, isi `CALIAK_EMAIL` dan `CALIAK_PASSWORD` sebagai variabel lingkungan. `scripts/uji-alur.mjs` menjalankan alur lengkap (ajukan, setujui, serahkan, cek stok) dengan akun admin dan pemohon. Skrip ini membuat permintaan sungguhan di database, jadi jalankan di database uji.
