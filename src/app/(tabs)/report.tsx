import { useCallback, useEffect, useState } from 'react'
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
import tokens from '../../design-tokens.json'
import {
  generateUuidV4,
  mobileApi,
  type DroughtSeverity,
  type JenisKondisi,
  type MyReportItem,
} from '../../lib/api'

const SEVERITIES: readonly DroughtSeverity[] = ['normal', 'waspada', 'siaga', 'awas']

const REPORT_TYPES: {
  code: string
  label: string
  mode: 'report' | 'participatory'
  jenisKondisi?: JenisKondisi
  partKode?: string
}[] = [
  { code: 'air_sumur_berkurang', label: 'Sumur Mulai Surut', mode: 'report', jenisKondisi: 'air_sumur_berkurang' },
  { code: 'air_sumur_habis', label: 'Sumur Kering / Habis', mode: 'report', jenisKondisi: 'air_sumur_habis' },
  { code: 'butuh_air_bersih', label: 'Butuh Air Bersih', mode: 'report', jenisKondisi: 'butuh_air_bersih' },
  { code: 'sumber_air_baru', label: 'Titik Sumber Air Baru (Partisipatif)', mode: 'participatory', partKode: 'sumber_air_baru' },
  { code: 'usulan_penanganan', label: 'Usulan Titik Tandon (Partisipatif)', mode: 'participatory', partKode: 'usulan_penanganan' },
]

export default function ReportScreen() {
  const [notes, setNotes] = useState('')
  const [selectedCode, setSelectedCode] = useState(REPORT_TYPES[0]!.code)
  const [severity, setSeverity] = useState<DroughtSeverity>('siaga')
  const [coords, setCoords] = useState<{ lat: number; lng: number; accuracy: number | null } | null>(
    null
  )
  const [photoUri, setPhotoUri] = useState<string | null>(null)
  const [clientId, setClientId] = useState(generateUuidV4)
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [myReports, setMyReports] = useState<MyReportItem[]>([])

  const loadMyReports = useCallback(() => {
    mobileApi
      .getMyReports()
      .then((res) => setMyReports(res.items))
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    loadMyReports()
  }, [loadMyReports])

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
    if (!notes.trim()) {
      setError('Keterangan kondisi wajib diisi.')
      return
    }
    if (!coords) {
      setError('Ambil koordinat GPS terlebih dahulu.')
      return
    }
    const chosen = REPORT_TYPES.find((t) => t.code === selectedCode) ?? REPORT_TYPES[0]!
    setBusy(true)
    try {
      if (chosen.mode === 'participatory' && chosen.partKode) {
        await mobileApi.createParticipatoryPoint({
          clientId,
          categoryKode: chosen.partKode,
          keterangan: notes.trim(),
          dampak: severity === 'awas' || severity === 'siaga' ? 'tinggi' : severity === 'waspada' ? 'sedang' : 'rendah',
          lng: coords.lng,
          lat: coords.lat,
        })
      } else {
        const photoKey = photoUri ? await mobileApi.uploadPhoto(photoUri) : undefined
        await mobileApi.syncReport({
          clientId,
          jenisKondisi: chosen.jenisKondisi ?? 'lainnya',
          severity,
          keterangan: notes.trim(),
          lng: coords.lng,
          lat: coords.lat,
          observedAt: new Date().toISOString(),
          photoKeys: photoKey ? [photoKey] : undefined,
        })
      }
      setNotes('')
      setPhotoUri(null)
      setClientId(generateUuidV4())
      setStatus('Laporan terkirim ke database desa dan menunggu verifikasi Admin.')
      loadMyReports()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim laporan.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.label}>Jenis Laporan / Titik Partisipatif</Text>
      <View style={styles.pillRow}>
        {REPORT_TYPES.map((c) => (
          <Pressable
            key={c.code}
            style={[styles.pill, selectedCode === c.code && styles.pillActive]}
            onPress={() => setSelectedCode(c.code)}
          >
            <Text style={[styles.pillText, selectedCode === c.code && styles.pillTextActive]}>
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

      <Text style={styles.label}>Keterangan Kondisi & Lokasi</Text>
      <TextInput
        style={[styles.input, styles.textArea]}
        multiline
        placeholder="Jelaskan kondisi sumur/air, RT/Dusun, atau jumlah KK terdampak..."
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

      <Text style={[styles.label, { marginTop: 18 }]}>Status Laporan Saya ({myReports.length})</Text>
      {myReports.length === 0 ? (
        <Text style={styles.metaLine}>Belum ada riwayat laporan dari akun ini.</Text>
      ) : (
        myReports.map((r) => (
          <View key={r.id} style={styles.historyCard}>
            <View style={styles.historyTop}>
              <Text style={styles.historyTitle}>{r.jenisKondisi.replace(/_/g, ' ')}</Text>
              <Text style={styles.historyStatus}>{r.status}</Text>
            </View>
            {r.keterangan ? <Text style={styles.metaLine}>{r.keterangan}</Text> : null}
            {r.catatanStatus ? (
              <Text style={styles.metaLine}>Catatan Admin: {r.catatanStatus}</Text>
            ) : null}
          </View>
        ))
      )}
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
  textArea: { minHeight: 88, textAlignVertical: 'top' },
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
  historyCard: {
    backgroundColor: tokens.brand.surface,
    borderWidth: 1,
    borderColor: tokens.brand.border,
    borderRadius: 6,
    padding: 10,
    gap: 4,
  },
  historyTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  historyTitle: { fontSize: 13, fontWeight: '700', color: tokens.brand.textPrimary },
  historyStatus: { fontSize: 11.5, fontWeight: '700', color: tokens.brand.primary },
})
