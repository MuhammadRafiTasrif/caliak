import { supabase } from '../lib/supabaseClient'

// usulan_pengadaan punya dua relasi ke profiles (pemohon dan admin yang
// menangani), jadi nama relasinya harus disebut.
const KOLOM_USULAN = `
  id, nomor, requester_id, item_id, nama_barang, spesifikasi, jumlah, satuan, keperluan,
  status, catatan_admin, ada_pembaruan, created_at, updated_at,
  pemohon:profiles!usulan_pengadaan_requester_id_fkey(nama, nip, unit_kerja),
  barang:items(nama, kode_unik, satuan, stok, foto_url)
`

// Pembuatan dan perubahan status lewat fungsi database (supabase/functions.sql).

// itemId diisi untuk barang katalog yang stoknya habis; kosong untuk barang
// yang belum ada di katalog (namaBarang dan satuan wajib). Mengembalikan nomor usulan.
export async function buatUsulan({ itemId = null, namaBarang = null, spesifikasi = null, jumlah, satuan = null, keperluan }) {
  const { data, error } = await supabase.rpc('buat_usulan', {
    p_item_id: itemId,
    p_nama_barang: namaBarang,
    p_spesifikasi: spesifikasi,
    p_jumlah: jumlah,
    p_satuan: satuan,
    p_keperluan: keperluan,
  })
  if (error) throw error
  return data
}

export async function batalkanUsulan(id, catatan) {
  const { error } = await supabase.rpc('batalkan_usulan', { p_usulan_id: id, p_catatan: catatan || null })
  if (error) throw error
}

// statusBaru: 'akan_dibeli' | 'sudah_dibeli' | 'ditolak'
export async function ubahStatusUsulan(id, statusBaru, catatan) {
  const { error } = await supabase.rpc('ubah_status_usulan', {
    p_usulan_id: id,
    p_status_baru: statusBaru,
    p_catatan: catatan || null,
  })
  if (error) throw error
}

export async function ambilUsulanSaya(userId, { halaman = 1, ukuran = 20 } = {}) {
  const dari = (halaman - 1) * ukuran
  const { data, count, error } = await supabase
    .from('usulan_pengadaan')
    .select(KOLOM_USULAN, { count: 'exact' })
    .eq('requester_id', userId)
    .order('created_at', { ascending: false })
    .range(dari, dari + ukuran - 1)
  if (error) throw error
  return { data, total: count ?? 0 }
}

// Untuk admin. Yang masih diajukan diurutkan dari yang paling lama menunggu.
export async function ambilDaftarUsulan({ status, halaman = 1, ukuran = 20 } = {}) {
  const dari = (halaman - 1) * ukuran
  let query = supabase.from('usulan_pengadaan').select(KOLOM_USULAN, { count: 'exact' })
  if (status) query = query.eq('status', status)
  const { data, count, error } = await query
    .order('created_at', { ascending: status === 'diajukan' })
    .range(dari, dari + ukuran - 1)
  if (error) throw error
  return { data, total: count ?? 0 }
}

export async function ambilUsulan(id) {
  const { data, error } = await supabase.from('usulan_pengadaan').select(KOLOM_USULAN).eq('id', id).single()
  if (error) throw error
  return data
}

export async function ambilRiwayatUsulan(usulanId) {
  const { data, error } = await supabase
    .from('usulan_status_logs')
    .select('id, status, catatan, created_at, changed_by, pengubah:profiles(nama)')
    .eq('usulan_id', usulanId)
    .order('created_at')
  if (error) throw error
  return data
}

// Jumlah usulan per status untuk angka di tab. Kunci '' berarti semua status.
export async function hitungUsulanPerStatus(statusDaftar) {
  const hasil = await Promise.all(
    statusDaftar.map(async (status) => {
      let query = supabase.from('usulan_pengadaan').select('id', { count: 'exact', head: true })
      if (status) query = query.eq('status', status)
      const { count, error } = await query
      if (error) throw error
      return [status, count ?? 0]
    }),
  )
  return Object.fromEntries(hasil)
}

export async function hitungUsulanBaru() {
  const { count, error } = await supabase
    .from('usulan_pengadaan')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'diajukan')
  if (error) throw error
  return count ?? 0
}

export async function hitungPembaruanUsulanSaya(userId) {
  const { count, error } = await supabase
    .from('usulan_pengadaan')
    .select('id', { count: 'exact', head: true })
    .eq('requester_id', userId)
    .eq('ada_pembaruan', true)
  if (error) throw error
  return count ?? 0
}
