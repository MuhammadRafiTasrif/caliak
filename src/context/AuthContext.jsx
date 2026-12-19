import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { lepasNotifikasiSaatKeluar } from '../services/notifikasiService'
import { ambilProfil } from '../services/userService'

const AuthContext = createContext(null)

// Ditulis bila sesi berakhir bukan karena pengguna menekan Keluar, supaya
// halaman Masuk bisa menjelaskan kenapa pengguna harus masuk lagi.
export const TANDA_SESI_BERAKHIR = 'caliak-sesi-berakhir'

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [memuatSesi, setMemuatSesi] = useState(true)
  const [memuatProfil, setMemuatProfil] = useState(false)
  const [errorProfil, setErrorProfil] = useState('')
  const keluarSendiri = useRef(false)

  const userId = session?.user?.id

  // 1. Ambil sesi yang tersimpan, lalu dengarkan perubahan login/logout.
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setMemuatSesi(false)
    })

    const { data } = supabase.auth.onAuthStateChange((event, sesiBaru) => {
      // Jangan memanggil query Supabase di dalam callback ini (bisa macet).
      // Profil diambil oleh useEffect di bawah saat userId berubah.
      if (event === 'SIGNED_OUT') {
        if (!keluarSendiri.current) sessionStorage.setItem(TANDA_SESI_BERAKHIR, '1')
        keluarSendiri.current = false
      }
      setSession(sesiBaru)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  // 2. Ambil profil setiap kali pengguna yang login berganti.
  useEffect(() => {
    if (!userId) {
      setProfile(null)
      return
    }
    muatProfil(userId)
  }, [userId])

  async function muatProfil(id) {
    setMemuatProfil(true)
    setErrorProfil('')
    try {
      const data = await ambilProfil(id)
      setProfile(data)
      if (!data) setErrorProfil('Profil akun tidak ditemukan. Hubungi Admin.')
    } catch (err) {
      setErrorProfil('Gagal memuat profil. Coba muat ulang halaman.')
      console.error(err)
    } finally {
      setMemuatProfil(false)
    }
  }

  async function login(email, password) {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw error
  }

  // Data tambahan dikirim sebagai metadata; trigger handle_new_user
  // di database memindahkannya ke tabel profiles.
  async function register({ email, password, nip, nama, unitKerja }) {
    // NIP dicek dulu: bila sudah dipakai, Supabase hanya membalas
    // "Database error saving new user". Lewati bila migrasi_017 belum ada.
    const cek = await supabase.rpc('nip_sudah_terdaftar', { p_nip: nip })
    if (cek.data === true) throw new Error('NIP_SUDAH_TERDAFTAR')
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { nip, nama, unit_kerja: unitKerja } },
    })
    if (error) throw error
    // session null berarti Supabase meminta konfirmasi email dulu.
    return { perluKonfirmasiEmail: !data.session }
  }

  // Keluar harus selalu berhasil. signOut tetap menghubungi server, dan bila
  // server tidak terjangkau (koneksi putus) sesi tidak ikut dihapus. Karena
  // itu sesi yang tersimpan di browser dihapus langsung dari sini.
  async function logout() {
    // Selagi masih login: lepas langganan notifikasi perangkat ini.
    await lepasNotifikasiSaatKeluar()
    keluarSendiri.current = true
    const { error } = await supabase.auth.signOut({ scope: 'local' })
    if (error) {
      console.warn('Server tidak terjangkau saat keluar, sesi dihapus di perangkat:', error.message)
      Object.keys(localStorage)
        .filter((k) => k.startsWith('sb-') && k.endsWith('-auth-token'))
        .forEach((k) => localStorage.removeItem(k))
      setSession(null)
    }
  }

  const nilai = {
    session,
    user: session?.user ?? null,
    profile,
    role: profile?.role ?? null,
    isAdmin: profile?.role === 'admin',
    isVerified: profile?.is_verified === true,
    loading: memuatSesi || memuatProfil || (Boolean(userId) && !profile && !errorProfil),
    errorProfil,
    login,
    register,
    logout,
    muatUlangProfil: () => userId && muatProfil(userId),
    // Tanpa layar memuat, supaya halaman yang sedang dibuka tidak dipasang
    // ulang. Dipakai setelah pengguna menyimpan profilnya sendiri.
    segarkanProfil: async () => userId && setProfile(await ambilProfil(userId)),
  }

  return <AuthContext.Provider value={nilai}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth harus dipakai di dalam <AuthProvider>')
  return ctx
}

// Halaman awal setelah login, sesuai role.
export function halamanAwal(role) {
  return role === 'admin' ? '/admin' : '/katalog'
}
