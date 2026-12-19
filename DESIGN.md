# Arah Desain CALIAK

Bagian "Arahan" berisi ketentuan dari pemilik proyek. Bagian lain menjelaskan
cara ketentuan itu diterapkan, dengan alasan satu baris per keputusan.

## Arahan (dari pemilik proyek)

- Bersih, formal, bergaya aplikasi pemerintahan.
- Palet warna (pengganti biru tua di spesifikasi awal), sekaligus tema bawaan:
  magenta tua #A21CAF, magenta #D946EF, cyan tua #0E7490, cyan #06B6D4,
  cyan muda #67E8F9, latar #F6F9FC.
- Contoh tampilan dari pemilik: sidebar bergradasi magenta ke cyan, menu aktif putih,
  badge cyan, tab aktif cyan tua, tombol utama bergradasi, judul halaman magenta tua.
- Ada tema gelap.
- Mobile-first. Tabel di HP berubah menjadi kartu.
- Badge status: menunggu kuning, disetujui biru, diterima hijau, ditolak merah, dibatalkan abu-abu. Selesai (hanya data lama) juga hijau, karena artinya sama: barang sudah di tangan pemohon.
- Logo atau teks "CALIAK" di header dengan tagline "Catatan Logistik Akurat dan Informasi Ketersediaan".
- Ikon dari lucide-react.
- Halaman perbaikan memakai animasi.

## Design Read

Aplikasi internal pencatatan BMN untuk pegawai dan pengelola barang di instansi pemerintah.
Warnanya cerah karena itu palet pilihan pemilik, tetapi tata letaknya tetap formal dan tenang.
Dial: ENERGY 2 / RHYTHM 1 / MOTION 1.

Alasan dial: pengguna membuka aplikasi untuk menyelesaikan tugas administrasi (mengajukan,
menyetujui, mencatat). ENERGY naik satu tingkat hanya karena warna merek lebih hidup, bukan
karena ada hiasan tambahan. Tata letak antarhalaman sengaja seragam supaya pegawai cepat hafal
posisi tombol. Gerak hanya pada hover, fokus, dan laci menu. Pengecualian: halaman perbaikan.

## Keputusan dan alasannya

