import { useState, type ReactNode } from 'react'
import { Alert, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native'
import tokens from '../design-tokens.json'
import { ApiError, mobileApi, type AdminUnit, type AuthUser } from '../lib/api'
import { pickGoogleAccount, type GoogleAccount } from '../lib/googleAuth'
import { clearQueue, countQueued } from '../lib/reportQueue'

type Feedback = { ok: boolean; text: string } | null

/** Menjalankan aksi async dengan status sibuk + pesan sukses/gagal yang seragam. */
function useAction() {
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<Feedback>(null)
  const run = async (action: () => Promise<string | null>) => {
    setFeedback(null)
    setBusy(true)
    try {
      const text = await action()
      if (text) setFeedback({ ok: true, text })
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Terjadi kesalahan.' })
    } finally {
      setBusy(false)
    }
  }
  return { busy, feedback, setFeedback, run }
}

function Field({ label, ...input }: { label: string } & TextInputProps) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput style={[styles.input, input.editable === false && styles.inputReadonly]} {...input} />
    </View>
  )
}

function Button({
  title,
  onPress,
  disabled,
  variant = 'primary',
}: {
  title: string
  onPress: () => void
  disabled?: boolean
  variant?: 'primary' | 'secondary' | 'danger' | 'link'
}) {
  return (
    <Pressable
      accessibilityRole="button"
      style={[styles.btn, styles[variant], disabled && styles.btnDisabled]}
      disabled={disabled}
      onPress={onPress}
    >
      <Text style={[styles.btnText, styles[`${variant}Text`]]}>{title}</Text>
    </Pressable>
  )
}

function FeedbackText({ feedback }: { feedback: Feedback }) {
  if (!feedback) return null
  return <Text style={feedback.ok ? styles.okText : styles.errorText}>{feedback.text}</Text>
}

function Card({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>
}

function DusunPicker({
  dusunList,
  value,
  onChange,
  disabled,
}: {
  dusunList: AdminUnit[]
  value: string | null
  onChange: (id: string) => void
  disabled?: boolean
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>Dusun</Text>
      <View style={styles.chips}>
        {dusunList.map((d) => {
          const selected = d.id === value
          return (
            <Pressable
              key={d.id}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              style={[styles.chip, selected && styles.chipActive]}
              disabled={disabled}
              onPress={() => onChange(d.id)}
            >
              <Text style={[styles.chipText, selected && styles.chipTextActive]}>{d.nama}</Text>
            </Pressable>
          )
        })}
        {dusunList.length === 0 && <Text style={styles.meta}>Daftar dusun belum tersedia.</Text>}
      </View>
    </View>
  )
}

/** Halaman masuk: Google, atau email + kata sandi; tautan Daftar & Lupa kata sandi. */
export function LoginForm({
  onLoggedIn,
  onRegister,
}: {
  onLoggedIn: (user: AuthUser) => void
  onRegister: (account: GoogleAccount, note?: string) => void
}) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showForgot, setShowForgot] = useState(false)
  const { busy, feedback, run } = useAction()

  const handleGoogle = () =>
    run(async () => {
      const account = await pickGoogleAccount()
      if (!account) return null
      try {
        onLoggedIn(await mobileApi.loginWithGoogle(account.idToken))
        return null
      } catch (err) {
        if (err instanceof ApiError && err.code === 'NOT_REGISTERED') {
          onRegister(account, 'Akun Google ini belum terdaftar. Lengkapi data berikut untuk mendaftar.')
          return null
        }
        throw err
      }
    })

  const handlePassword = () =>
    run(async () => {
      onLoggedIn(await mobileApi.loginWithPassword(email.trim().toLowerCase(), password))
      return null
    })

  const handleRegister = () =>
    run(async () => {
      const account = await pickGoogleAccount()
      if (account) onRegister(account)
      return null
    })

  return (
    <Card>
      <Text style={styles.title}>Masuk</Text>
      <Button title={busy ? 'Memproses...' : 'Masuk dengan Google'} onPress={handleGoogle} disabled={busy} />

      <Text style={styles.divider}>atau masuk dengan email & kata sandi</Text>
      <Field
        label="Email Google"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
      />
      <Field label="Kata Sandi" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" />
      <Button title="Masuk" variant="secondary" onPress={handlePassword} disabled={busy || !email.trim() || !password} />

      <Button title="Lupa kata sandi?" variant="link" onPress={() => setShowForgot(!showForgot)} />
      {showForgot && (
        <Text style={styles.meta}>
          Tekan &quot;Masuk dengan Google&quot; memakai akun Google yang Anda daftarkan, lalu buat kata sandi baru di
          menu Profil → Ganti Kata Sandi.
        </Text>
      )}

      <FeedbackText feedback={feedback} />
      <View style={[styles.row, styles.registerRow]}>
        <Text style={styles.meta}>Belum punya akun?</Text>
        {/* Pendaftaran selalu lewat akun Google dulu, lalu form data diri */}
        <Button title="Klik di sini" variant="link" onPress={handleRegister} disabled={busy} />
      </View>
    </Card>
  )
}

