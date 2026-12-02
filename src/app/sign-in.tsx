import { useEffect, useState } from 'react'
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import tokens from '../design-tokens.json'
import { LoginForm, RegisterForm } from '../components/AccountForms'
import { API_BASE, mobileApi, type AdminUnit } from '../lib/api'
import type { GoogleAccount } from '../lib/googleAuth'
import { useSession } from '../lib/session'

/** Layar pertama saat belum masuk: Masuk (Google / email + sandi) atau Daftar dengan Google. */
export default function SignInScreen() {
  const { setUser, offline, retry } = useSession()
  const [registering, setRegistering] = useState<{ account: GoogleAccount; note?: string } | null>(null)
  const [dusunList, setDusunList] = useState<AdminUnit[]>([])
  const [retrying, setRetrying] = useState(false)

  const loadDusun = () =>
    mobileApi
      .getDusun()
      .then((res) => setDusunList(res.items))
      .catch(() => undefined)

  useEffect(() => {
    loadDusun()
  }, [])

  const startRegister = (account: GoogleAccount, note?: string) => {
    if (dusunList.length === 0) loadDusun()
    setRegistering({ account, note })
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Image
            source={require('../../assets/images/logo-kknt.png')}
            style={styles.logo}
            accessibilityLabel="Logo KKNT Desa Kemitir"
          />
          <Text style={styles.kicker}>DESA KEMITIR</Text>
          <Text style={styles.title}>{tokens.brand.appName}</Text>
          <Text style={styles.subtitle}>
            Masuk atau daftar untuk melapor kondisi kekeringan dan melihat peta risiko desa.
          </Text>
        </View>

        {offline && (
          <View style={styles.offlineBox}>
            <Text style={styles.offlineTitle}>Server desa tidak dapat dihubungi</Text>
            <Text style={styles.offlineText}>Periksa koneksi internet, lalu coba lagi.</Text>
            <Pressable
              style={styles.retryButton}
              disabled={retrying}
              accessibilityRole="button"
              onPress={async () => {
                setRetrying(true)
                await retry()
                await loadDusun()
                setRetrying(false)
              }}
            >
              <Text style={styles.retryText}>{retrying ? 'Menghubungkan...' : 'Coba Lagi'}</Text>
            </Pressable>
          </View>
        )}

        {registering ? (
          <RegisterForm
            account={registering.account}
            note={registering.note}
            dusunList={dusunList}
            onRegistered={setUser}
            onCancel={() => setRegistering(null)}
          />
        ) : (
          <LoginForm onLoggedIn={setUser} onRegister={startRegister} />
        )}

        <Text style={styles.serverInfo}>Server API: {API_BASE}</Text>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: tokens.brand.background },
  content: { padding: 16, gap: 14 },
  header: { paddingVertical: 12, gap: 4, alignItems: 'center' },
  logo: { width: 120, height: 120, marginBottom: 8 },
  kicker: { fontSize: 11, fontWeight: '700', color: tokens.brand.primary, letterSpacing: 0.8 },
  title: { fontSize: 22, fontWeight: '700', color: tokens.brand.textPrimary, textAlign: 'center' },
  subtitle: { fontSize: 13, color: tokens.brand.textSecondary, lineHeight: 18, textAlign: 'center' },
  offlineBox: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 8,
    padding: 12,
    gap: 4,
  },
  offlineTitle: { color: '#B91C1C', fontWeight: '700', fontSize: 13 },
  offlineText: { color: '#991B1B', fontSize: 12.5 },
  retryButton: {
    alignSelf: 'flex-start',
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 16,
    marginTop: 4,
    borderRadius: 8,
    backgroundColor: '#B91C1C',
  },
  retryText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  serverInfo: { fontSize: 11.5, color: tokens.brand.textSecondary, textAlign: 'center' },
})