| Keputusan | Alasan |
|---|---|
| Gradasi magenta tua ke cyan tua pada sidebar, header HP, panel halaman Masuk, dan tombol utama | Ditetapkan pemilik sebagai identitas aplikasi. Gradasi hanya dipakai di area merek dan aksi utama, tidak di kartu atau tabel. |
| Semua warna lewat variabel CSS (`--primer-*`, `--slate-*`, `--latar`, `--permukaan`) | Tema gelap cukup mengganti nilai variabel, jadi kode halaman tidak perlu ditulis dua kali. |
| Latar halaman #F6F9FC, kartu putih dengan garis tepi | Latar dari palet pemilik. Kartu sudah terpisah dari latar lewat warna dan garis, jadi tidak perlu bayangan. |
| Tab dan pilihan aktif cyan tua #0E7490 | Mengikuti contoh pemilik. Cyan tua dipilih, bukan cyan #06B6D4, karena teks putih di atas cyan biasa tidak terbaca (kontras di bawah 3:1). |
| Badge angka cyan muda dengan teks cyan sangat gelap | Badge harus menonjol di atas gradasi sidebar. Teks gelap di atas cyan muda kontrasnya 7.41:1. |
| Judul halaman magenta tua | Mengikuti contoh pemilik. Memberi warna merek tanpa menambah elemen baru. |
| Menu aktif berlatar putih dengan teks magenta | Mengikuti contoh pemilik. Kontrasnya paling kuat di atas gradasi, jadi posisi pengguna jelas. |
| Tema terang sebagai bawaan, tema gelap lewat tombol | Ditetapkan pemilik. Pilihan diingat di browser masing-masing. Skrip kecil di `index.html` memasang tema sebelum halaman tergambar supaya tidak berkedip putih. |
| Tombol tema di sidebar admin (ikon di samping Keluar), header pemohon, dan halaman Masuk | Tiga tempat yang selalu terlihat di setiap peran, termasuk sebelum login. |
| Tema gelap: latar biru sangat gelap, bukan hitam murni | Hitam murni dengan teks putih terlalu tajam untuk dibaca lama. Biru gelap juga masih senada dengan cyan. |
| Tema gelap: skala warna dibalik (angka besar menjadi terang) | Kelas yang sama, misalnya `text-slate-900`, tetap berarti teks paling kuat di kedua tema. |
| Tema gelap: gradasi memakai magenta dan cyan yang lebih gelap | Gradasi terang terlalu menyilaukan di samping latar gelap. Teks putih di atasnya tetap di atas 9:1. |
| Warna badge status tetap, dengan varian gelap | Ditetapkan pemilik. Setiap badge juga memuat teks status, tidak hanya warna. |
| Font Plus Jakarta Sans | Huruf buatan desainer Indonesia untuk identitas kota Jakarta, terbaca jelas di ukuran kecil. |
| Ikon lucide-react | Ditetapkan pemilik. Setiap ikon dipasangkan dengan label teks atau label untuk pembaca layar. |
| Radius 8px untuk tombol dan input, 12px untuk kartu | Dua ukuran saja: kontrol sedikit lebih tegas dari wadah. Tidak ada elemen berbentuk pil kecuali badge. |
| Kode unik barang ditampilkan dalam huruf tetap di label abu-abu | Kode BMN dan NUP adalah hal yang dicari dan dicocokkan pengelola barang, jadi tampilannya sama di semua layar. |
| Target sentuh minimal 44px | Banyak pegawai memakai HP untuk mengajukan permintaan. |
| Notifikasi di HP diaktifkan dari kartu di halaman Profil, per perangkat | Izin notifikasi diminta saat pengguna menekan tombol, bukan saat halaman dibuka, karena browser memblokir permintaan yang muncul tiba-tiba. Setiap keadaan punya petunjuknya sendiri: diblokir (cara mengizinkan lagi), iPhone dari Safari (cara memasang di Layar Utama), browser tanpa dukungan. Service worker tidak menyimpan halaman di cache supaya deploy baru langsung terpakai. |
| Setelah login, jendela "Izinkan notifikasi CALIAK" muncul sekali bila notifikasi di perangkat itu belum aktif | Diminta pemilik supaya setiap pengguna memilih sejak awal. Muncul hanya setelah menekan Masuk, tidak di setiap muat ulang, dan tidak muncul bila notifikasi sudah aktif atau diblokir. Izin tetap diminta lewat tombol. Jendela dan kartu Profil memuat pesan untuk menekan Lihat bila Chrome menandai notifikasi CALIAK sebagai spam, karena alamat vercel.app membuat Chrome lebih curiga. |
| Stok gudang tetap tampil apa adanya. Jumlah yang ada di permintaan menunggu ditandai "N sedang diajukan", dan barang yang seluruh stoknya sudah diajukan diganti tombolnya dengan alasan "Belum bisa diminta" | Diminta pemilik: stok fisik belum berkurang sebelum disetujui, tetapi orang lain tidak boleh meminta jatah yang sudah diajukan. Pemohon perlu tahu kenapa barang yang stoknya terlihat ada tidak bisa dipilih. Di Persetujuan, batas jumlah dihitung tanpa jatah permintaan itu sendiri, sama dengan aturan di database. |
| Permintaan yang sudah disetujui atau diterima punya tombol "Hapus dan kembalikan stok" di Persetujuan, hanya untuk superadmin, dengan alasan wajib | Diminta pemilik untuk salah input atau barang yang dikembalikan. Datanya tidak dibuang karena kartu stok mengacu ke nomor permintaan: statusnya menjadi Dibatalkan, stok kembali lewat mutasi koreksi, dan pemohon melihat alasannya. Jendela konfirmasi menampilkan stok sebelum dan sesudah. |
| Label "Superadmin" bergaris tepi di samping label Admin di Kelola Pengguna | Diminta pemilik supaya terlihat siapa yang punya hak menghapus. Garis tepi membedakannya dari label Admin tanpa warna isi baru, dan warnanya tetap terbaca di tema gelap. Daftar superadmin tetap hanya diubah lewat SQL Editor. |
| Halaman Masuk menampilkan "Sesi Anda sudah berakhir" (kuning) bila sesi habis bukan karena menekan Keluar | Pengguna yang tiba-tiba kembali ke halaman Masuk perlu tahu itu bukan salahnya. Tidak muncul setelah menekan Keluar sendiri. |
| Halaman perbaikan: kunci pas mengencangkan rak barang, berulang setiap 10 detik | Animasi diminta pemilik. Rak dan kardus dipilih karena aplikasi ini mengurus barang persediaan. Di halaman ini tidak ada tugas yang terganggu oleh gerak, dan animasi berhenti bila pengguna mematikannya di perangkat. |
| Kartu Katalog tetap ringkas, foto besar muncul di pop up saat kartu diklik | Daftar padat lebih cepat dicari karena kebanyakan barang belum punya foto. Foto di pop up tidak dipotong supaya barangnya mudah dikenali. |
| Barang pengganti ditampilkan di bawah barang yang diminta, bukan menimpanya | Pemohon perlu tahu apa yang berubah dari permintaannya. |
| Tombol mode perbaikan di bawah sidebar, dengan pita kuning di semua halaman admin selama aktif | Bisa dijangkau dari halaman mana pun. Pita mencegah admin lupa mematikannya, karena admin sendiri tidak melihat halaman perbaikan. |
| Sapaan "Halo, nama" di Katalog dan Dashboard, kata sapaannya berganti bahasa secara acak setiap 3 menit | Diminta pemilik. Jedanya panjang supaya tidak mengganggu orang yang sedang mencari barang. Bahasa dipilih acak dan tidak pernah sama dua kali berturut-turut; bila pengguna mematikan animasi di perangkat, sapaan tetap "Halo". Nama dipendekkan menjadi nama panggilan; awalan seperti Muhammad dilewati karena biasanya bukan nama panggilan. Pembaca layar hanya mendengar "Halo, nama". |
| Gambar pegawai BPS Kabupaten Pasaman (tanpa latar) sebagai latar kartu sapaan, di sisi kanan | Diminta pemilik sebagai pengganti animasi mobil paket. Gambar memudar ke kiri lewat mask gradasi, opacity 35% di layar lebar dan 25% di HP. Di HP lebarnya setengah kartu supaya tidak menimpa "Selamat datang di CALIAK."; kontras teks diukur per piksel di bawah teks dan tetap di atas 4.5:1 sampai lebar 320px. Gambar hanya hiasan (alt kosong), tidak bisa diklik. Animasi paket lama ada di riwayat git bila ingin dikembalikan. |
| Profil dibuka dari nama di header (admin: di sidebar), di HP lewat menu bawah keempat | Nama pengguna sudah ada di tempat itu, jadi tidak perlu menu baru di desktop. NIP dan email hanya ditampilkan karena dipakai admin untuk verifikasi. |
| Usulan pengadaan terpisah dari permintaan biasa, dengan nomor USL sendiri | Permintaan biasa langsung mengurangi stok saat disetujui, sedangkan barang yang habis atau belum ada belum punya stok. Memisahkannya menjaga aturan stok tetap sederhana. Badge-nya mengikuti pola warna permintaan: diajukan kuning, akan dibeli biru, sudah dibeli hijau. |
| Pendaftaran yang tidak memenuhi syarat ditolak, bukan dihapus | Menghapus akun tidak bisa dibatalkan dan pemiliknya tidak tahu sebabnya. Akun yang ditolak tetap ada, keluar dari antrean dan badge, dan pemiliknya membaca alasannya di halaman tunggu. Alasan wajib diisi, dan penolakan bisa dipulihkan dari tab Ditolak. Tombol Tolak memakai teks merah di tombol sekunder supaya tidak bersaing dengan Verifikasi. |
| Katalog pemohon tanpa filter kategori; stok dipilih lewat dua tombol "Stok tersedia" dan "Semua barang" | Di HP, kotak cari, pilihan kategori, kotak centang, dan petunjuknya memakan hampir satu layar sebelum barang pertama. Pemohon mencari barang dengan nama, bukan kategori. Dua tombol lebih jelas daripada kotak centang yang perlu kalimat petunjuk. Kategori tetap ada di detail barang dan di Kelola Barang. |
| Di HP, kepanjangan CALIAK disembunyikan dan label menu bawah dipendekkan (Ajukan, Permintaan) | Kepanjangan membuat header pemohon dua baris, dan label "Buat Permintaan" dan "Permintaan Saya" berdempetan di lebar 360px. |
| Jumlah di Buat Permintaan memakai tombol kurang dan tambah | Sama dengan pengatur jumlah di Katalog dan mudah ditekan jempol; angkanya tetap bisa diketik untuk jumlah besar. |
| Foto usulan opsional dan langsung dikompres tanpa jendela potong | Foto usulan hanya contoh untuk PBJ, jadi langkah potong tidak sepadan dengan repotnya di HP. Foto disimpan di folder milik pengguna, dan `buat_usulan` hanya menerima alamat dari folder itu supaya admin tidak diarahkan ke gambar dari situs lain. |
| Usulan pengadaan dibagi "Sudah ada di katalog" (tambah stok) dan "Belum ada di katalog" | Untuk barang yang sudah terdaftar, pengguna cukup mencari dan memilihnya, jadi nama dan satuan selalu sama dengan katalog dan admin tidak menerima nama yang berbeda-beda untuk barang yang sama. Tambah stok boleh walau stok masih ada, karena kebutuhan kegiatan besar bisa melebihi stok. Kedua pilihan ada di menu Ajukan, tempat pegawai mencari jalan untuk meminta barang. |
| Tombol Usulkan pengadaan menggantikan tulisan "Stok habis" di kartu Katalog | Pegawai yang menemukan barang habis langsung punya jalan keluar di tempat yang sama. |
| Garis fokus magenta di area terang, putih di area bergradasi | Pengguna keyboard harus selalu bisa melihat posisinya. |