/** Form registrasi setelah memilih akun Google: semua data wajib. */
export function RegisterForm({
  account,
  note,
  dusunList,
  onRegistered,
  onCancel,
}: {
  account: GoogleAccount
  note?: string
  dusunList: AdminUnit[]
  onRegistered: (user: AuthUser) => void
  onCancel: () => void
}) {
  const [name, setName] = useState(account.name)
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [dusunId, setDusunId] = useState<string | null>(null)
  const [consent, setConsent] = useState(false)
  const { busy, feedback, setFeedback, run } = useAction()

  const complete = name.trim().length >= 2 && phone.trim() !== '' && password.length >= 8 && dusunId && consent

  const handleSubmit = () => {
    if (password !== confirm) {
      setFeedback({ ok: false, text: 'Konfirmasi kata sandi tidak sama.' })
      return
    }
    void run(async () => {
      try {
        onRegistered(
          await mobileApi.register({
            idToken: account.idToken,
            name: name.trim(),
            phone: phone.trim(),
            password,
            adminUnitId: dusunId!,
          })
        )
        return null
      } catch (err) {
        if (err instanceof ApiError && err.code === 'INVALID_GOOGLE_TOKEN') {
          throw new Error('Sesi Google sudah kedaluwarsa. Tekan Batal lalu daftar ulang.')
        }
        throw err
      }
    })
  }

  return (
    <Card>
      <Text style={styles.title}>Daftar Akun Warga</Text>
      {note && <Text style={styles.meta}>{note}</Text>}
      <Field label="Email (dari Google)" value={account.email} editable={false} />
      <Field label="Nama" value={name} onChangeText={setName} maxLength={120} autoComplete="name" />
      <Field
        label="Nomor HP"
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        autoComplete="tel"
        placeholder="081234567890"
      />
      <Field label="Kata Sandi (min. 8 karakter)" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" />
      <Field label="Ulangi Kata Sandi" value={confirm} onChangeText={setConfirm} secureTextEntry autoComplete="new-password" />
      <DusunPicker dusunList={dusunList} value={dusunId} onChange={setDusunId} disabled={busy} />

      <View style={styles.policy}>
        <Text style={styles.policyTitle}>Kebijakan Privasi (UU PDP No. 27/2022)</Text>
        <Text style={styles.meta}>
          Kami menyimpan nama, email Google, nomor HP, dan dusun Anda, serta lokasi dan foto pada laporan yang Anda
          kirim, untuk penanggulangan kekeringan Desa Kemitir. Nomor HP hanya dilihat admin desa untuk menindaklanjuti
          laporan. Identitas Anda tidak ditampilkan ke publik dan lokasi laporan publik dikaburkan ±50 m.
        </Text>
      </View>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: consent }}
        style={styles.row}
        onPress={() => setConsent(!consent)}
      >
        <View style={[styles.checkbox, consent && styles.checkboxOn]}>
          {consent && <Text style={styles.checkMark}>✓</Text>}
        </View>
        <Text style={[styles.meta, styles.flex]}>Saya menyetujui kebijakan privasi di atas.</Text>
      </Pressable>

      <FeedbackText feedback={feedback} />
      <Button title={busy ? 'Mendaftarkan...' : 'Daftar'} onPress={handleSubmit} disabled={busy || !complete} />
      <Button title="Batal" variant="link" onPress={onCancel} disabled={busy} />
    </Card>
  )
}

