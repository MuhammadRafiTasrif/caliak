// Dipanggil Vercel Cron sekali sehari (lihat vercel.json). Supabase gratis
// mem-pause proyek yang tidak dipakai 7 hari, jadi fungsi ini membaca database
// lewat RPC status_perbaikan, yang boleh dipanggil tanpa login.
export default async function handler(req, res) {
  // Bila CRON_SECRET diisi di Vercel, hanya Vercel Cron yang boleh memanggil.
  const rahasia = process.env.CRON_SECRET
  if (rahasia && req.headers.authorization !== `Bearer ${rahasia}`) {
    return res.status(401).json({ ok: false, pesan: 'Tidak diizinkan' })
  }

  const url = (process.env.VITE_SUPABASE_URL || '').replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '')
  const kunci = process.env.VITE_SUPABASE_ANON_KEY
  if (!url || !kunci) {
    return res.status(500).json({ ok: false, pesan: 'VITE_SUPABASE_URL atau VITE_SUPABASE_ANON_KEY belum diisi di Vercel' })
  }

  const jawab = await fetch(`${url}/rest/v1/rpc/status_perbaikan`, {
    method: 'POST',
    headers: { apikey: kunci, Authorization: `Bearer ${kunci}`, 'Content-Type': 'application/json' },
    body: '{}',
  })
  if (!jawab.ok) {
    return res.status(502).json({ ok: false, pesan: `Supabase menjawab ${jawab.status}`, isi: await jawab.text() })
  }
  return res.status(200).json({ ok: true, waktu: new Date().toISOString() })
}