## Kontras (diuji dengan contrast-check.py dari antislop-human)

Semua pasangan lolos WCAG AA untuk teks normal (minimal 4.5:1).

| Tema | Pasangan | Rasio |
|---|---|---|
| Terang | Teks `slate-600` di latar #F6F9FC | 7.17 |
| Terang | Judul magenta tua `primer-900` di latar | 9.49 |
| Terang | Teks putih di magenta tua #A21CAF (awal gradasi) | 6.32 |
| Terang | Teks putih di cyan tua #0E7490 (akhir gradasi, tab aktif) | 5.36 |
| Terang | Teks putih 90% di cyan tua (tagline, pasangan terendah) | 4.67 |
| Terang | Teks cyan sangat gelap di badge cyan muda | 7.41 |
| Terang | Garis fokus `primer-600` di putih | 4.71 |
| Gelap | Teks `slate-600` di latar gelap | 9.13 |
| Gelap | Judul `primer-900` di latar gelap | 16.23 |
| Gelap | Teks `slate-900` di kartu gelap | 15.64 |
| Gelap | Teks putih di magenta gradasi gelap | 10.03 |
| Gelap | Teks putih di cyan gradasi gelap | 9.11 |

Pemeriksaan tampilan HP (`scripts/cek-tampilan.mjs`) lolos di kedua tema untuk semua halaman
admin dan pemohon: tidak ada scroll ke samping, target sentuh minimal 44px, dan garis fokus terlihat.
