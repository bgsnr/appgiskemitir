import { useEffect, useState } from 'react'
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import tokens from '../../design-tokens.json'
import { formatArticleDate } from '../../components/ArticleCard'
import { MarkdownText } from '../../components/MarkdownText'
import { mobileApi, storageUrl, type ArticleDetail } from '../../lib/api'

/** Halaman baca artikel penuh, dibuka dari headline di Beranda atau daftar Semua Artikel. */
export default function ArticleScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>()
  const [article, setArticle] = useState<ArticleDetail | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    mobileApi
      .getArticle(slug)
      .then((res) => active && setArticle(res.article))
      .catch((err) => active && setError(err instanceof Error ? err.message : 'Artikel gagal dimuat.'))
    return () => {
      active = false
    }
  }, [slug])

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>{error}</Text>
      </View>
    )
  }
  if (!article) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={tokens.brand.primary} />
      </View>
    )
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {article.coverKey && (
        <Image source={{ uri: storageUrl(article.coverKey) }} style={styles.cover} accessibilityIgnoresInvertColors />
      )}
      <View style={styles.body}>
        <Text style={styles.meta}>
          {(article.pinned ? 'PENGUMUMAN' : article.kategori.toUpperCase()) + ' · ' + formatArticleDate(article.publishedAt)}
        </Text>
        <Text style={styles.title} accessibilityRole="header">
          {article.judul}
        </Text>
        <Text style={styles.summary}>{article.ringkasan}</Text>
        <View style={styles.divider} />
        <MarkdownText source={article.isi} />
      </View>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: tokens.brand.surface },
  content: { paddingBottom: 32 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: tokens.brand.background,
  },
  errorText: { color: '#B91C1C', fontSize: 14, textAlign: 'center' },
  cover: { width: '100%', aspectRatio: 16 / 9, backgroundColor: tokens.brand.primaryLight },
  body: { padding: 16, gap: 8 },
  meta: { fontSize: 11.5, fontWeight: '700', letterSpacing: 0.5, color: tokens.brand.primary },
  title: { fontSize: 21, fontWeight: '700', lineHeight: 28, color: tokens.brand.textPrimary },
  summary: { fontSize: 14, lineHeight: 21, color: tokens.brand.textSecondary },
  divider: { height: 1, backgroundColor: tokens.brand.border, marginVertical: 8 },
})
