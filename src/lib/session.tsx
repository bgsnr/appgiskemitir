import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { AppState } from 'react-native'
import * as SecureStore from 'expo-secure-store'
import { hasRefreshToken, mobileApi, type AuthUser } from './api'
import { dropOtherUsers, flushQueue, type FlushResult } from './reportQueue'

// Profil terakhir, untuk membuka app tanpa sinyal. Bukan kredensial: tanpa refresh token tidak dipakai.
const CACHED_USER_KEY = 'kemitir_cached_user'
const RETRY_INTERVAL_MS = 60_000

interface SessionValue {
  user: AuthUser | null
  /** true selama sesi tersimpan (refresh token di secure-store) sedang dipulihkan saat app dibuka. */
  isLoading: boolean
  /** Server tidak terjangkau saat terakhir dicoba (tanpa sinyal / server mati). */
  offline: boolean
  setUser: (user: AuthUser | null) => void
  retry: () => Promise<void>
  /** Kirim antrean laporan sekarang; sesi yang sudah berakhir membawa warga ke halaman Masuk. */
  syncQueue: () => Promise<FlushResult>
}

const SessionContext = createContext<SessionValue | null>(null)

async function loadCachedUser(): Promise<AuthUser | null> {
  try {
    if (!(await hasRefreshToken())) return null
    const raw = await SecureStore.getItemAsync(CACHED_USER_KEY)
    const parsed = raw ? (JSON.parse(raw) as AuthUser) : null
    return parsed && typeof parsed.id === 'string' && typeof parsed.name === 'string' ? parsed : null
  } catch {
    return null
  }
}

/** Server tak terjangkau tetapi sesi masih tersimpan: app dibuka dengan profil terakhir. */
async function resolveSession(): Promise<{ user: AuthUser | null; offline: boolean }> {
  try {
    return { user: await mobileApi.getMe(), offline: false }
  } catch {
    return { user: await loadCachedUser(), offline: true }
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [offline, setOffline] = useState(false)

  const restore = useCallback(async () => {
    const next = await resolveSession()
    setUser(next.user)
    setOffline(next.offline)
  }, [])

  useEffect(() => {
    resolveSession()
      .then((next) => {
        setUser(next.user)
        setOffline(next.offline)
      })
      .finally(() => setIsLoading(false))
  }, [])

  // Profil tersimpan mengikuti sesi: diperbarui saat masuk/ubah profil, dihapus saat keluar
  useEffect(() => {
    if (isLoading) return
    const save = user
      ? SecureStore.setItemAsync(CACHED_USER_KEY, JSON.stringify(user))
      : SecureStore.deleteItemAsync(CACHED_USER_KEY)
    save.catch(() => undefined)
  }, [user, isLoading])

  const userId = user?.id ?? null

  const syncQueue = useCallback(async (): Promise<FlushResult> => {
    if (!userId) return 'idle'
    const result = await flushQueue(userId)
    if (result === 'session_expired') setUser(null)
    else if (result !== 'idle') setOffline(result === 'offline')
    return result
  }, [userId])

  const offlineRef = useRef(offline)
  useEffect(() => {
    offlineRef.current = offline
  }, [offline])

  // Saat masuk, saat app kembali dibuka, dan tiap menit selama app terbuka: sesi mode offline
  // dicek ulang ke server (sesi yang dicabut membawa ke halaman Masuk), lalu antrean dikirim.
  useEffect(() => {
    if (!userId) return
    const tick = async () => {
      if (offlineRef.current) await restore()
      await syncQueue()
    }
    dropOtherUsers(userId)
      .catch(() => undefined)
      .then(() => syncQueue())
      .catch(() => undefined)
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') tick().catch(() => undefined)
    })
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') tick().catch(() => undefined)
    }, RETRY_INTERVAL_MS)
    return () => {
      sub.remove()
      clearInterval(timer)
    }
  }, [userId, syncQueue, restore])

  return (
    <SessionContext.Provider value={{ user, isLoading, offline, setUser, retry: restore, syncQueue }}>
      {children}
    </SessionContext.Provider>
  )
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext)
  if (!value) throw new Error('useSession harus dipakai di dalam <SessionProvider>')
  return value
}
