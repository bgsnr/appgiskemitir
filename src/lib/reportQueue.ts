import { Directory, File, Paths } from 'expo-file-system'
import {
  ApiError,
  hasRefreshToken,
  mobileApi,
  type DroughtSeverity,
  type JenisKondisi,
} from './api'

/**
 * Antrean laporan offline. Setiap kiriman disimpan dulu di HP (folder dokumen app, privat di
 * sandbox Android), lalu dikirim saat ada sinyal. clientId (UUID) membuat kirim ulang aman:
 * server tidak membuat data dobel. Antrean tidak pernah berisi token login.
 */

export interface ReportPayload {
  jenisKondisi: JenisKondisi
  severity: DroughtSeverity
  keterangan: string
  kkTerdampak?: number
  lng: number
  lat: number
  observedAt: string
  /** Akurasi GPS (meter) saat lokasi diambil, agar admin tahu seberapa tepat titiknya. */
  akurasiGpsM?: number
}

export interface ParticipatoryPayload {
  categoryKode: string
  keterangan: string
  dampak: 'rendah' | 'sedang' | 'tinggi'
  lng: number
  lat: number
}

export type QueuedSubmission = {
  clientId: string
  /** Pemilik kiriman: hanya dikirim saat akun yang sama sedang masuk. */
  userId: string
  createdAt: string
  /** Nama file foto di folder antrean (bukan path bebas). */
  photoFile?: string
  /** Kunci foto setelah berhasil diunggah, agar kirim ulang tidak mengunggah foto dua kali. */
  photoKey?: string
  /** Ditolak server (data tidak valid): tidak dikirim ulang, warga bisa menghapusnya. */
  error?: string
} & (
  | { kind: 'report'; payload: ReportPayload }
  | { kind: 'participatory'; payload: ParticipatoryPayload }
)

export type FlushResult = 'idle' | 'done' | 'offline' | 'session_expired'

