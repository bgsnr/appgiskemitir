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

/** Jenis basemap dari /map-config; style Mapbox-nya dipetakan di MAPBOX_STYLES (layar peta). */
export type BasemapId = 'satellite-streets' | 'outdoors' | 'streets'

export interface MapConfig {
  camera: { center: [number, number]; zoom: number; pitch: number; bearing: number }
  /** Hanya nyala/mati & skala; sumber DEM app tetap MAPBOX_TERRAIN_DEM (layar peta). */
  terrain: {
    enabled: boolean
    mode: 'external_dem' | 'off'
    exaggeration: number
  }
  basemaps: {
    id: BasemapId
    name: string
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
  geometryType: 'Point' | 'LineString' | 'Polygon' | 'MultiPolygon' | 'Geometry'
  tileUrlTemplate: string
  minZoom: number
  maxZoom: number
  bbox?: [number, number, number, number]
  defaultOpacity: number
  styleConfig: Record<string, unknown>
  /** Komponen rumus risiko; selain 'risiko' ditaruh di bagian "Detail analisis". */
  analysisRole?: 'ancaman' | 'keterpaparan' | 'kerentanan' | 'kapasitas' | 'risiko' | null
}

export type DroughtSeverity = 'normal' | 'waspada' | 'siaga' | 'awas'
export type JenisKondisi =
  | 'air_sumur_berkurang'
  | 'air_sumur_habis'
  | 'sumber_air_kering'
  | 'gagal_panen'
  | 'butuh_air_bersih'
  | 'lainnya'

export interface WaterSourceItem {
  id: string
  kode: string
  nama: string
  jenis: string
  akses: 'umum' | 'pribadi'
  dusunNama: string | null
  kondisiTerkini: 'baik' | 'berkurang' | 'kering' | 'rusak' | null
  kondisiKemarau: 'baik' | 'berkurang' | 'kering' | 'rusak' | null
  debit: number | null
  kkPengguna: number | null
  catatan: string
  lng: number
  lat: number
}

export interface MyReportItem {
  id: string
  jenisKondisi: JenisKondisi
  severity: DroughtSeverity
  keterangan: string
  status: 'terkirim' | 'diverifikasi' | 'ditindaklanjuti' | 'selesai' | 'ditolak'
  catatanStatus: string | null
  observedAt: string
}

export interface DroughtSummary {
  totalReports: number
  bySeverity: { normal: number; waspada: number; siaga: number; awas: number }
  latestObservedAt: string | null
  totalPublicLayers: number
}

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

export interface ArticleDetail extends ArticleSummary {
  isi: string
  updatedAt: string
}

export const storageUrl = (key: string) => `${API_BASE}/api/v1/storage/${key}`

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

const NO_REFRESH_PATHS = [
  '/api/v1/auth/google',
  '/api/v1/auth/warga/login',
  '/api/v1/auth/register',
  '/api/v1/auth/refresh',
  '/api/v1/auth/logout',
]

export async function hasRefreshToken(): Promise<boolean> {
  return (await SecureStore.getItemAsync(REFRESH_TOKEN_KEY)) !== null
}

async function saveSession(session: MobileSession): Promise<AuthUser> {
  inMemoryAccessToken = session.accessToken
  await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, session.refreshToken)
  return session.user
}

export function generateUuidV4(): string {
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
  getWaterSources: () => apiRequest<{ items: WaterSourceItem[] }>('/api/v1/water-sources'),
  getMyReports: () => apiRequest<{ items: MyReportItem[] }>('/api/v1/reports/mine?limit=20'),
  /**
   * null = belum masuk atau sesi ditolak server. Melempar error bila server tidak terjangkau
   * (tanpa sinyal / server mati), supaya app bisa tetap dibuka dalam mode offline.
   */
  getMe: async (): Promise<AuthUser | null> => {
    if (!inMemoryAccessToken && !(await tryRefreshTokens())) {
      // Token yang ditolak (401) sudah dihapus tryRefreshTokens; bila masih ada, server bermasalah
      if (await hasRefreshToken()) throw new Error('Server desa tidak dapat dihubungi.')
      return null
    }
    try {
      const res = await apiRequest<{ user: AuthUser }>('/api/v1/auth/me')
      return res.user
    } catch (err) {
      if (err instanceof ApiError && err.status < 500) return null
      throw err
    }
  },
  loginWithGoogle: async (idToken: string): Promise<AuthUser> =>
    saveSession(
      await apiRequest<MobileSession>(
        '/api/v1/auth/google',
        { method: 'POST', body: JSON.stringify({ idToken }) },
        false
      )
    ),
  loginWithPassword: async (email: string, password: string): Promise<AuthUser> =>
    saveSession(
      await apiRequest<MobileSession>(
        '/api/v1/auth/warga/login',
        { method: 'POST', body: JSON.stringify({ email, password }) },
        false
      )
    ),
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
    } catch {
      // Tanpa sinyal: keluar tetap berjalan di HP; token di server habis sendiri sesuai masa berlakunya
    } finally {
      inMemoryAccessToken = null
      await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY)
    }
  },
  syncReport: (item: {
    clientId: string
    jenisKondisi: JenisKondisi
    severity: DroughtSeverity
    keterangan: string
    kkTerdampak?: number
    lng: number
    lat: number
    observedAt: string
    akurasiGpsM?: number
    photoKeys?: string[]
  }) =>
    apiRequest<{
      syncedCount: number
      rejected?: { clientId?: string; code: string; message: string }[]
    }>('/api/v1/reports/sync', {
      method: 'POST',
      body: JSON.stringify({ items: [item] }),
    }),
  createParticipatoryPoint: (payload: {
    clientId: string
    categoryKode: string
    keterangan: string
    dampak: 'rendah' | 'sedang' | 'tinggi'
    lng: number
    lat: number
  }) =>
    apiRequest<{ item: { id: string } }>('/api/v1/participatory', {
      method: 'POST',
      body: JSON.stringify({
        clientId: payload.clientId,
        categoryKode: payload.categoryKode,
        keterangan: payload.keterangan,
        dampak: payload.dampak,
        statusValidasi: 'menunggu_validasi',
        geometry: { type: 'Point', coordinates: [payload.lng, payload.lat] },
      }),
    }),
  uploadPhoto: async (uri: string): Promise<string> => {
    const blob = await (await fetch(uri)).blob()
    const contentType = ['image/png', 'image/webp'].includes(blob.type) ? blob.type : 'image/jpeg'
    const target = await apiRequest<{ key: string; uploadUrl: string }>(
      '/api/v1/reports/photo-presign',
      { method: 'POST', body: JSON.stringify({ contentType, sizeBytes: blob.size }) }
    )

    const res = await fetch(`${API_BASE}${target.uploadUrl}`, {
      method: 'PUT',
      headers: {
        'Content-Type': contentType,
        ...(inMemoryAccessToken ? { Authorization: `Bearer ${inMemoryAccessToken}` } : {}),
      },
      body: blob,
    })
    if (!res.ok) {
      throw new ApiError(`Gagal mengunggah foto (HTTP ${res.status})`, undefined, res.status)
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
