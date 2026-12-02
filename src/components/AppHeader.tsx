import { Image, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import tokens from '../design-tokens.json'

/** Header semua menu utama: logo KKNT Desa Kemitir di kiri, nama aplikasi rata kanan. */
export function AppHeader() {
  const insets = useSafeAreaInsets()
  return (
    <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
      <Image
        source={require('../../assets/images/logo-kknt.png')}
        style={styles.logo}
        accessibilityLabel="Logo KKNT Desa Kemitir"
      />
      <Text style={styles.title} accessibilityRole="header" numberOfLines={1}>
        {tokens.brand.appName}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingBottom: 8,
    backgroundColor: '#FFFFFF',
    // Bayangan lembut agar header terpisah dari isi halaman (latar krem)
    boxShadow: '0px 2px 8px rgba(16, 39, 27, 0.14)',
    zIndex: 1,
  },
  logo: { width: 32, height: 32 },
  title: {
    flex: 1,
    textAlign: 'right',
    fontSize: 16,
    fontWeight: '700',
    color: tokens.brand.primary,
  },
})
