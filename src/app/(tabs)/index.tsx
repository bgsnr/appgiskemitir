import { useCallback, useEffect, useState } from 'react'
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useRouter } from 'expo-router'
import tokens from '../../design-tokens.json'
import { ArticleCard } from '../../components/ArticleCard'
import { API_BASE, mobileApi, type ArticleSummary, type DroughtSummary } from '../../lib/api'

const HEADLINE_COUNT = 3

export default function HomeScreen() {
  const router = useRouter()
  const [summary, setSummary] = useState<DroughtSummary | null>(null)
  const [articles, setArticles] = useState<ArticleSummary[]>([])
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async () => {
    try {
      const [data, news] = await Promise.all([mobileApi.getSummary(), mobileApi.getArticles(10)])
      setError(null)
      setSummary(data)
      setArticles(news.items)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal terhubung ke server desa.')
    }
  }, [])

  useEffect(() => {
    let active = true
    Promise.all([mobileApi.getSummary(), mobileApi.getArticles(10)])
      .then(([data, news]) => {
        if (!active) return
        setError(null)
        setSummary(data)
        setArticles(news.items)
      })
      .catch((err) => {
        if (!active) return
        setError(err instanceof Error ? err.message : 'Gagal terhubung ke server desa.')
      })
    return () => {
      active = false
    }
  }, [])

  const pinned = articles.filter((a) => a.pinned)
  const latest = articles.filter((a) => !a.pinned).slice(0, HEADLINE_COUNT)

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true)
            await load()
            setRefreshing(false)
          }}
        />
      }
    >
      <View style={styles.headerCard}>
        <Text style={styles.kicker}>DESA KEMITIR</Text>
        <Text style={styles.title}>{tokens.brand.appName}</Text>
        <Text style={styles.subtitle}>
          Pemantauan kekeringan, sumber air, dan pemetaan partisipatif lapangan.
        </Text>
      </View>

      {error && (
        <View style={styles.errorBox}>
          <Text style={styles.errorTitle}>Koneksi Backend Terputus</Text>
          <Text style={styles.errorText}>{error}</Text>
          <Text style={styles.metaLine}>Target API: {API_BASE}</Text>
        </View>
      )}

      {pinned.length > 0 && <Text style={styles.sectionTitle}>Pengumuman</Text>}
      {pinned.map((a) => (
        <ArticleCard key={a.id} article={a} />
      ))}

      {latest.length > 0 && (
        <View style={styles.sectionRow}>
          <Text style={styles.sectionTitle}>Berita & Informasi Terbaru</Text>
          <Pressable
            accessibilityRole="link"
            style={styles.seeAll}
            onPress={() => router.push('/articles')}
          >
            <Text style={styles.seeAllText}>Lihat semua</Text>
          </Pressable>
        </View>
      )}
      {latest.map((a) => (
        <ArticleCard key={a.id} article={a} compact />
      ))}

      <Text style={styles.sectionTitle}>Status Laporan Desa</Text>
      <Text style={styles.sectionHint}>Jumlah laporan kekeringan warga per tingkat status</Text>
      <View style={styles.statGrid}>
        <View style={styles.statCard}>
          <Text style={styles.statLabel}>Awas</Text>
          <Text style={[styles.statVal, { color: tokens.droughtSeverity.awas }]}>
            {summary?.bySeverity.awas ?? 0}
          </Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statLabel}>Siaga</Text>
          <Text style={[styles.statVal, { color: tokens.droughtSeverity.siaga }]}>
            {summary?.bySeverity.siaga ?? 0}
          </Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statLabel}>Waspada</Text>
          <Text style={[styles.statVal, { color: tokens.droughtSeverity.waspada }]}>
            {summary?.bySeverity.waspada ?? 0}
          </Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statLabel}>Normal</Text>
          <Text style={[styles.statVal, { color: tokens.droughtSeverity.normal }]}>
            {summary?.bySeverity.normal ?? 0}
          </Text>
        </View>
      </View>

      <Text style={styles.sectionTitle}>Menu Lapangan</Text>
      <View style={styles.actionStack}>
        <Pressable style={styles.primaryAction} onPress={() => router.push('/map')}>
          <Text style={styles.primaryActionTitle}>Buka Peta Risiko 3D</Text>
          <Text style={styles.primaryActionSub}>
            Lihat ancaman kekeringan, batas dusun, dan sebaran sumber air
          </Text>
        </Pressable>

        <Pressable style={styles.actionCard} onPress={() => router.push('/report')}>
          <Text style={styles.actionTitle}>Laporkan Kondisi / Pemetaan Partisipatif</Text>
          <Text style={styles.actionSub}>
            Ambil GPS otomatis, foto lokasi, dan kirim ke database desa
          </Text>
        </Pressable>

        <Pressable style={styles.actionCard} onPress={() => router.push('/water')}>
          <Text style={styles.actionTitle}>Cari Sumber Air Terdekat</Text>
          <Text style={styles.actionSub}>Lihat detail kondisi sumber air dan rute navigasi</Text>
        </Pressable>
      </View>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: tokens.brand.background },
  content: { padding: 16, gap: 14 },
  headerCard: {
    backgroundColor: tokens.brand.surface,
    borderWidth: 1,
    borderColor: tokens.brand.border,
    borderRadius: 8,
    padding: 16,
  },
  kicker: {
    fontSize: 11,
    fontWeight: '700',
    color: tokens.brand.primary,
    letterSpacing: 0.8,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: tokens.brand.textPrimary,
    marginTop: 4,
  },
  subtitle: { fontSize: 13, color: tokens.brand.textSecondary, marginTop: 4, lineHeight: 18 },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    color: tokens.brand.textSecondary,
    marginTop: 4,
  },
  sectionHint: { fontSize: 12, color: tokens.brand.textSecondary, marginTop: -10 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  seeAll: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  seeAllText: { color: tokens.brand.primary, fontWeight: '700', fontSize: 13 },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  statCard: {
    width: '48%',
    backgroundColor: tokens.brand.surface,
    borderWidth: 1,
    borderColor: tokens.brand.border,
    borderRadius: 8,
    padding: 12,
  },
  statLabel: { fontSize: 12, color: tokens.brand.textSecondary },
  statVal: { fontSize: 24, fontWeight: '700', marginTop: 4 },
  actionStack: { gap: 10 },
  primaryAction: {
    backgroundColor: tokens.brand.primary,
    borderRadius: 8,
    padding: 14,
  },
  primaryActionTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  primaryActionSub: { color: tokens.brand.primaryLight, fontSize: 12.5, marginTop: 3 },
  actionCard: {
    backgroundColor: tokens.brand.surface,
    borderWidth: 1,
    borderColor: tokens.brand.border,
    borderRadius: 8,
    padding: 14,
  },
  actionTitle: { color: tokens.brand.textPrimary, fontSize: 14, fontWeight: '600' },
  actionSub: { color: tokens.brand.textSecondary, fontSize: 12, marginTop: 3 },
  errorBox: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 8,
    padding: 12,
  },
  errorTitle: { color: '#B91C1C', fontWeight: '700', fontSize: 13 },
  errorText: { color: '#991B1B', fontSize: 12.5, marginTop: 2 },
  metaLine: { color: '#64748B', fontSize: 11, marginTop: 4 },
})