// shortcut: batas 50 kiriman agar penyimpanan HP tidak penuh; naikkan bila warga sering lama tanpa sinyal
export const MAX_QUEUE_ITEMS = 50

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const PHOTO_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp']
/** Sama dengan batas server (bekemitir savePhoto.ts); dicek di HP agar ketahuan walau offline. */
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024
const PHOTO_FILE_RE = /^[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$/

const queueDir = new Directory(Paths.document, 'antrean-laporan')
const queueFile = new File(queueDir, 'antrean.json')

let items: QueuedSubmission[] = []
let loaded: Promise<void> | null = null
let flushing: Promise<FlushResult> | null = null
const listeners = new Set<() => void>()

/** Isi file antrean berasal dari penyimpanan HP: hanya entri yang bentuknya benar yang dipakai. */
function isValidEntry(v: unknown): v is QueuedSubmission {
  if (typeof v !== 'object' || v === null) return false
  const e = v as Record<string, unknown>
  return (
    typeof e.clientId === 'string' &&
    UUID_RE.test(e.clientId) &&
    typeof e.userId === 'string' &&
    typeof e.createdAt === 'string' &&
    (e.kind === 'report' || e.kind === 'participatory') &&
    typeof e.payload === 'object' &&
    e.payload !== null &&
    (e.photoFile === undefined || (typeof e.photoFile === 'string' && PHOTO_FILE_RE.test(e.photoFile))) &&
    (e.photoKey === undefined || typeof e.photoKey === 'string') &&
    (e.error === undefined || typeof e.error === 'string')
  )
}

function ensureLoaded(): Promise<void> {
  loaded ??= (async () => {
    try {
      if (!queueFile.exists) return
      const parsed: unknown = JSON.parse(await queueFile.text())
      items = Array.isArray(parsed) ? parsed.filter(isValidEntry) : []
    } catch {
      items = []
    }
    notify()
  })()
  return loaded
}

async function persist(next: QueuedSubmission[]): Promise<void> {
  queueDir.create({ idempotent: true, intermediates: true })
  await queueFile.write(JSON.stringify(next))
  items = next
  notify()
}

function notify() {
  for (const l of listeners) l()
}

function photoOf(entry: QueuedSubmission): File | null {
  return entry.photoFile ? new File(queueDir, entry.photoFile) : null
}

function deletePhoto(entry: QueuedSubmission) {
  try {
    const f = photoOf(entry)
    if (f?.exists) f.delete()
  } catch {
    // Foto yang gagal dihapus tidak menghalangi antrean; ikut terhapus saat clearQueue
  }
}

/** Pesan masalah foto (format/ukuran) yang pasti ditolak server, atau null bila foto layak dikirim. */
export function checkPhoto(uri: string): string | null {
  const file = new File(uri)
  if (!file.exists) return 'Foto tidak ditemukan. Ambil atau pilih foto lagi.'
  if (!PHOTO_EXTENSIONS.includes(file.extension.toLowerCase())) {
    return 'Format foto harus JPG, PNG, atau WebP.'
  }
  if (file.size > MAX_PHOTO_BYTES) {
    return `Foto terlalu besar (${(file.size / 1024 / 1024).toFixed(1)} MB, maks. 10 MB). Pilih foto lain.`
  }
  return null
}

export function subscribeQueue(listener: () => void): () => void {
  listeners.add(listener)
  void ensureLoaded()
  return () => listeners.delete(listener)
}

export function getQueueSnapshot(): QueuedSubmission[] {
  return items
}

/**
 * Menyimpan kiriman ke antrean. Foto disalin ke folder antrean karena file kamera ada di
 * folder cache yang bisa dibersihkan sistem sebelum sinyal kembali.
 */
export async function enqueueSubmission(
  entry: Omit<QueuedSubmission, 'photoFile' | 'photoKey' | 'error' | 'createdAt'>,
  photoUri: string | null
): Promise<void> {
  await ensureLoaded()
  if (!UUID_RE.test(entry.clientId)) throw new Error('clientId tidak valid.')
  if (items.some((it) => it.clientId === entry.clientId)) return
  if (items.length >= MAX_QUEUE_ITEMS) {
    throw new Error(
      `Sudah ada ${MAX_QUEUE_ITEMS} laporan belum terkirim. Tunggu sampai terkirim atau hapus sebagian dulu.`
    )
  }

  let photoFile: string | undefined
  if (photoUri) {
    const problem = checkPhoto(photoUri)
    if (problem) throw new Error(problem)
    const source = new File(photoUri)
    photoFile = `${entry.clientId}${source.extension.toLowerCase()}`
    queueDir.create({ idempotent: true, intermediates: true })
    await source.copy(new File(queueDir, photoFile), { overwrite: true })
  }

  const queued = { ...entry, photoFile, createdAt: new Date().toISOString() } as QueuedSubmission
  await persist([...items, queued])
}

export async function countQueued(userId: string): Promise<number> {
  await ensureLoaded()
  return items.filter((it) => it.userId === userId).length
}

export async function removeFromQueue(clientId: string): Promise<void> {
  await ensureLoaded()
  const entry = items.find((it) => it.clientId === clientId)
  if (!entry) return
  deletePhoto(entry)
  await persist(items.filter((it) => it.clientId !== clientId))
}

/** Saat warga keluar: seluruh antrean & foto dihapus dari HP (HP bisa dipakai bergantian). */
export async function clearQueue(): Promise<void> {
  await flushing?.catch(() => undefined)
  try {
    if (queueDir.exists) queueDir.delete()
  } catch {
    // Tetap kosongkan daftar di memori walau folder gagal dihapus
  }
  items = []
  loaded = Promise.resolve()
  notify()
}

/** Saat akun lain masuk di HP yang sama: antrean milik akun sebelumnya tidak boleh terkirim. */
export async function dropOtherUsers(userId: string): Promise<void> {
  await ensureLoaded()
  const others = items.filter((it) => it.userId !== userId)
  if (others.length === 0) return
  others.forEach(deletePhoto)
  await persist(items.filter((it) => it.userId === userId))
}

/** 4xx selain 401/408/429 = data ditolak server; mengirim ulang tidak akan berhasil. */
function isRejected(err: unknown): err is ApiError {
  return (
    err instanceof ApiError &&
    err.status >= 400 &&
    err.status < 500 &&
    ![401, 408, 429].includes(err.status)
  )
}

async function sendOne(entry: QueuedSubmission): Promise<void> {
  if (entry.kind === 'participatory') {
    await mobileApi.createParticipatoryPoint({ clientId: entry.clientId, ...entry.payload })
    return
  }

  let photoKey = entry.photoKey
  const photo = photoOf(entry)
  if (!photoKey && photo?.exists) {
    photoKey = await mobileApi.uploadPhoto(photo.uri)
    await persist(items.map((it) => (it.clientId === entry.clientId ? { ...it, photoKey } : it)))
  }

  const res = await mobileApi.syncReport({
    clientId: entry.clientId,
    ...entry.payload,
    photoKeys: photoKey ? [photoKey] : undefined,
  })
  // CLIENT_ID_CONFLICT = laporan ini sudah diterima dan diproses admin sebelumnya
  const rejected = res.rejected?.find(
    (r) => r.clientId === entry.clientId && r.code !== 'CLIENT_ID_CONFLICT'
  )
  if (rejected) throw new ApiError(rejected.message, rejected.code, 422)
}

/**
 * Mengirim antrean milik `userId` satu per satu. Berhenti di kegagalan jaringan pertama
 * (sinyal belum ada). Hanya satu proses kirim yang berjalan pada satu waktu.
 */
export function flushQueue(userId: string): Promise<FlushResult> {
  flushing ??= (async (): Promise<FlushResult> => {
    await ensureLoaded()
    const pending = items.filter((it) => it.userId === userId && !it.error)
    if (pending.length === 0) return 'idle'

    for (const entry of pending) {
      try {
        await sendOne(entry)
        deletePhoto(entry)
        await persist(items.filter((it) => it.clientId !== entry.clientId))
      } catch (err) {
        if (isRejected(err)) {
          await persist(
            items.map((it) => (it.clientId === entry.clientId ? { ...it, error: err.message } : it))
          )
          continue
        }
        // 401 setelah refresh gagal & token sudah dihapus = sesi berakhir; antrean disimpan
        // sampai akun yang sama masuk lagi
        if (err instanceof ApiError && err.status === 401 && !(await hasRefreshToken())) {
          return 'session_expired'
        }
        return 'offline'
      }
    }
    return 'done'
  })().finally(() => {
    flushing = null
  })
  return flushing
}
