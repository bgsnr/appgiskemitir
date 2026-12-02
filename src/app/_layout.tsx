import { useEffect } from 'react'
import { Stack } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import tokens from '../design-tokens.json'
import { SessionProvider, useSession } from '../lib/session'

// Splash tetap tampil sampai sesi tersimpan selesai dipulihkan, agar halaman masuk tidak berkedip
SplashScreen.preventAutoHideAsync()

/** Header halaman turunan (bukan menu utama): judul + tombol kembali. */
function subPage(title: string) {
  return {
    headerShown: true,
    title,
    headerStyle: { backgroundColor: tokens.brand.surface },
    headerTitleStyle: { fontWeight: '700' as const, fontSize: 16, color: tokens.brand.textPrimary },
    headerTintColor: tokens.brand.primary,
  }
}

function RootNavigator() {
  const { user, isLoading } = useSession()

  useEffect(() => {
    if (!isLoading) SplashScreen.hideAsync()
  }, [isLoading])

  // Belum masuk → hanya halaman masuk/daftar; sudah masuk → menu utama. Saat status berubah,
  // Expo Router otomatis memindahkan ke layar yang tersedia (masuk → Beranda, keluar → Masuk).
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!!user}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="change-password" options={subPage('Ganti Kata Sandi')} />
        <Stack.Screen name="articles" options={subPage('Semua Artikel')} />
        <Stack.Screen name="article/[slug]" options={subPage('Artikel')} />
      </Stack.Protected>
      <Stack.Protected guard={!user}>
        <Stack.Screen name="sign-in" />
      </Stack.Protected>
    </Stack>
  )
}

export default function RootLayout() {
  return (
    <SessionProvider>
      <StatusBar style="dark" />
      <RootNavigator />
    </SessionProvider>
  )
}
