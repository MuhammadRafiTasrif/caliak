import { supabase } from '../lib/supabaseClient'

// Keduanya mengembalikan { aktif, diubah_pada }.

export async function ambilStatusPerbaikan() {
  const { data, error } = await supabase.rpc('status_perbaikan')
  if (error) throw error
  return data
}

// Hanya admin, diperiksa lagi di dalam fungsi database.
export async function aturModePerbaikan(aktif) {
  const { data, error } = await supabase.rpc('atur_mode_perbaikan', { p_aktif: aktif })
  if (error) throw error
  return data
}
