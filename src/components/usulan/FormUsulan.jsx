import { useState } from 'react'
import toast from 'react-hot-toast'
import { Loader2, Send } from 'lucide-react'
import Modal from '../Modal'
import ImageUpload from '../ImageUpload'
import { useAuth } from '../../context/AuthContext'
import { FotoBarang, KodeBarang, StokBarang } from '../barang/TampilanBarang'
import CariBarang from '../barang/CariBarang'
import { pesanError } from '../../lib/supabaseClient'
import { buatUsulan } from '../../services/usulanService'

// Form usulan pengadaan. `barang` diisi bila dibuka dari kartu barang yang
// stoknya habis. Tanpa `barang`, pengguna memilih sendiri: tambah stok barang
// yang sudah ada di katalog, atau barang yang belum ada. `jenisAwal` memilih
// salah satunya saat form dibuka ('katalog' | 'baru').
// Dipasang hanya saat dibuka, jadi isiannya selalu mulai kosong.
export default function FormUsulan({ barang: barangTetap = null, jenisAwal = 'baru', onTutup }) {
  const [jenis, setJenis] = useState(barangTetap ? 'katalog' : jenisAwal)
  const [barangDipilih, setBarangDipilih] = useState(null)
  const barang = barangTetap ?? (jenis === 'katalog' ? barangDipilih : null)
  const baru = jenis === 'baru'
  const [isi, setIsi] = useState({ nama: '', spesifikasi: '', jumlah: '1', satuan: '', keperluan: '' })
  const [galat, setGalat] = useState({})
  const [mengirim, setMengirim] = useState(false)
  const [foto, setFoto] = useState(null)
  const { user } = useAuth()

  // Pesan galat sebuah isian hilang begitu isian itu diubah.
  const ubah = (kunci) => (e) => {
    setIsi({ ...isi, [kunci]: e.target.value })
    if (galat[kunci]) setGalat(({ [kunci]: _, ...sisa }) => sisa)
  }

  async function kirim(e) {
    e.preventDefault()
    const g = {}
    const jumlah = Number(isi.jumlah)
    if (!baru && !barang) g.barang = 'Cari dan pilih barangnya dari katalog.'
    if (baru && isi.nama.trim().length < 3) g.nama = 'Nama barang minimal 3 huruf.'
    if (baru && !isi.satuan.trim()) g.satuan = 'Isi satuan, misalnya buah atau rim.'
    if (!Number.isInteger(jumlah) || jumlah <= 0) g.jumlah = 'Isi 1 atau lebih.'
    if (!isi.keperluan.trim()) g.keperluan = 'Keperluan wajib diisi.'
    setGalat(g)
    if (Object.keys(g).length > 0) return

    setMengirim(true)
    try {
      const nomor = await buatUsulan({
        itemId: barang?.id ?? null,
        namaBarang: baru ? isi.nama.trim() : null,
        spesifikasi: isi.spesifikasi.trim() || null,
        jumlah,
        satuan: baru ? isi.satuan.trim() : null,
        keperluan: isi.keperluan.trim(),
        foto,
        userId: user.id,
      })
      toast.success(`Usulan ${nomor} terkirim. Pantau statusnya di Permintaan Saya.`, { duration: 6000 })
      onTutup()
    } catch (err) {
      toast.error(pesanError(err), { duration: 8000 })
    } finally {
      setMengirim(false)
    }
  }

  return (
    <Modal terbuka onTutup={onTutup} terkunci={mengirim} tutupDiLuar={false}
      judul="Usulkan pengadaan"
      keterangan={barangTetap
        ? 'Stok barang ini habis. Admin akan meneruskan usulan Anda ke Pengadaan Barang/Jasa (PBJ).'
        : 'Admin meneruskan usulan ke Pengadaan Barang/Jasa (PBJ).'}>
      <form onSubmit={kirim} className="space-y-4" noValidate>
        {!barangTetap && (
          <div>
            <p className="label" id="usulanJenisLabel">Apakah barangnya sudah ada di katalog?</p>
            <div className="grid grid-cols-2 overflow-hidden rounded-lg border border-slate-300" role="group" aria-labelledby="usulanJenisLabel">
              {[['katalog', 'Sudah ada'], ['baru', 'Belum ada']].map(([nilai, label]) => (
                <button key={nilai} type="button" aria-pressed={jenis === nilai}
                  onClick={() => {
                    setJenis(nilai)
                    setGalat({})
                  }}
                  className={`min-h-11 px-2 text-sm font-medium transition-colors ${
                    jenis === nilai ? 'latar-merek-datar text-white' : 'text-slate-700 hover:bg-slate-100'
                  }`}>
                  {label}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-sm text-slate-600">
              {baru
                ? 'Tulis nama dan satuan barang yang belum ada di katalog.'
                : 'Pilih barangnya untuk mengusulkan tambahan stok, juga bila stoknya masih ada.'}
            </p>
          </div>
        )}

        {!baru && !barang && (
          <div>
            <p className="label" id="usulanCariLabel">Cari barang di katalog</p>
            <CariBarang labelId="usulanCariLabel" error={galat.barang} onPilih={(b) => {
              setBarangDipilih(b)
              if (galat.barang) setGalat(({ barang: _, ...sisa }) => sisa)
            }} />
          </div>
        )}

        {barang && (
          <div className="flex items-center gap-3 rounded-lg border border-slate-200 p-3">
            <FotoBarang url={barang.foto_url} nama={barang.nama} className="h-12 w-12" />
            <div className="min-w-0 flex-1">
              <p className="font-medium text-slate-900">{barang.nama}</p>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-600">
                <KodeBarang kode={barang.kode_unik} />
                <span>Stok sekarang</span>
                <StokBarang barang={barang} />
              </div>
            </div>
            {!barangTetap && (
              <button type="button" className="btn-sekunder shrink-0 px-3" onClick={() => setBarangDipilih(null)}>
                Ganti
              </button>
            )}
          </div>
        )}

        {baru && (
          <>
            <div>
              <label htmlFor="usulanNama" className="label">Nama barang</label>
              <input id="usulanNama" value={isi.nama} onChange={ubah('nama')} maxLength={200}
                className={`input ${galat.nama ? 'input-error' : ''}`} placeholder="Contoh: Kursi lipat" />
              {galat.nama && <p className="teks-error">{galat.nama}</p>}
            </div>
            <div>
              <label htmlFor="usulanSpek" className="label">Spesifikasi (opsional)</label>
              <textarea id="usulanSpek" rows={2} value={isi.spesifikasi} onChange={ubah('spesifikasi')} maxLength={1000}
                className="input" placeholder="Merek, ukuran, warna, atau contoh tautan" />
            </div>
          </>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="usulanJumlah" className="label">{baru ? 'Jumlah' : 'Jumlah yang diusulkan'}{barang && ` (${barang.satuan})`}</label>
            <input id="usulanJumlah" type="number" min="1" step="1" inputMode="numeric" value={isi.jumlah}
              onChange={ubah('jumlah')} className={`input [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${galat.jumlah ? 'input-error' : ''}`} />
            {galat.jumlah && <p className="teks-error">{galat.jumlah}</p>}
          </div>
          {baru && (
            <div>
              <label htmlFor="usulanSatuan" className="label">Satuan</label>
              <input id="usulanSatuan" value={isi.satuan} onChange={ubah('satuan')} maxLength={30}
                className={`input ${galat.satuan ? 'input-error' : ''}`} placeholder="Buah, rim, unit" />
              {galat.satuan && <p className="teks-error">{galat.satuan}</p>}
            </div>
          )}
        </div>

        <div>
          <label htmlFor="usulanPerlu" className="label">Keperluan</label>
          <textarea id="usulanPerlu" rows={3} value={isi.keperluan} onChange={ubah('keperluan')} maxLength={1000}
            className={`input ${galat.keperluan ? 'input-error' : ''}`} placeholder="Contoh: untuk pelatihan petugas Sensus Ekonomi" />
          {galat.keperluan && <p className="teks-error">{galat.keperluan}</p>}
        </div>

        <ImageUpload id="usulanFoto" label="Foto barang (opsional)" bisaDipotong={false} onChange={setFoto}
          keterangan="Contoh barang yang dimaksud, agar PBJ tidak salah beli. JPG, PNG, atau WebP, otomatis dikecilkan hingga di bawah 2 MB." />

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button type="button" className="btn-sekunder" onClick={onTutup} disabled={mengirim}>Batal</button>
          <button type="submit" className="btn-primer" disabled={mengirim}>
            {mengirim ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
            Kirim usulan
          </button>
        </div>
      </form>
    </Modal>
  )
}
