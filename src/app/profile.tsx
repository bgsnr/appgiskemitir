import { useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native'
import { useRouter } from 'expo-router'
import tokens from '../design-tokens.json'
import { LoginForm, ProfileForm, RegisterForm } from '../components/AccountForms'
import { API_BASE, mobileApi, type AdminUnit, type AuthUser } from '../lib/api'
import type { GoogleAccount } from '../lib/googleAuth'

export default function ProfileScreen() {
  const router = useRouter()
  const [user, setUser] = useState<AuthUser | null>(null)
  const [registering, setRegistering] = useState<{ account: GoogleAccount; note?: string } | null>(null)
  const [dusunList, setDusunList] = useState<AdminUnit[]>([])

  useEffect(() => {
    mobileApi.getMe().then(setUser)
    mobileApi
      .getDusun()
      .then((res) => setDusunList(res.items))
      .catch(() => undefined)
  }, [])

  const signedIn = (u: AuthUser) => {
    setRegistering(null)
    setUser(u)
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {user ? (
        <ProfileForm key={user.id} user={user} dusunList={dusunList} onUserChange={setUser} />
      ) : registering ? (
        <RegisterForm
          account={registering.account}
          note={registering.note}
          dusunList={dusunList}
          onRegistered={signedIn}
          onCancel={() => setRegistering(null)}
        />
      ) : (
        <LoginForm onLoggedIn={signedIn} onRegister={(account, note) => setRegistering({ account, note })} />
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
  meta: { fontSize: 12.5, color: tokens.brand.textSecondary },
  linkCard: {
    backgroundColor: tokens.brand.surface,
    borderWidth: 1,
    borderColor: tokens.brand.border,
    borderRadius: 8,
    padding: 14,
    gap: 3,
  },
  linkTitle: { fontSize: 14, fontWeight: '600', color: tokens.brand.textPrimary },
  serverInfo: { fontSize: 11.5, color: tokens.brand.textSecondary, textAlign: 'center' },
})
