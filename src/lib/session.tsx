import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { mobileApi, type AuthUser } from './api'

interface SessionValue {
  user: AuthUser | null
  /** true selama sesi tersimpan (refresh token di secure-store) sedang dipulihkan saat app dibuka. */
  isLoading: boolean
  /** Pemulihan sesi gagal karena server tidak terjangkau, bukan karena belum masuk. */
  offline: boolean
  setUser: (user: AuthUser | null) => void
  retry: () => Promise<void>
}

const SessionContext = createContext<SessionValue | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [offline, setOffline] = useState(false)

  const restore = useCallback(
    () =>
      mobileApi
        .getMe()
        .then((restored) => {
          setUser(restored)
          setOffline(false)
        })
        .catch(() => setOffline(true)),
    []
  )

  useEffect(() => {
    mobileApi
      .getMe()
      .then(setUser)
      .catch(() => setOffline(true))
      .finally(() => setIsLoading(false))
  }, [])

  return (
    <SessionContext.Provider value={{ user, isLoading, offline, setUser, retry: restore }}>
      {children}
    </SessionContext.Provider>
  )
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext)
  if (!value) throw new Error('useSession harus dipakai di dalam <SessionProvider>')
  return value
}
