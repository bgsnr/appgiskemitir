import { useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text } from 'react-native'
import { useRouter } from 'expo-router'
import tokens from '../../design-tokens.json'
import { ProfileForm } from '../../components/AccountForms'
import { API_BASE, mobileApi, type AdminUnit } from '../../lib/api'
import { useSession } from '../../lib/session'

export default function ProfileScreen() {
  const router = useRouter()
  const { user, setUser } = useSession()
  const [dusunList, setDusunList] = useState<AdminUnit[]>([])

  useEffect(() => {
    mobileApi
      .getDusun()
      .then((res) => setDusunList(res.items))
      .catch(() => undefined)
  }, [])

  // Layar ini hanya bisa dibuka saat sudah masuk; keluar → setUser(null) → otomatis ke halaman Masuk
  if (!user) return null

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <ProfileForm
        key={user.id}
        user={user}
        dusunList={dusunList}
        onUserChange={setUser}
        onOpenChangePassword={() => router.push('/change-password')}
      />

      <Text style={styles.serverInfo}>Server API: {API_BASE}</Text>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: tokens.brand.background },
  content: { padding: 16, gap: 14 },
  serverInfo: { fontSize: 11.5, color: tokens.brand.textSecondary, textAlign: 'center' },
})
