import { Alert, ScrollView, StyleSheet } from 'react-native'
import { useRouter } from 'expo-router'
import tokens from '../design-tokens.json'
import { ChangePasswordForm } from '../components/AccountForms'
import { useSession } from '../lib/session'

/** Dibuka dari Profil → "Ganti Kata Sandi"; kembali ke Profil setelah berhasil. */
export default function ChangePasswordScreen() {
  const router = useRouter()
  const { setUser } = useSession()

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <ChangePasswordForm
        onUserChange={setUser}
        onDone={(message) => Alert.alert('Berhasil', message, [{ text: 'OK', onPress: () => router.back() }])}
      />
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: tokens.brand.background },
  content: { padding: 16, gap: 14 },
})
