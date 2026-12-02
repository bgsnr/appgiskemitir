import * as SecureStore from 'expo-secure-store'

export const API_BASE = (
  process.env.EXPO_PUBLIC_API_BASE_URL || 'http://10.0.2.2:3000'
).replace(/\/$/, '')

export const MAPBOX_TOKEN = (process.env.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN || '').trim()

const REFRESH_TOKEN_KEY = 'kemitir_refresh_token'
let inMemoryAccessToken: string | null = null

export interface ApiEnvelope<T> {
  success: boolean
  data?: T
  error?: { code: string; message: string }
}

export interface MapConfig {
  camera: { center: [number, number]; zoom: number; pitch: number; bearing: number }
  terrain: {
    enabled: boolean
    mode: 'external_dem' | 'pmtiles_dtm' | 'off'
    type: 'raster-dem'
    url: string | null
    tileUrlTemplate?: string | null
    encoding: 'terrarium' | 'mapbox'
    tileSize: number
    exaggeration: number
  }
  orthophoto: {
    enabled: boolean
    pmtilesUrl: string | null
    tileUrlTemplate?: string | null
    opacity: number
  }
  basemaps: {
    id: string
    name: string
    styleUrl?: string
    isDefault: boolean
  }[]
  overlayPresets: {
    id: string
    slug: string
    name: string
    layersConfig: { layerSlug: string; opacity: number; order: number }[]
  }[]
}

export interface SpatialLayer {
  id: string
  slug: string
  name: string
  groupCode?: string | null
  layerType: 'vector_mvt' | 'raster_pmtiles'
  geometryType: 'Point' | 'LineString' | 'Polygon' | 'MultiPolygon' | 'Geometry' | 'Raster'
  tileUrlTemplate: string | null
  rasterTileUrlTemplate?: string | null
  minZoom: number
  maxZoom: number
  bbox?: [number, number, number, number]
  defaultOpacity: number
  styleConfig: Record<string, unknown>
}

export interface Observation {
  id: string
  category: string
  severity: 'normal' | 'waspada' | 'siaga' | 'awas'
  title: string
  notes: string
  observedAt: string
  lng: number
  lat: number
}

export interface DroughtSummary {
  totalObservations: number
  bySeverity: { normal: number; waspada: number; siaga: number; awas: number }
  latestObservedAt: string | null
  totalPublicLayers: number
}

/** Kartu artikel/pengumuman (GET /api/v1/articles). */
export interface ArticleSummary {
  id: string
  slug: string
  judul: string
  ringkasan: string
  kategori: string
  coverKey: string | null
  pinned: boolean
  publishedAt: string | null
}

/** Artikel lengkap (GET /api/v1/articles/:slug); `isi` berformat Markdown sederhana. */
export interface ArticleDetail extends ArticleSummary {
  isi: string
  updatedAt: string
}

/** URL file di storage backend (foto sampul artikel, foto laporan). */
export const storageUrl = (key: string) => `${API_BASE}/api/v1/storage/${key}`

/** UserProfile dari openapi.json bekemitir. */
export interface AuthUser {
  id: string
  username: string | null
  email: string | null
  phone: string | null
  name: string
  role: 'warga' | 'admin'
  isActive: boolean
  adminUnitId: string | null
}

/** Error dari envelope backend, membawa `code` (mis. NOT_REGISTERED) agar layar bisa bereaksi. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly code: string | undefined,
    readonly status: number
  ) {
    super(message)
  }
}

interface MobileSession {
  user: AuthUser
  accessToken: string
  refreshToken: string
}

export interface AdminUnit {
  id: string
  kode: string
  nama: string
  level: string
  parentId: string | null
}

// Endpoint yang tidak boleh memicu refresh otomatis (sudah urusan sesi itu sendiri)
const NO_REFRESH_PATHS = [
  '/api/v1/auth/google',
  '/api/v1/auth/warga/login',
  '/api/v1/auth/register',
  '/api/v1/auth/refresh',
  '/api/v1/auth/logout',
]

/** Simpan sesi baru: access token di memori, refresh token di Android Keystore (secure-store). */
async function saveSession(session: MobileSession): Promise<AuthUser> {
  inMemoryAccessToken = session.accessToken
  await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, session.refreshToken)
  return session.user
}

