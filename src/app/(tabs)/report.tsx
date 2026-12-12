import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import {
  Alert,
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
import {
  enqueueSubmission,
  getQueueSnapshot,
  checkPhoto,
  removeFromQueue,
  subscribeQueue,
  type QueuedSubmission,
} from '../../lib/reportQueue'
import { useSession } from '../../lib/session'

function queueLabel(item: QueuedSubmission): string {
  if (item.kind === 'participatory') {
    return REPORT_TYPES.find((t) => t.partKode === item.payload.categoryKode)?.label ?? 'Titik partisipatif'
  }
  return REPORT_TYPES.find((t) => t.jenisKondisi === item.payload.jenisKondisi)?.label ?? 'Laporan'
}

const SEVERITIES: readonly DroughtSeverity[] = ['normal', 'waspada', 'siaga', 'awas']
// Sama dengan form laporan WebGIS (publicWebReportSchema)
const NOTES_MIN = 5
const KK_MAX = 5000
// Teks sama dengan pilihan di form laporan WebGIS
const SEVERITY_HINT: Record<DroughtSeverity, string> = {
  normal: 'Air kembali mengalir',
  waspada: 'Air mulai menyusut',
  siaga: 'Sumur kering, butuh bantuan air',
  awas: 'Krisis air bersih mendesak',
}
const NOTES_MAX = 2000
/** Di atas ini titik laporan bisa meleset jauh; hanya peringatan, laporan tetap boleh dikirim. */
const GPS_ACCURACY_WARN_M = 100
/** Setelah lokasi pertama, GPS diperhalus diam-diam sampai akurasi sebaik ini atau waktunya habis. */
const GPS_GOOD_M = 20
const GPS_REFINE_MS = 10_000

const REPORT_TYPES: {
  code: string
  label: string
  mode: 'report' | 'participatory'
  jenisKondisi?: JenisKondisi
  partKode?: string
}[] = [
  // Label sama dengan JENIS_KONDISI_LABEL di WebGIS
  { code: 'air_sumur_berkurang', label: 'Air sumur mulai surut', mode: 'report', jenisKondisi: 'air_sumur_berkurang' },
  { code: 'air_sumur_habis', label: 'Air sumur kering / habis', mode: 'report', jenisKondisi: 'air_sumur_habis' },
  { code: 'sumber_air_kering', label: 'Mata air / tandon desa kering', mode: 'report', jenisKondisi: 'sumber_air_kering' },
  { code: 'gagal_panen', label: 'Sawah / ladang kekeringan', mode: 'report', jenisKondisi: 'gagal_panen' },
  { code: 'butuh_air_bersih', label: 'Butuh kiriman air bersih segera', mode: 'report', jenisKondisi: 'butuh_air_bersih' },
  { code: 'lainnya', label: 'Kondisi kekeringan lainnya', mode: 'report', jenisKondisi: 'lainnya' },
  { code: 'sumber_air_baru', label: 'Titik Sumber Air Baru (Partisipatif)', mode: 'participatory', partKode: 'sumber_air_baru' },
  { code: 'usulan_penanganan', label: 'Usulan Titik Tandon (Partisipatif)', mode: 'participatory', partKode: 'usulan_penanganan' },
]

export default function ReportScreen() {
  const { user, syncQueue } = useSession()
  const queue = useSyncExternalStore(subscribeQueue, getQueueSnapshot).filter(
    (it) => it.userId === user?.id
  )
  const [syncing, setSyncing] = useState(false)
  const [notes, setNotes] = useState('')
  const [kk, setKk] = useState('')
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

  const gpsWatch = useRef<Location.LocationSubscription | null>(null)
  const stopGpsRefine = () => {
    gpsWatch.current?.remove()
    gpsWatch.current = null
  }
  useEffect(() => () => stopGpsRefine(), [])

  const handleGetGps = async () => {
    setError(null)
    stopGpsRefine()
    let gotFirstFix = false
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
      gotFirstFix = true
      let best = pos.coords.accuracy ?? Infinity
      if (best <= GPS_GOOD_M) return
      // Lokasi pertama sudah tampil; beberapa detik berikutnya diganti diam-diam bila ada yang lebih akurat
      const sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, timeInterval: 1000, distanceInterval: 0 },
        (loc) => {
          const acc = loc.coords.accuracy ?? Infinity
          if (acc >= best) return
          best = acc
          setCoords({ lat: loc.coords.latitude, lng: loc.coords.longitude, accuracy: Math.round(acc) })
          if (acc <= GPS_GOOD_M) stopGpsRefine()
        }
      )
      if (best <= GPS_GOOD_M) {
        sub.remove()
        return
      }
      gpsWatch.current = sub
      setTimeout(() => {
        if (gpsWatch.current === sub) stopGpsRefine()
      }, GPS_REFINE_MS)
    } catch {
      // Gagal memperhalus tidak masalah selama lokasi pertama sudah ada
      if (!gotFirstFix) setError('Lokasi tidak bisa diambil. Nyalakan GPS lalu coba lagi.')
    }
  }

  const handlePickPhoto = async (source: 'camera' | 'gallery') => {
    setError(null)
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.75 }
    const res =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options)
    const uri = res.canceled ? null : res.assets[0]?.uri
    if (!uri) return
    // Format & ukuran dicek di HP agar langsung ketahuan, termasuk saat offline
    const problem = checkPhoto(uri)
    if (problem) {
      setError(problem)
      return
    }
    setPhotoUri(uri)
  }

  const handleSubmit = async () => {
    setError(null)
    setStatus(null)
    if (notes.trim().length < NOTES_MIN) {
      setError(`Keterangan kondisi wajib diisi, minimal ${NOTES_MIN} huruf.`)
      return
    }
    if (!coords) {
      setError('Ambil koordinat GPS terlebih dahulu.')
      return
    }
    if (!user) return
    const chosen = REPORT_TYPES.find((t) => t.code === selectedCode) ?? REPORT_TYPES[0]!
    const kkNum = kk.trim() ? Number(kk.trim()) : undefined
    if (chosen.mode === 'report' && kkNum !== undefined && !(Number.isInteger(kkNum) && kkNum >= 0 && kkNum <= KK_MAX)) {
      setError(`Jumlah KK terdampak harus angka bulat 0–${KK_MAX}.`)
      return
    }
    setBusy(true)
    try {
      // Selalu masuk antrean dulu: bila sinyal hilang di tengah jalan, laporan & foto tidak hilang
      if (chosen.mode === 'participatory' && chosen.partKode) {
        await enqueueSubmission(
          {
            clientId,
            userId: user.id,
            kind: 'participatory',
            payload: {
              categoryKode: chosen.partKode,
              keterangan: notes.trim(),
              dampak: severity === 'awas' || severity === 'siaga' ? 'tinggi' : severity === 'waspada' ? 'sedang' : 'rendah',
              lng: coords.lng,
              lat: coords.lat,
            },
          },
          null
        )
      } else {
        await enqueueSubmission(
          {
            clientId,
            userId: user.id,
            kind: 'report',
            payload: {
              jenisKondisi: chosen.jenisKondisi ?? 'lainnya',
              severity,
              keterangan: notes.trim(),
              kkTerdampak: kkNum,
              lng: coords.lng,
              lat: coords.lat,
              observedAt: new Date().toISOString(),
              // Batas server 100 km; null bila HP tidak melaporkan akurasi
              akurasiGpsM: coords.accuracy !== null ? Math.min(coords.accuracy, 100_000) : undefined,
            },
          },
          photoUri
        )
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Laporan gagal disimpan di HP.')
      setBusy(false)
      return
    }

    try {
      const stillQueued = () => getQueueSnapshot().find((it) => it.clientId === clientId)
      // Laporan sudah aman di antrean; kegagalan tak terduga saat mengirim cukup dicoba lagi nanti
      const send = () => syncQueue().catch(() => 'offline' as const)
      const result = await send()
      // Pengiriman lain sedang berjalan saat laporan ini masuk antrean: coba sekali lagi
      if (stillQueued() && !stillQueued()?.error && result !== 'offline' && result !== 'session_expired') {
        await send()
      }
      const entry = stillQueued()
      if (entry?.error) {
        // Ditolak server: kembalikan ke formulir agar bisa diperbaiki, bukan menumpuk di antrean
        await removeFromQueue(clientId)
        setClientId(generateUuidV4())
        setError(entry.error)
        return
      }
      setNotes('')
      setKk('')
      setPhotoUri(null)
      setClientId(generateUuidV4())
      if (entry) {
        setStatus('Laporan akan terkirim otomatis saat Anda kembali online.')
      } else {
        setStatus('Laporan terkirim.')
        loadMyReports()
      }
    } finally {
      setBusy(false)
    }
  }

  const handleSyncNow = async () => {
    setError(null)
    setStatus(null)
    setSyncing(true)
    try {
      const result = await syncQueue().catch(() => 'offline' as const)
      if (result === 'offline') setError('Laporan akan terkirim otomatis saat Anda kembali online.')
      else if (result === 'done') {
        setStatus('Laporan terkirim.')
        loadMyReports()
      }
    } finally {
      setSyncing(false)
    }
  }

  const handleRemoveQueued = (item: QueuedSubmission) =>
    Alert.alert('Hapus laporan ini?', `"${queueLabel(item)}" tidak akan dikirim dan fotonya dihapus dari HP.`, [
      { text: 'Batal', style: 'cancel' },
      { text: 'Hapus', style: 'destructive', onPress: () => void removeFromQueue(item.clientId) },
    ])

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
      <Text style={styles.metaLine}>
        {severity.charAt(0).toUpperCase() + severity.slice(1)}: {SEVERITY_HINT[severity]}
      </Text>

      <Text style={styles.label}>Keterangan Kondisi & Lokasi</Text>
      <TextInput
        style={[styles.input, styles.textArea]}
        multiline
        placeholder="Contoh: Sumur warga dekat mushola sudah kering 3 hari, sekitar 12 keluarga kesulitan air bersih."
        value={notes}
        onChangeText={setNotes}
        maxLength={NOTES_MAX}
      />
      {notes.length > NOTES_MAX - 200 && (
        <Text style={styles.metaLine}>
          {notes.length}/{NOTES_MAX} huruf
        </Text>
      )}

      {REPORT_TYPES.find((t) => t.code === selectedCode)?.mode === 'report' && (
        <>
          <Text style={styles.label}>Perkiraan Jumlah KK Terdampak (opsional)</Text>
          <TextInput
            style={styles.input}
            keyboardType="number-pad"
            placeholder="Contoh: 15"
            value={kk}
            onChangeText={setKk}
            maxLength={4}
          />
        </>
      )}

      <View style={styles.rowBtns}>
        <Pressable style={styles.secondaryBtn} onPress={handleGetGps}>
          <Text style={styles.secondaryBtnText}>Ambil GPS Otomatis</Text>
        </Pressable>
      </View>
      <View style={styles.rowBtns}>
        <Pressable style={styles.secondaryBtn} onPress={() => handlePickPhoto('camera')}>
          <Text style={styles.secondaryBtnText}>Ambil Foto</Text>
        </Pressable>
        <Pressable style={styles.secondaryBtn} onPress={() => handlePickPhoto('gallery')}>
          <Text style={styles.secondaryBtnText}>Pilih dari Galeri</Text>
        </Pressable>
      </View>

      {coords && (
        <Text style={styles.metaLine}>
          GPS: {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
          {coords.accuracy ? ` (akurasi ±${coords.accuracy} m)` : ''}
        </Text>
      )}
      {coords?.accuracy && coords.accuracy > GPS_ACCURACY_WARN_M ? (
        <Text style={styles.warnText}>
          Lokasi kurang tepat, tapi tetap bisa dikirim.
        </Text>
      ) : null}
      {photoUri && <Image source={{ uri: photoUri }} style={styles.previewImg} />}

      {error && <Text style={styles.errorText}>{error}</Text>}
      {status && <Text style={styles.okText}>{status}</Text>}

      <Pressable style={styles.submitBtn} disabled={busy} onPress={handleSubmit}>
        <Text style={styles.submitText}>{busy ? 'Mengirim...' : 'Kirim ke Database Desa'}</Text>
      </Pressable>

      {queue.length > 0 && (
        <>
          <Text style={[styles.label, { marginTop: 18 }]}>Menunggu Dikirim ({queue.length})</Text>
          {queue.map((item) => (
            <View key={item.clientId} style={styles.historyCard}>
              <View style={styles.historyTop}>
                <Text style={styles.historyTitle}>{queueLabel(item)}</Text>
                <Text style={item.error ? styles.queueRejected : styles.historyStatus}>
                  {item.error ? 'gagal terkirim' : 'menunggu sinyal'}
                </Text>
              </View>
              <Text style={styles.metaLine}>
                Dibuat {new Date(item.createdAt).toLocaleString('id-ID')}
                {item.photoFile ? ' · dengan foto' : ''}
              </Text>
              {item.error ? <Text style={styles.errorText}>{item.error}</Text> : null}
              <Pressable
                accessibilityRole="button"
                onPress={() => handleRemoveQueued(item)}
                style={styles.queueRemoveBtn}
              >
                <Text style={styles.queueRemoveText}>Hapus</Text>
              </Pressable>
            </View>
          ))}
          {queue.some((it) => !it.error) && (
            <Pressable style={[styles.secondaryBtn, styles.queueSyncBtn]} disabled={syncing} onPress={handleSyncNow}>
              <Text style={styles.secondaryBtnText}>{syncing ? 'Mengirim...' : 'Kirim Sekarang'}</Text>
            </Pressable>
          )}
        </>
      )}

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
  warnText: { color: '#92400E', fontSize: 12.5 },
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
  queueSyncBtn: { flex: 0 },
  queueRejected: { fontSize: 11.5, fontWeight: '700', color: '#B91C1C' },
  queueRemoveBtn: { alignSelf: 'flex-start', paddingVertical: 6, minHeight: 44, justifyContent: 'center' },
  queueRemoveText: { color: '#B91C1C', fontWeight: '600', fontSize: 12.5 },
})
