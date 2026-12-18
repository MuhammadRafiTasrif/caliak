import { supabase } from '../lib/supabaseClient'

const KUNCI_PUBLIK = import.meta.env.VITE_VAPID_PUBLIC_KEY

// Keadaan notifikasi di perangkat ini, untuk menentukan apa yang ditampilkan di Profil:
//   'belum-diatur'         kunci VAPID belum diisi di .env atau Vercel
//   'iphone-perlu-pasang'  iPhone/iPad yang membuka CALIAK dari Safari, belum dari Layar Utama
//   'tidak-didukung'       browser tanpa dukungan notifikasi web
//   'diblokir'             pengguna pernah menolak izin notifikasi
//   'perlu-izin'           jendela izin ditutup tanpa memilih, atau tidak muncul
//   'mati' | 'aktif'
export async function keadaanNotifikasi() {
  if (!KUNCI_PUBLIK) return 'belum-diatur'
  const didukung = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
  if (!didukung) return iPhone() && !dariLayarUtama() ? 'iphone-perlu-pasang' : 'tidak-didukung'
  if (Notification.permission === 'denied') return 'diblokir'
  const langganan = await langgananSekarang()
  if (!langganan || Notification.permission !== 'granted') return 'mati'
  // Disimpan ulang setiap kali dicek, supaya database tetap sama dengan browser
  // (misalnya setelah data langganan diperbarui browser).
  await simpan(langganan)
  return 'aktif'
}

export async function aktifkanNotifikasi() {
  const izin = await Notification.requestPermission()
  if (izin !== 'granted') throw new Error(izin === 'denied' ? 'diblokir' : 'perlu-izin')
  const reg = await navigator.serviceWorker.ready
  let langganan = await reg.pushManager.getSubscription()
  if (!langganan) {
    try {
      langganan = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keByte(KUNCI_PUBLIK) })
    } catch (err) {
      // Pesan Chrome di sini bisa berisi "permission denied" walau izinnya sudah
      // diberikan, jadi tidak diteruskan ke pesanError (yang membacanya sebagai hak akses).
      console.warn('Pendaftaran notifikasi gagal:', err.message)
      throw new Error('Browser gagal mendaftar ke layanan notifikasi. Periksa koneksi internet, lalu coba lagi.')
    }
  }
  await simpan(langganan)
}

export async function matikanNotifikasi() {
  const langganan = await langgananSekarang()
  if (!langganan) return
  const { error } = await supabase.rpc('hapus_langganan_push', { p_endpoint: langganan.endpoint })
  if (error) throw error
  await langganan.unsubscribe()
}

// Mengembalikan jumlah perangkat milik pengguna yang dikirimi notifikasi uji.
export async function kirimNotifikasiUji() {
  const { data, error } = await supabase.rpc('uji_notifikasi_saya')
  if (error) throw error
  return data
}

// Dipanggil saat keluar, supaya HP yang dipakai bergantian tidak menerima
// notifikasi akun sebelumnya. Dibatasi 3 detik agar keluar tidak tertahan.
export function lepasNotifikasiSaatKeluar() {
  if (!('serviceWorker' in navigator)) return Promise.resolve()
  const lepas = matikanNotifikasi().catch((e) => console.warn('Langganan notifikasi tidak terlepas:', e.message))
  return Promise.race([lepas, new Promise((r) => setTimeout(r, 3000))])
}

async function langgananSekarang() {
  const reg = await navigator.serviceWorker.getRegistration()
  return reg ? reg.pushManager.getSubscription() : null
}

async function simpan(langganan) {
  const { endpoint, keys } = langganan.toJSON()
  const { error } = await supabase.rpc('simpan_langganan_push', {
    p_endpoint: endpoint,
    p_p256dh: keys.p256dh,
    p_auth: keys.auth,
  })
  if (error) throw error
}

function iPhone() {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

function dariLayarUtama() {
  return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true
}

function keByte(base64url) {
  const b64 = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
}
