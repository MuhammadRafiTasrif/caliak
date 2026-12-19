import { supabase } from '../lib/supabaseClient'

const KOLOM_PROFIL = 'id, email, nip, nama, unit_kerja, role, is_verified, created_at'
const KOLOM_PENOLAKAN = 'ditolak_pada, alasan_ditolak'

// Kolom penolakan baru ada setelah migrasi_009. Sebelum itu query dijalankan
// ulang tanpa kolom dan filternya, supaya halaman tetap terbuka.
const belumMigrasi009 = (error) => error?.message?.includes('ditolak_pada')

export async function ambilProfil(userId) {
  const ambil = (kolom) => supabase.from('profiles').select(kolom).eq('id', userId).maybeSingle()
  let { data, error } = await ambil(`id, nip, nama, unit_kerja, role, is_verified, ${KOLOM_PENOLAKAN}`)
  if (belumMigrasi009(error)) ({ data, error } = await ambil('id, nip, nama, unit_kerja, role, is_verified'))
  if (error) throw error
  return data
}

// Pengguna mengubah profilnya sendiri. NIP tidak ikut: hanya admin yang mengubahnya.
export async function ubahProfilSaya({ nama, unitKerja }) {
  const { error } = await supabase.rpc('ubah_profil_saya', { p_nama: nama, p_unit_kerja: unitKerja })
  if (error) throw error
}

// Kata sandi lama dicek dengan masuk ulang, supaya orang lain yang memakai
// perangkat yang masih login tidak bisa menggantinya.
export async function gantiKataSandi({ email, sandiLama, sandiBaru }) {
  const cek = await supabase.auth.signInWithPassword({ email, password: sandiLama })
  if (cek.error) {
    throw new Error(cek.error.message.includes('Invalid login credentials') ? 'Kata sandi lama salah.' : cek.error.message)
  }
  const { error } = await supabase.auth.updateUser({ password: sandiBaru })
  if (error) throw error
}

// Untuk admin. status: 'menunggu' | 'ditolak' | 'terverifikasi' | 'admin' | ''
// 'menunggu' tidak memuat akun yang pendaftarannya ditolak.
export async function ambilDaftarPengguna(opsi = {}) {
  try {
    return await daftarPengguna(opsi, true)
  } catch (err) {
    if (!belumMigrasi009(err)) throw err
    if (opsi.status === 'ditolak') throw new Error('Database belum diperbarui. Jalankan file migrasi terbaru di SQL Editor Supabase.')
    return daftarPengguna(opsi, false)
  }
}

async function daftarPengguna({ status = '', cari = '', halaman = 1, ukuran = 30 }, adaPenolakan) {
  const dari = (halaman - 1) * ukuran
  let query = supabase
    .from('profiles')
    .select(adaPenolakan ? `${KOLOM_PROFIL}, ${KOLOM_PENOLAKAN}` : KOLOM_PROFIL, { count: 'exact' })
  if (status === 'menunggu') {
    query = query.eq('is_verified', false)
    if (adaPenolakan) query = query.is('ditolak_pada', null)
  }
  if (status === 'ditolak') query = query.eq('is_verified', false).not('ditolak_pada', 'is', null)
  if (status === 'terverifikasi') query = query.eq('is_verified', true)
  if (status === 'admin') query = query.eq('role', 'admin')

  const kata = cari.replace(/[,()%]/g, ' ').trim()
  if (kata) query = query.or(`nama.ilike.%${kata}%,nip.ilike.%${kata}%,email.ilike.%${kata}%,unit_kerja.ilike.%${kata}%`)

  const { data, count, error } = await query
    .order('is_verified')
    .order('created_at', { ascending: false })
    .range(dari, dari + ukuran - 1)
  if (error) throw error
  return { data, total: count ?? 0 }
}

// perubahan: sebagian dari { nama, nip, unit_kerja, role, is_verified }
export async function ubahPengguna(id, perubahan) {
  const { error } = await supabase.from('profiles').update(perubahan).eq('id', id)
  if (error) throw error
}

// Hanya admin, untuk akun yang belum diverifikasi. Akun tidak dihapus.
export async function tolakPendaftaran(id, alasan) {
  const { error } = await supabase.rpc('tolak_pendaftaran', { p_user_id: id, p_alasan: alasan })
  if (error) throw error
}

// Akun yang ditolak kembali ke antrean verifikasi.
export async function pulihkanPendaftaran(id) {
  const { error } = await supabase.rpc('pulihkan_pendaftaran', { p_user_id: id })
  if (error) throw error
}

// Hanya admin. Lewat fungsi database karena aplikasi tidak memegang kunci service role.
export async function aturUlangSandi(id, sandiBaru) {
  const { error } = await supabase.rpc('atur_ulang_sandi', { p_user_id: id, p_sandi_baru: sandiBaru })
  if (error) throw error
}

// Akun yang menunggu verifikasi, tanpa yang pendaftarannya sudah ditolak.
export async function hitungBelumVerifikasi() {
  const hitung = (adaPenolakan) => {
    const query = supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('is_verified', false)
    return adaPenolakan ? query.is('ditolak_pada', null) : query
  }
  let { count, error } = await hitung(true)
  // Permintaan HEAD tidak membawa pesan error, jadi bila gagal dicoba lagi tanpa filter penolakan.
  if (error) ({ count, error } = await hitung(false))
  if (error) throw error
  return count ?? 0
}

// Id akun superadmin, untuk label di Kelola Pengguna. Kosong bila
// migrasi_016 belum dijalankan, supaya halaman tetap terbuka.
export async function ambilIdSuperAdmin() {
  const { data, error } = await supabase.rpc('daftar_super_admin')
  if (error) return new Set()
  return new Set(data ?? [])
}
