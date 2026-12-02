import { StyleSheet, Text, View } from 'react-native'
import tokens from '../design-tokens.json'

/**
 * Penampil Markdown sederhana untuk isi artikel: `## subjudul`, `- poin`, `**tebal**`, paragraf.
 * shortcut: tanpa tautan/gambar/tabel/daftar bernomor; pasang library Markdown bila editor admin
 * nanti memakai format yang lebih kaya.
 */
export function MarkdownText({ source }: { source: string }) {
  const blocks = source.replace(/\r\n/g, '\n').split(/\n{2,}/)
  return (
    <View style={styles.wrap}>
      {blocks.map((block, i) => {
        const lines = block.split('\n').filter((l) => l.trim())
        if (lines.length === 0) return null
        if (lines.length === 1 && lines[0].startsWith('## ')) {
          return (
            <Text key={i} style={styles.heading} accessibilityRole="header">
              {lines[0].slice(3)}
            </Text>
          )
        }
        if (lines.every((l) => l.startsWith('- '))) {
          return (
            <View key={i} style={styles.list}>
              {lines.map((l, j) => (
                <View key={j} style={styles.listItem}>
                  <Text style={styles.bullet}>•</Text>
                  <Text style={[styles.paragraph, styles.flex]}>{inline(l.slice(2))}</Text>
                </View>
              ))}
            </View>
          )
        }
        return (
          <Text key={i} style={styles.paragraph}>
            {inline(lines.join(' '))}
          </Text>
        )
      })}
    </View>
  )
}

/** `**tebal**` → teks tebal; selain itu teks biasa. */
function inline(text: string) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') && part.length > 4 ? (
      <Text key={i} style={styles.bold}>
        {part.slice(2, -2)}
      </Text>
    ) : (
      part
    )
  )
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  heading: { fontSize: 16, fontWeight: '700', color: tokens.brand.textPrimary, marginTop: 4 },
  paragraph: { fontSize: 14.5, lineHeight: 22, color: tokens.brand.textPrimary },
  bold: { fontWeight: '700' },
  list: { gap: 6 },
  listItem: { flexDirection: 'row', gap: 8 },
  bullet: { fontSize: 14.5, lineHeight: 22, color: tokens.brand.primary },
  flex: { flex: 1 },
})
