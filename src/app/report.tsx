import { useState } from 'react'
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import * as ImagePicker from 'expo-image-picker'
import * as Location from 'expo-location'
import tokens from '../design-tokens.json'
import { generateUuidV4, mobileApi } from '../lib/api'

const SEVERITIES = ['normal', 'waspada', 'siaga', 'awas'] as const
const CATEGORIES = [
  { code: 'sumur_warga', label: 'Sumur Warga Kering' },
  { code: 'mata_air', label: 'Mata Air / Sumber Air' },
  { code: 'lahan_pertanian', label: 'Lahan Terdampak (Partisipatif)' },
  { code: 'usulan_penanganan', label: 'Usulan Penanganan (Partisipatif)' },
]

export default function ReportScreen() {
  const [title, setTitle] = useState('')
  const [notes, setNotes] = useState('')
  const [category, setCategory] = useState(CATEGORIES[0].code)
  const [severity, setSeverity] = useState<(typeof SEVERITIES)[number]>('siaga')
  const [coords, setCoords] = useState<{ lat: number; lng: number; accuracy: number | null } | null>(
    null
  )
  const [photoUri, setPhotoUri] = useState<string | null>(null)
  // Satu clientId per draf: kirim ulang setelah sinyal putus tidak membuat laporan ganda
  const [clientId, setClientId] = useState(generateUuidV4)
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const handleGetGps = async () => {
    setError(null)
    const perm = await Location.requestForegroundPermissionsAsync()
    if (perm.status !== 'granted') {
      setError('Izin lokasi GPS ditolak.')
      return
    }
    try {
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High })
      setCoords({
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracy: pos.coords.accuracy ? Math.round(pos.coords.accuracy) : null,
      })
    } catch {
      setError('Lokasi tidak bisa diambil. Nyalakan GPS lalu coba lagi.')
    }
  }

  const handlePickPhoto = async () => {
    const res = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.75,
    })
    if (!res.canceled && res.assets[0]) {
      setPhotoUri(res.assets[0].uri)
    }
  }

  const handleSubmit = async () => {
    setError(null)
    setStatus(null)
    if (!title.trim()) {
      setError('Judul laporan wajib diisi.')
      return
    }
    if (!coords) {
      setError('Ambil koordinat GPS terlebih dahulu.')
      return
    }
    setBusy(true)
    try {
      const photoKey = photoUri ? await mobileApi.uploadPhoto(photoUri) : undefined
      await mobileApi.syncObservation({
        clientId,
        category,
        severity,
        title: title.trim(),
        notes: notes.trim(),
        lng: coords.lng,
        lat: coords.lat,
        observedAt: new Date().toISOString(),
        properties: { gps_accuracy_m: coords.accuracy },
        photoKey,
      })
      setTitle('')
      setNotes('')
      setPhotoUri(null)
      setClientId(generateUuidV4())
      setStatus('Laporan berhasil dikirim ke database desa.')
    } catch (err) {
      setError(
        err instanceof Error
          ? `${err.message} (Pastikan sudah login di menu Profil)`
          : 'Gagal mengirim laporan.'
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.label}>Jenis Laporan / Titik Partisipatif</Text>
      <View style={styles.pillRow}>
        {CATEGORIES.map((c) => (
          <Pressable
            key={c.code}
            style={[styles.pill, category === c.code && styles.pillActive]}
            onPress={() => setCategory(c.code)}
          >
            <Text style={[styles.pillText, category === c.code && styles.pillTextActive]}>
              {c.label}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.label}>Tingkat Keparahan</Text>
      <View style={styles.pillRow}>
        {SEVERITIES.map((s) => (
          <Pressable
            key={s}
            style={[
              styles.pill,
              severity === s && {
                backgroundColor: tokens.droughtSeverity[s],
                borderColor: tokens.droughtSeverity[s],
              },
            ]}
            onPress={() => setSeverity(s)}
          >
            <Text style={[styles.pillText, severity === s && styles.pillTextActive]}>
              {s.toUpperCase()}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.label}>Judul Laporan</Text>
      <TextInput
        style={styles.input}
        placeholder="Contoh: Sumur gali RT 02 mulai mengering"
        value={title}
        onChangeText={setTitle}
      />

      <Text style={styles.label}>Keterangan Lapangan</Text>
      <TextInput
        style={[styles.input, styles.textArea]}
        multiline
        placeholder="Jumlah KK terdampak, kondisi air, atau usulan penanganan..."
        value={notes}
        onChangeText={setNotes}
      />

      <View style={styles.rowBtns}>
        <Pressable style={styles.secondaryBtn} onPress={handleGetGps}>
          <Text style={styles.secondaryBtnText}>Ambil GPS Otomatis</Text>
        </Pressable>
        <Pressable style={styles.secondaryBtn} onPress={handlePickPhoto}>
          <Text style={styles.secondaryBtnText}>Ambil Foto</Text>
        </Pressable>
      </View>

      {coords && (
        <Text style={styles.metaLine}>
          GPS: {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
          {coords.accuracy ? ` (akurasi ±${coords.accuracy} m)` : ''}
        </Text>
      )}
      {photoUri && <Image source={{ uri: photoUri }} style={styles.previewImg} />}

      {error && <Text style={styles.errorText}>{error}</Text>}
      {status && <Text style={styles.okText}>{status}</Text>}

      <Pressable style={styles.submitBtn} disabled={busy} onPress={handleSubmit}>
        <Text style={styles.submitText}>{busy ? 'Mengirim...' : 'Kirim ke Database Desa'}</Text>
      </Pressable>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: tokens.brand.background },
  content: { padding: 16, gap: 10 },
  label: { fontSize: 12.5, fontWeight: '600', color: tokens.brand.textPrimary, marginTop: 4 },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: {
    borderWidth: 1,
    borderColor: tokens.brand.border,
    backgroundColor: tokens.brand.surface,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  pillActive: { backgroundColor: tokens.brand.primary, borderColor: tokens.brand.primary },
  pillText: { fontSize: 12, fontWeight: '600', color: tokens.brand.textPrimary },
  pillTextActive: { color: '#FFFFFF' },
  input: {
    backgroundColor: tokens.brand.surface,
    borderWidth: 1,
    borderColor: tokens.brand.border,
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  textArea: { minHeight: 84, textAlignVertical: 'top' },
  rowBtns: { flexDirection: 'row', gap: 10, marginTop: 4 },
  secondaryBtn: {
    flex: 1,
    backgroundColor: tokens.brand.surface,
    borderWidth: 1,
    borderColor: tokens.brand.primary,
    borderRadius: 6,
    paddingVertical: 10,
    alignItems: 'center',
  },
  secondaryBtnText: { color: tokens.brand.primary, fontWeight: '600', fontSize: 13 },
  metaLine: { fontSize: 12, color: tokens.brand.textSecondary },
  previewImg: { width: '100%', height: 180, borderRadius: 8 },
  submitBtn: {
    marginTop: 8,
    backgroundColor: tokens.brand.primary,
    borderRadius: 8,
    paddingVertical: 13,
    alignItems: 'center',
  },
  submitText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  errorText: { color: '#B91C1C', fontSize: 13 },
  okText: { color: '#15803D', fontSize: 13, fontWeight: '600' },
})