/** Profil warga: ubah nama/HP/dusun, tautan ke halaman Ganti Kata Sandi, keluar. */
export function ProfileForm({
  user,
  dusunList,
  onUserChange,
  onOpenChangePassword,
}: {
  user: AuthUser
  dusunList: AdminUnit[]
  onUserChange: (user: AuthUser | null) => void
  onOpenChangePassword: () => void
}) {
  const [name, setName] = useState(user.name)
  const [phone, setPhone] = useState(user.phone ?? '')
  const [dusunId, setDusunId] = useState(user.adminUnitId)
  const profile = useAction()

  const profileChanged = name.trim() !== user.name || phone.trim() !== (user.phone ?? '') || dusunId !== user.adminUnitId

  const handleSaveProfile = () =>
    profile.run(async () => {
      const res = await mobileApi.updateMe({
        ...(name.trim() !== user.name && { name: name.trim() }),
        ...(phone.trim() !== (user.phone ?? '') && { phone: phone.trim() }),
        ...(dusunId && dusunId !== user.adminUnitId && { adminUnitId: dusunId }),
      })
      onUserChange(res.user)
      setPhone(res.user.phone ?? '')
      return 'Profil tersimpan.'
    })

  const logout = () =>
    profile.run(async () => {
      // Antrean & foto ikut dihapus: HP bisa dipakai bergantian, laporan tidak boleh tertinggal
      await clearQueue()
      await mobileApi.logout()
      onUserChange(null)
      return null
    })

  const handleLogout = async () => {
    const pending = await countQueued(user.id)
    if (pending === 0) return logout()
    Alert.alert(
      'Ada laporan belum terkirim',
      `${pending} laporan belum terkirim akan dihapus dari HP bila Anda keluar sekarang.`,
      [
        { text: 'Batal', style: 'cancel' },
        { text: 'Keluar & hapus', style: 'destructive', onPress: () => void logout() },
      ]
    )
  }

  return (
    <>
      <Card>
        <View style={styles.row}>
          <View style={styles.avatar}>
            <Text style={styles.avatarInitial}>{user.name.slice(0, 1).toUpperCase()}</Text>
          </View>
          <View style={styles.flex}>
            <Text style={styles.name}>{user.name}</Text>
            <Text style={styles.meta}>{user.email}</Text>
          </View>
        </View>
        <Field label="Nama" value={name} onChangeText={setName} maxLength={120} />
        <Field label="Nomor HP" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        <DusunPicker dusunList={dusunList} value={dusunId} onChange={setDusunId} disabled={profile.busy} />
        <FeedbackText feedback={profile.feedback} />
        <Button
          title="Simpan Profil"
          onPress={handleSaveProfile}
          disabled={profile.busy || !profileChanged || name.trim().length < 2 || !phone.trim()}
        />
      </Card>

      <Pressable
        accessibilityRole="button"
        accessibilityHint="Membuka halaman ganti kata sandi"
        style={({ pressed }) => [styles.card, styles.menuRow, pressed && styles.menuRowPressed]}
        onPress={onOpenChangePassword}
      >
        <View style={styles.flex}>
          <Text style={styles.title}>Ganti Kata Sandi</Text>
          <Text style={styles.meta}>Dengan kata sandi lama, atau verifikasi akun Google bila lupa</Text>
        </View>
        <Text style={styles.chevron}>›</Text>
      </Pressable>

      <Button title="Keluar" variant="danger" onPress={handleLogout} disabled={profile.busy} />
    </>
  )
}

