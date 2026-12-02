import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text } from 'react-native'
import tokens from '../design-tokens.json'
import { ArticleCard } from '../components/ArticleCard'
import { mobileApi, type ArticleSummary } from '../lib/api'

/** Daftar semua artikel, berita & pengumuman terbit; dibuka dari "Lihat semua" di Beranda. */
export default function ArticlesScreen() {
  const [articles, setArticles] = useState<ArticleSummary[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(
    () =>
      mobileApi
        .getArticles(50)
        .then((res) => {
          setArticles(res.items)
          setError(null)
        })
        .catch((err) => setError(err instanceof Error ? err.message : 'Artikel gagal dimuat.')),
    []
  )

  useEffect(() => {
    mobileApi
      .getArticles(50)
      .then((res) => setArticles(res.items))
      .catch((err) => setError(err instanceof Error ? err.message : 'Artikel gagal dimuat.'))
  }, [])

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
      {error && <Text style={styles.errorText}>{error}</Text>}
      {!articles && !error && <ActivityIndicator color={tokens.brand.primary} />}
      {articles?.length === 0 && <Text style={styles.empty}>Belum ada artikel.</Text>}
      {articles?.map((a) => <ArticleCard key={a.id} article={a} compact />)}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: tokens.brand.background },
  content: { padding: 16, gap: 12 },
  errorText: { color: '#B91C1C', fontSize: 13 },
  empty: { fontSize: 13.5, color: tokens.brand.textSecondary, textAlign: 'center' },
})
