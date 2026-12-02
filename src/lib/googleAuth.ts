const GOOGLE_WEB_CLIENT_ID = (process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '').trim()

// Di-import saat dipakai: build lama tanpa modul native Google tidak membuat app crash
const loadGoogleSignin = () => import('@react-native-google-signin/google-signin')

export interface GoogleAccount {
  idToken: string
  email: string
  name: string
}

/**
 * Menampilkan pemilih akun Google dan mengembalikan ID token-nya (audience = Web Client ID yang
 * diverifikasi backend). null bila pengguna membatalkan.
 */
export async function pickGoogleAccount(): Promise<GoogleAccount | null> {
  if (!GOOGLE_WEB_CLIENT_ID) throw new Error('EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID belum diisi di .env aplikasi.')

  let google: Awaited<ReturnType<typeof loadGoogleSignin>>
  try {
    google = await loadGoogleSignin()
  } catch {
    throw new Error('Login Google butuh versi aplikasi terbaru. Pasang ulang build development terbaru.')
  }
  const { GoogleSignin, isErrorWithCode, isSuccessResponse, statusCodes } = google
  GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID })

  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true })
    // Keluar dulu agar pemilih akun selalu muncul (warga bisa memilih akun lain)
    await GoogleSignin.signOut().catch(() => null)
    const res = await GoogleSignin.signIn()
    if (!isSuccessResponse(res)) return null
    if (!res.data.idToken) throw new Error('Google tidak mengirim ID token. Periksa Web Client ID.')
    return { idToken: res.data.idToken, email: res.data.user.email, name: res.data.user.name ?? '' }
  } catch (err) {
    if (isErrorWithCode(err)) {
      if (err.code === statusCodes.IN_PROGRESS) return null
      if (err.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        throw new Error('Google Play Services tidak tersedia atau perlu diperbarui.')
      }
      throw new Error(`Login Google gagal (${err.code}). Periksa SHA-1 & client ID di Google Cloud.`)
    }
    throw err
  }
}
