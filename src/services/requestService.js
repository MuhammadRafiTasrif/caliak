import { supabase } from '../lib/supabaseClient'
import { hitungPembaruanUsulanSaya } from './usulanService'

// requests punya dua relasi ke profiles (pemohon dan admin yang menangani),
// jadi nama relasinya harus disebut: requests_requester_id_fkey.
// Rincian memakai * supaya halaman tetap terbuka di database yang belum punya
// kolom menggantikan (sebelum migrasi_005 dijalankan).
const KOLOM_PERMINTAAN = `
  id, nomor, requester_id, keperluan, tanggal_dibutuhkan, status, catatan_admin, ada_pembaruan, created_at, updated_at,
  pemohon:profiles!requests_requester_id_fkey(nama, nip, unit_kerja),
  rincian:request_items(*,
    barang:items(nama, kode_unik, satuan, stok, stok_diajukan, foto_url))
`

// Pembuatan dan perubahan status lewat fungsi database (supabase/functions.sql).

// items: [{ item_id, jumlah }]
export async function buatPermintaan({ keperluan, tanggalDibutuhkan, items }) {
  const { data, error } = await supabase.rpc('buat_permintaan', {
    p_keperluan: keperluan,
    p_tanggal_dibutuhkan: tanggalDibutuhkan,
    p_items: items,
  })
  if (error) throw error
  return data // id permintaan baru
}

export async function batalkanPermintaan(id, catatan) {
  const { error } = await supabase.rpc('batalkan_permintaan', { p_request_id: id, p_catatan: catatan || null })
  if (error) throw error
}

// Disetujui berarti langsung diserahkan: stok berkurang di dalam fungsi database.
// jumlah: [{ item_id, jumlah }]
// pengganti: [{ menggantikan, item_id, jumlah }], menggantikan = item_id yang diminta
export async function setujuiPermintaan(id, { jumlah, pengganti, catatan }) {
  const { error } = await supabase.rpc('ubah_status_permintaan', {
    p_request_id: id,
    p_status_baru: 'disetujui',
    p_catatan: catatan || null,
    p_jumlah_disetujui: jumlah,
    // Hanya dikirim bila ada, supaya persetujuan biasa tetap jalan di database
    // yang belum menjalankan migrasi_005.
    ...(pengganti.length > 0 && { p_barang_pengganti: pengganti }),
  })
  if (error) throw error
}

// Dipanggil pemohon, atau admin atas nama pemohon. Hanya dari status disetujui.
export async function tandaiDiterima(id) {
  const { error } = await supabase.rpc('tandai_diterima', { p_request_id: id })
  if (error) throw error
}

// Hanya superadmin yang boleh menghapus permintaan yang sudah disetujui.
// Bernilai false juga bila migrasi_015 belum dijalankan.
export async function cekSuperAdmin() {
  const { data, error } = await supabase.rpc('is_super_admin')
  if (error) return false
  return data === true
}

// Superadmin menghapus permintaan yang sudah disetujui atau diterima. Stok barang
// yang disetujui kembali, dan statusnya menjadi dibatalkan dengan alasan ini.
export async function hapusPermintaanDisetujui(id, alasan) {
  const { error } = await supabase.rpc('hapus_permintaan_disetujui', { p_request_id: id, p_alasan: alasan })
  if (error) throw error
}

export async function tolakPermintaan(id, alasan) {
  const { error } = await supabase.rpc('ubah_status_permintaan', {
    p_request_id: id,
    p_status_baru: 'ditolak',
    p_catatan: alasan,
  })
  if (error) throw error
}

export async function tandaiPermintaanDilihat() {
  const { error } = await supabase.rpc('tandai_permintaan_dilihat')
  if (error) throw error
}

// Permintaan milik pengguna yang login (RLS membatasi ke miliknya sendiri,
// tetapi admin juga bisa melihat semua, jadi tetap disaring per pemohon).
export async function ambilPermintaanSaya(userId, { halaman = 1, ukuran = 20 } = {}) {
  const dari = (halaman - 1) * ukuran
  const { data, count, error } = await supabase
    .from('requests')
    .select(KOLOM_PERMINTAAN, { count: 'exact' })
    .eq('requester_id', userId)
    .order('created_at', { ascending: false })
    .range(dari, dari + ukuran - 1)
  if (error) throw error
  return { data, total: count ?? 0 }
}

