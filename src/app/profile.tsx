import { useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useRouter } from 'expo-router'
import tokens from '../design-tokens.json'
import { API_BASE, mobileApi, type AuthUser } from '../lib/api'

export default function ProfileScreen() {
  const router = useRouter()
  const [user, setUser] = useState<AuthUser | null>(null)
  const [email, setEmail] = useState('petugas@kemitir.id')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    mobileApi.getMe().then(setUser)
  }, [])

  const handleLogin = async () => {
    setError(null)
    setBusy(true)
    try {
      const u = await mobileApi.login(email.trim(), password)
      setUser(u)
      setPassword('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login gagal.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {user ? (
        <View style={styles.card}>
          <Text style={styles.name}>{user.name}</Text>
          <Text style={styles.meta}>
            {user.email} · Peran: {user.role}
          </Text>
          <Pressable
            style={styles.logoutBtn}
            onPress={async () => {
              await mobileApi.logout()
              setUser(null)
            }}
          >
            <Text style={styles.logoutText}>Keluar</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.card}>
          <Text style={styles.title}>Masuk Akun Lapangan</Text>
          <Text style={styles.meta}>
            Token disimpan terenkripsi menggunakan Android Keystore (expo-secure-store).
          </Text>
          <TextInput
            style={styles.input}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="Email"
            value={email}
            onChangeText={setEmail}
          />
          <TextInput
            style={styles.input}
            secureTextEntry
            placeholder="Kata Sandi"
            value={password}
            onChangeText={setPassword}
          />
          {error && <Text style={styles.errorText}>{error}</Text>}
          <Pressable style={styles.primaryBtn} disabled={busy} onPress={handleLogin}>
            <Text style={styles.primaryBtnText}>{busy ? 'Memproses...' : 'Masuk'}</Text>
          </Pressable>
        </View>
      )}

      <Pressable style={styles.linkCard} onPress={() => router.push('/education')}>
        <Text style={styles.linkTitle}>Informasi & Edukasi Kekeringan</Text>
        <Text style={styles.meta}>Panduan membaca peta risiko & kesiapsiagaan warga</Text>
      </Pressable>

      <Text style={styles.serverInfo}>Server API: {API_BASE}</Text>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: tokens.brand.background },
  content: { padding: 16, gap: 14 },
  card: {
    backgroundColor: tokens.brand.surface,
    borderWidth: 1,
    borderColor: tokens.brand.border,
    borderRadius: 8,
    padding: 16,
    gap: 10,
  },
  title: { fontSize: 16, fontWeight: '700', color: tokens.brand.textPrimary },
  name: { fontSize: 18, fontWeight: '700', color: tokens.brand.textPrimary },
  meta: { fontSize: 12.5, color: tokens.brand.textSecondary },
  input: {
    borderWidth: 1,
    borderColor: tokens.brand.border,
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  primaryBtn: {
    backgroundColor: tokens.brand.primary,
    borderRadius: 6,
    paddingVertical: 12,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  logoutBtn: {
    borderWidth: 1,
    borderColor: '#DC2626',
    borderRadius: 6,
    paddingVertical: 10,
    alignItems: 'center',
    marginTop: 4,
  },
  logoutText: { color: '#DC2626', fontWeight: '600', fontSize: 13.5 },
  linkCard: {
    backgroundColor: tokens.brand.surface,
    borderWidth: 1,
    borderColor: tokens.brand.border,
    borderRadius: 8,
    padding: 14,
    gap: 3,
  },
  linkTitle: { fontSize: 14, fontWeight: '600', color: tokens.brand.textPrimary },
  errorText: { color: '#B91C1C', fontSize: 12.5 },
  serverInfo: { fontSize: 11.5, color: tokens.brand.textSecondary, textAlign: 'center' },
})
