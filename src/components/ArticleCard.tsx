import { Image, Pressable, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import tokens from '../design-tokens.json'
import { storageUrl, type ArticleSummary } from '../lib/api'

/** Tanggal terbit dalam format Indonesia, mis. "1 Desember 2026". */
export function formatArticleDate(iso: string | null): string {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
}

/** Headline artikel: sampul, kategori, judul, ringkasan; ditekan → halaman baca penuh. */
export function ArticleCard({ article, compact = false }: { article: ArticleSummary; compact?: boolean }) {
  const router = useRouter()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Membuka artikel lengkap"
      style={({ pressed }) => [styles.card, compact && styles.cardCompact, pressed && styles.pressed]}
      onPress={() => router.push({ pathname: '/article/[slug]', params: { slug: article.slug } })}
    >
      {article.coverKey && (
        <Image
          source={{ uri: storageUrl(article.coverKey) }}
          style={compact ? styles.thumb : styles.cover}
          accessibilityIgnoresInvertColors
        />
      )}
      <View style={styles.body}>
        <View style={styles.metaRow}>
          <Text style={[styles.badge, article.pinned && styles.badgePinned]}>
            {article.pinned ? 'PENGUMUMAN' : article.kategori.toUpperCase()}
          </Text>
          <Text style={styles.date}>{formatArticleDate(article.publishedAt)}</Text>
        </View>
        <Text style={styles.title} numberOfLines={compact ? 3 : 2}>
          {article.judul}
        </Text>
        {!compact && (
          <Text style={styles.summary} numberOfLines={2}>
            {article.ringkasan}
          </Text>
        )}
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: tokens.brand.surface,
    borderWidth: 1,
    borderColor: tokens.brand.border,
    borderRadius: 8,
    overflow: 'hidden',
  },
  cardCompact: { flexDirection: 'row', minHeight: 88 },
  pressed: { opacity: 0.85 },
  cover: { width: '100%', aspectRatio: 16 / 9, backgroundColor: tokens.brand.primaryLight },
  thumb: { width: 112, alignSelf: 'stretch', backgroundColor: tokens.brand.primaryLight },
  body: { flex: 1, padding: 12, gap: 4 },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  badge: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.6,
    color: tokens.brand.primary,
  },
  badgePinned: { color: '#B45309' },
  date: { fontSize: 11.5, color: tokens.brand.textSecondary },
  title: { fontSize: 15, fontWeight: '700', color: tokens.brand.textPrimary, lineHeight: 20 },
  summary: { fontSize: 12.5, color: tokens.brand.textSecondary, lineHeight: 18 },
})