// Untuk admin. tanggalDari/tanggalSampai berformat 2026-11-27 (WIB).
export async function ambilDaftarPermintaan({ status, tanggalDari, tanggalSampai, halaman = 1, ukuran = 20 } = {}) {
  const dari = (halaman - 1) * ukuran
  let query = supabase.from('requests').select(KOLOM_PERMINTAAN, { count: 'exact' })
  if (status) query = query.eq('status', status)
  if (tanggalDari) query = query.gte('created_at', `${tanggalDari}T00:00:00+07:00`)
  if (tanggalSampai) query = query.lte('created_at', `${tanggalSampai}T23:59:59.999+07:00`)
  const { data, count, error } = await query
    .order('created_at', { ascending: status === 'menunggu' })
    .range(dari, dari + ukuran - 1)
  if (error) throw error
  return { data, total: count ?? 0 }
}

// Jumlah permintaan per status untuk angka di tab Persetujuan, dengan filter
// tanggal yang sama dengan daftarnya. Kunci '' berarti semua status.
export async function hitungPerStatus(statusDaftar, { tanggalDari, tanggalSampai } = {}) {
  const hasil = await Promise.all(
    statusDaftar.map(async (status) => {
      let query = supabase.from('requests').select('id', { count: 'exact', head: true })
      if (status) query = query.eq('status', status)
      if (tanggalDari) query = query.gte('created_at', `${tanggalDari}T00:00:00+07:00`)
      if (tanggalSampai) query = query.lte('created_at', `${tanggalSampai}T23:59:59.999+07:00`)
      const { count, error } = await query
      if (error) throw error
      return [status, count ?? 0]
    }),
  )
  return Object.fromEntries(hasil)
}

export async function ambilPermintaan(id) {
  const { data, error } = await supabase.from('requests').select(KOLOM_PERMINTAAN).eq('id', id).single()
  if (error) throw error
  return data
}

export async function ambilRiwayatStatus(requestId) {
  const { data, error } = await supabase
    .from('request_status_logs')
    .select('id, status, catatan, created_at, changed_by, pengubah:profiles(nama)')
    .eq('request_id', requestId)
    .order('created_at')
  if (error) throw error
  return data
}

const KOLOM_LOG = `
  id, status, catatan, created_at,
  pengubah:profiles(nama),
  permintaan:requests(nomor, pemohon:profiles!requests_requester_id_fkey(nama, unit_kerja))
`

function saringLog(query, { tanggalDari, tanggalSampai, status }) {
  if (tanggalDari) query = query.gte('created_at', `${tanggalDari}T00:00:00+07:00`)
  if (tanggalSampai) query = query.lte('created_at', `${tanggalSampai}T23:59:59.999+07:00`)
  if (status) query = query.eq('status', status)
  return query
}

// Riwayat perubahan status semua permintaan (untuk admin).
export async function ambilHalamanLogStatus({ halaman = 1, ukuran = 50, ...saring } = {}) {
  const dari = (halaman - 1) * ukuran
  const { data, count, error } = await saringLog(
    supabase.from('request_status_logs').select(KOLOM_LOG, { count: 'exact' }),
    saring,
  )
    .order('created_at', { ascending: false })
    .range(dari, dari + ukuran - 1)
  if (error) throw error
  return { data, total: count ?? 0 }
}

export async function ambilSemuaLogStatus(saring = {}) {
  const semua = []
  for (let dari = 0; ; dari += 1000) {
    const { data, error } = await saringLog(supabase.from('request_status_logs').select(KOLOM_LOG), saring)
      .order('created_at', { ascending: false })
      .range(dari, dari + 999)
    if (error) throw error
    semua.push(...data)
    if (data.length < 1000) return semua
  }
}

export async function ambilRingkasanDashboard() {
  const { data, error } = await supabase.rpc('ringkasan_dashboard')
  if (error) throw error
  return data
}

// Permintaan dan usulan yang statusnya berubah sejak terakhir dilihat.
// Usulan dihitung 0 bila tabelnya belum ada (migrasi_008 belum dijalankan).
export async function hitungPembaruanSaya(userId) {
  const { count, error } = await supabase
    .from('requests')
    .select('id', { count: 'exact', head: true })
    .eq('requester_id', userId)
    .eq('ada_pembaruan', true)
  if (error) throw error
  const usulan = await hitungPembaruanUsulanSaya(userId).catch(() => 0)
  return (count ?? 0) + usulan
}

export async function hitungMenunggu() {
  const { count, error } = await supabase
    .from('requests')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'menunggu')
  if (error) throw error
  return count ?? 0
}