/** Ganti kata sandi: dengan sandi lama, atau (lupa) verifikasi ulang akun Google pemilik akun. */
export function ChangePasswordForm({
  onUserChange,
  onDone,
}: {
  onUserChange: (user: AuthUser) => void
  onDone: (message: string) => void
}) {
  const [forgot, setForgot] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const password = useAction()

  const handleChangePassword = () => {
    if (newPassword !== confirm) {
      password.setFeedback({ ok: false, text: 'Konfirmasi kata sandi baru tidak sama.' })
      return
    }
    void password.run(async () => {
      if (forgot) {
        // Lupa sandi lama: buktikan identitas dengan memilih ulang akun Google pemilik akun
        const account = await pickGoogleAccount()
        if (!account) return null
        onUserChange(await mobileApi.changePassword({ newPassword, googleIdToken: account.idToken }))
      } else {
        onUserChange(await mobileApi.changePassword({ newPassword, currentPassword }))
      }
      onDone('Kata sandi diganti. Perangkat lain yang memakai akun ini sudah dikeluarkan.')
      return null
    })
  }

  return (
    <Card>
      <Text style={styles.title}>{forgot ? 'Buat Kata Sandi Baru' : 'Ganti Kata Sandi'}</Text>
      {forgot ? (
        <Text style={styles.meta}>
          Setelah menekan tombol di bawah, pilih akun Google yang Anda pakai saat mendaftar untuk membuktikan bahwa
          ini akun Anda.
        </Text>
      ) : (
        <Field label="Kata Sandi Lama" value={currentPassword} onChangeText={setCurrentPassword} secureTextEntry autoComplete="password" />
      )}
      <Field label="Kata Sandi Baru (min. 8 karakter)" value={newPassword} onChangeText={setNewPassword} secureTextEntry autoComplete="new-password" />
      <Field label="Ulangi Kata Sandi Baru" value={confirm} onChangeText={setConfirm} secureTextEntry autoComplete="new-password" />
      <FeedbackText feedback={password.feedback} />
      <Button
        title={forgot ? 'Verifikasi dengan Google & Simpan' : 'Ganti Kata Sandi'}
        onPress={handleChangePassword}
        disabled={password.busy || newPassword.length < 8 || (!forgot && !currentPassword)}
      />
      <Button
        title={forgot ? 'Saya ingat kata sandi lama' : 'Lupa kata sandi lama?'}
        variant="link"
        onPress={() => setForgot(!forgot)}
        disabled={password.busy}
      />
    </Card>
  )
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: tokens.brand.surface,
    borderWidth: 1,
    borderColor: tokens.brand.border,
    borderRadius: 8,
    padding: 16,
    gap: 10,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  registerRow: { justifyContent: 'center', gap: 2 },
  flex: { flex: 1 },
  title: { fontSize: 16, fontWeight: '700', color: tokens.brand.textPrimary },
  name: { fontSize: 18, fontWeight: '700', color: tokens.brand.textPrimary },
  meta: { fontSize: 12.5, color: tokens.brand.textSecondary },
  divider: { fontSize: 12, color: tokens.brand.textSecondary, textAlign: 'center', marginTop: 4 },
  field: { gap: 4 },
  label: { fontSize: 13, fontWeight: '600', color: tokens.brand.textPrimary },
  input: {
    borderWidth: 1,
    borderColor: tokens.brand.border,
    borderRadius: 6,
    paddingHorizontal: 12,
    minHeight: 48,
    fontSize: 14,
    color: tokens.brand.textPrimary,
  },
  inputReadonly: { backgroundColor: tokens.brand.background, color: tokens.brand.textSecondary },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: tokens.brand.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: { color: '#FFFFFF', fontSize: 22, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: tokens.brand.border,
  },
  chipActive: { backgroundColor: tokens.brand.primary, borderColor: tokens.brand.primary },
  chipText: { fontSize: 13, color: tokens.brand.textPrimary },
  chipTextActive: { color: '#FFFFFF', fontWeight: '600' },
  policy: { backgroundColor: tokens.brand.background, borderRadius: 6, padding: 10, gap: 4 },
  policyTitle: { fontSize: 13, fontWeight: '600', color: tokens.brand.textPrimary },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: tokens.brand.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxOn: { backgroundColor: tokens.brand.primary },
  menuRow: { flexDirection: 'row', alignItems: 'center', minHeight: 64 },
  menuRowPressed: { backgroundColor: tokens.brand.primaryLight },
  chevron: { fontSize: 28, color: tokens.brand.textSecondary, paddingLeft: 8 },
  checkMark: { color: '#FFFFFF', fontWeight: '700' },
  btn: { borderRadius: 6, minHeight: 48, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12 },
  btnDisabled: { opacity: 0.5 },
  btnText: { fontWeight: '700', fontSize: 14 },
  primary: { backgroundColor: tokens.brand.primary },
  primaryText: { color: '#FFFFFF' },
  secondary: { borderWidth: 1, borderColor: tokens.brand.primary },
  secondaryText: { color: tokens.brand.primary },
  danger: { borderWidth: 1, borderColor: '#DC2626', backgroundColor: tokens.brand.surface },
  dangerText: { color: '#DC2626' },
  link: { minHeight: 44, paddingHorizontal: 4 },
  linkText: { color: tokens.brand.primary, fontWeight: '600', fontSize: 13.5 },
  errorText: { color: '#B91C1C', fontSize: 12.5 },
  okText: { color: '#15803D', fontSize: 12.5 },
})