export function generateUuidV4(): string {
  // UUID v4 ringan tanpa dependensi tambahan untuk clientId idempoten offline-first
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    const v = c === 'x' ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

async function tryRefreshTokens(): Promise<boolean> {
  const storedRefresh = await SecureStore.getItemAsync(REFRESH_TOKEN_KEY)
  if (!storedRefresh) return false

  const res = await fetch(`${API_BASE}/api/v1/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Client-Type': 'mobile' },
    body: JSON.stringify({ refreshToken: storedRefresh }),
  })
  if (!res.ok) {
    // Hanya 401 berarti sesi benar-benar tidak sah; 429/5xx/server mati jangan sampai me-logout petugas
    if (res.status === 401) {
      inMemoryAccessToken = null
      await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY)
    }
    return false
  }
  const json = (await res.json()) as ApiEnvelope<{
    accessToken?: string
    refreshToken?: string
  }>
  if (!json.success || !json.data?.accessToken || !json.data?.refreshToken) {
    return false
  }
  inMemoryAccessToken = json.data.accessToken
  await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, json.data.refreshToken)
  return true
}

async function apiRequest<T>(path: string, init: RequestInit = {}, allowRefresh = true): Promise<T> {
  const headers: Record<string, string> = {
    'X-Client-Type': 'mobile',
    ...(init.body ? { 'Content-Type': 'application/json' } : {}),
  }
  if (inMemoryAccessToken) {
    headers.Authorization = `Bearer ${inMemoryAccessToken}`
  }

  const res = await fetch(`${API_BASE}${path}`, { ...init, headers })

  if (res.status === 401 && allowRefresh && !NO_REFRESH_PATHS.includes(path)) {
    const ok = await tryRefreshTokens()
    if (ok) return apiRequest<T>(path, init, false)
  }

  const json = (await res.json()) as ApiEnvelope<T>
  if (!res.ok || !json.success || json.data === undefined) {
    throw new ApiError(json.error?.message || `HTTP ${res.status}`, json.error?.code, res.status)
  }
  return json.data
}

export const mobileApi = {
  getMapConfig: () => apiRequest<MapConfig>('/api/v1/map-config'),
  getLayers: () => apiRequest<{ items: SpatialLayer[] }>('/api/v1/layers'),
  getSummary: () => apiRequest<DroughtSummary>('/api/v1/summaries/drought'),
  getObservations: () => apiRequest<{ items: Observation[] }>('/api/v1/observations?limit=50'),
  getMe: async (): Promise<AuthUser | null> => {
    if (!inMemoryAccessToken) {
      const refreshed = await tryRefreshTokens()
      if (!refreshed) return null
    }
    try {
      const res = await apiRequest<{ user: AuthUser }>('/api/v1/auth/me')
      return res.user
    } catch {
      return null
    }
  },
  /** Warga masuk dengan ID token Google; akun dibuat otomatis saat login pertama. */
  /** Warga terdaftar masuk dengan Google. Belum terdaftar → ApiError code NOT_REGISTERED. */
  loginWithGoogle: async (idToken: string): Promise<AuthUser> =>
    saveSession(
      await apiRequest<MobileSession>(
        '/api/v1/auth/google',
        { method: 'POST', body: JSON.stringify({ idToken }) },
        false
      )
    ),
  /** Warga masuk dengan email Google + kata sandi. */
  loginWithPassword: async (email: string, password: string): Promise<AuthUser> =>
    saveSession(
      await apiRequest<MobileSession>(
        '/api/v1/auth/warga/login',
        { method: 'POST', body: JSON.stringify({ email, password }) },
        false
      )
    ),
  /** Registrasi warga: ID token Google + data diri (semua wajib) & persetujuan privasi. */
  register: async (input: {
    idToken: string
    name: string
    phone: string
    password: string
    adminUnitId: string
  }): Promise<AuthUser> =>
    saveSession(
      await apiRequest<MobileSession>(
        '/api/v1/auth/register',
        { method: 'POST', body: JSON.stringify({ ...input, consent: true }) },
        false
      )
    ),
  /** Ganti kata sandi dengan sandi lama ATAU verifikasi ulang Google; perangkat ini dapat sesi baru. */
  changePassword: async (
    input: { newPassword: string } & ({ currentPassword: string } | { googleIdToken: string })
  ): Promise<AuthUser> =>
    saveSession(
      await apiRequest<MobileSession>('/api/v1/auth/me/password', {
        method: 'POST',
        body: JSON.stringify(input),
      })
    ),
  updateMe: (patch: { name?: string; phone?: string; adminUnitId?: string }) =>
    apiRequest<{ user: AuthUser }>('/api/v1/auth/me', { method: 'PATCH', body: JSON.stringify(patch) }),
  getDusun: () => apiRequest<{ items: AdminUnit[] }>('/api/v1/admin-units?level=dusun'),
  getArticles: (limit = 20) => apiRequest<{ items: ArticleSummary[] }>(`/api/v1/articles?limit=${limit}`),
  getArticle: (slug: string) =>
    apiRequest<{ article: ArticleDetail }>(`/api/v1/articles/${encodeURIComponent(slug)}`),
  logout: async (): Promise<void> => {
    const storedRefresh = await SecureStore.getItemAsync(REFRESH_TOKEN_KEY)
    try {
      await fetch(`${API_BASE}/api/v1/auth/logout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(storedRefresh ? { refreshToken: storedRefresh } : {}),
      })
    } finally {
      inMemoryAccessToken = null
      await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY)
    }
  },
  syncObservation: (item: {
    clientId: string
    category: string
    severity: 'normal' | 'waspada' | 'siaga' | 'awas'
    title: string
    notes: string
    lng: number
    lat: number
    observedAt: string
    properties?: Record<string, unknown>
    photoKey?: string
  }) =>
    apiRequest<{ syncedCount: number }>('/api/v1/observations/sync', {
      method: 'POST',
      body: JSON.stringify({ items: [item] }),
    }),
  /** Unggah foto (URI lokal dari kamera) lalu kembalikan storage key untuk `photoKey`. */
  uploadPhoto: async (uri: string): Promise<string> => {
    const blob = await (await fetch(uri)).blob()
    const contentType = ['image/png', 'image/webp'].includes(blob.type) ? blob.type : 'image/jpeg'
    const target = await apiRequest<{ key: string; uploadUrl: string }>(
      '/api/v1/reports/photo-presign',
      { method: 'POST', body: JSON.stringify({ contentType, sizeBytes: blob.size }) }
    )

    // Foto selalu diunggah ke backend (yang menyimpannya ke RustFS), bukan langsung ke storage
    const res = await fetch(`${API_BASE}${target.uploadUrl}`, {
      method: 'PUT',
      headers: {
        'Content-Type': contentType,
        ...(inMemoryAccessToken ? { Authorization: `Bearer ${inMemoryAccessToken}` } : {}),
      },
      body: blob,
    })
    if (!res.ok) {
      throw new Error(`Gagal mengunggah foto (HTTP ${res.status})`)
    }
    return target.key
  },
}

export function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  return Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)))
}
