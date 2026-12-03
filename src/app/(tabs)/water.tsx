import { useEffect, useState } from 'react'
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import * as Location from 'expo-location'
import tokens from '../../design-tokens.json'
import { haversineMeters, mobileApi, type WaterSourceItem } from '../../lib/api'

const KONDISI_LABEL: Record<string, string> = {
  baik: 'Mengalir Baik',
  berkurang: 'Debit Berkurang',
  kering: 'Kering Saat Kemarau',
  rusak: 'Rusak',
}

export default function WaterSourcesScreen() {
  const [items, setItems] = useState<WaterSourceItem[]>([])
  const [myPos, setMyPos] = useState<{ lat: number; lng: number } | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    mobileApi
      .getWaterSources()
      .then((res) => setItems(res.items))
      .catch((err) => setError(err instanceof Error ? err.message : 'Gagal memuat sumber air.'))

    Location.requestForegroundPermissionsAsync()
      .then((perm) => (perm.status === 'granted' ? Location.getCurrentPositionAsync({}) : null))
      .then((pos) => {
        if (pos) setMyPos({ lat: pos.coords.latitude, lng: pos.coords.longitude })
      })
      .catch(() => undefined)
  }, [])

  const sorted = [...items].sort((a, b) => {
    if (!myPos) return 0
    return (
      haversineMeters(myPos.lat, myPos.lng, a.lat, a.lng) -
      haversineMeters(myPos.lat, myPos.lng, b.lat, b.lng)
    )
  })

  const openRoute = (lat: number, lng: number) => {
    const url = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=walking`
    Linking.openURL(url)
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {error && <Text style={styles.errorText}>{error}</Text>}
      {sorted.map((item) => {
        const dist = myPos ? haversineMeters(myPos.lat, myPos.lng, item.lat, item.lng) : null
        const condKey = item.kondisiTerkini ?? 'baik'
        const condColor =
          tokens.waterCondition[condKey as keyof typeof tokens.waterCondition] ??
          tokens.waterCondition.baik
        return (
          <View key={item.id} style={styles.card}>
            <View style={styles.cardTop}>
              <Text style={styles.cardTitle}>{item.nama}</Text>
              <Text style={[styles.badge, { color: condColor, borderColor: condColor }]}>
                {KONDISI_LABEL[condKey] ?? condKey}
              </Text>
            </View>
            <Text style={styles.meta}>
              {item.jenis.replace(/_/g, ' ')}
              {item.dusunNama ? ` · ${item.dusunNama}` : ''}
              {dist !== null ? ` · ±${dist} m dari Anda` : ''}
            </Text>
            {item.debit !== null ? (
              <Text style={styles.meta}>Debit: {item.debit} L/detik</Text>
            ) : null}
            {item.catatan ? <Text style={styles.notes}>{item.catatan}</Text> : null}
            <Pressable style={styles.routeBtn} onPress={() => openRoute(item.lat, item.lng)}>
              <Text style={styles.routeBtnText}>Rute Menuju Sumber Air</Text>
            </Pressable>
          </View>
        )
      })}
      {sorted.length === 0 && !error && (
        <Text style={styles.meta}>
          Belum ada titik sumber air tercatat di database desa. Data dari survei akan otomatis
          tampil di sini.
        </Text>
      )}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: tokens.brand.background },
  content: { padding: 16, gap: 12 },
  card: {
    backgroundColor: tokens.brand.surface,
    borderWidth: 1,
    borderColor: tokens.brand.border,
    borderRadius: 8,
    padding: 14,
    gap: 6,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  cardTitle: { fontSize: 14.5, fontWeight: '700', color: tokens.brand.textPrimary, flex: 1 },
  badge: {
    fontSize: 11,
    fontWeight: '700',
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  meta: { fontSize: 12, color: tokens.brand.textSecondary },
  notes: { fontSize: 13, color: tokens.brand.textPrimary, lineHeight: 18 },
  routeBtn: {
    marginTop: 6,
    backgroundColor: tokens.brand.primary,
    borderRadius: 6,
    paddingVertical: 9,
    alignItems: 'center',
  },
  routeBtnText: { color: '#FFFFFF', fontWeight: '600', fontSize: 13 },
  errorText: { color: '#B91C1C', fontSize: 13 },
})
