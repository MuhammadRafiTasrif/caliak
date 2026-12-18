import webpush from 'web-push'

// Dipanggil database (pemicu kabari_perubahan lewat pg_net) setiap ada
// permintaan atau usulan baru, atau statusnya berubah. Isi kiriman:
//   { judul, isi, url, tag, langganan: [{ endpoint, p256dh, auth }] }
// Fungsi ini mengirim notifikasi ke setiap HP, lalu meminta database membuang
// HP yang sudah tidak terdaftar.
export default async function handler(req, res) {
  // trim: nilai yang ditempel di Vercel kadang ikut membawa spasi atau baris baru.
  const rahasia = (process.env.NOTIF_RAHASIA || '').trim()
  if (req.method !== 'POST') return res.status(405).json({ ok: false, pesan: 'Hanya POST' })
  if (!rahasia) return res.status(500).json({ ok: false, pesan: 'NOTIF_RAHASIA belum terbaca di Vercel' })
  if (req.headers.authorization !== `Bearer ${rahasia}`) {
    return res.status(401).json({ ok: false, pesan: 'Tidak diizinkan' })
  }

  const publik = process.env.VITE_VAPID_PUBLIC_KEY
  const privat = process.env.VAPID_PRIVATE_KEY
  if (!publik || !privat) {
    return res.status(500).json({ ok: false, pesan: 'VITE_VAPID_PUBLIC_KEY atau VAPID_PRIVATE_KEY belum diisi di Vercel' })
  }

  const { judul, isi, url, tag, langganan } = req.body ?? {}
  if (!Array.isArray(langganan) || langganan.length === 0) return res.status(200).json({ ok: true, terkirim: 0 })

  // Layanan notifikasi memakai alamat ini untuk menghubungi pengirim bila ada masalah.
  const situs = process.env.VERCEL_PROJECT_PRODUCTION_URL || req.headers.host
  webpush.setVapidDetails(`https://${situs}`, publik, privat)

  const isiNotifikasi = JSON.stringify({ judul, isi, url, tag })
  const hasil = await Promise.allSettled(
    langganan.map((l) =>
      webpush.sendNotification({ endpoint: l.endpoint, keys: { p256dh: l.p256dh, auth: l.auth } }, isiNotifikasi, {
        TTL: 24 * 60 * 60,
        urgency: 'high',
      }),
    ),
  )

  // 404 dan 410: HP itu sudah tidak terdaftar (izin dicabut atau aplikasi dihapus).
  const kedaluwarsa = []
  const gagal = []
  hasil.forEach((h, i) => {
    if (h.status === 'fulfilled') return
    const kode = h.reason?.statusCode
    if (kode === 404 || kode === 410) kedaluwarsa.push(langganan[i].endpoint)
    else gagal.push({ kode, pesan: h.reason?.body || h.reason?.message })
  })
  if (gagal.length) console.warn('Notifikasi gagal terkirim:', JSON.stringify(gagal))
  if (kedaluwarsa.length) await buangKedaluwarsa(rahasia, kedaluwarsa)

  return res.status(200).json({
    ok: true,
    terkirim: hasil.length - kedaluwarsa.length - gagal.length,
    dibuang: kedaluwarsa.length,
    gagal: gagal.length,
  })
}

async function buangKedaluwarsa(rahasia, endpoint) {
  const url = (process.env.VITE_SUPABASE_URL || '').replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '')
  const kunci = process.env.VITE_SUPABASE_ANON_KEY
  try {
    const jawab = await fetch(`${url}/rest/v1/rpc/hapus_langganan_kedaluwarsa`, {
      method: 'POST',
      headers: { apikey: kunci, Authorization: `Bearer ${kunci}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_rahasia: rahasia, p_endpoint: endpoint }),
    })
    if (!jawab.ok) console.warn('HP kedaluwarsa tidak terbuang:', jawab.status, await jawab.text())
  } catch (e) {
    console.warn('HP kedaluwarsa tidak terbuang:', e.message)
  }
}
