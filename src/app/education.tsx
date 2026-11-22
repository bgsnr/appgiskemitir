import { ScrollView, StyleSheet, Text, View } from 'react-native'
import tokens from '../design-tokens.json'

export default function EducationScreen() {
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <Text style={styles.title}>Arti Status Kekeringan</Text>
        <Text style={styles.item}>
          <Text style={[styles.bold, { color: tokens.droughtSeverity.normal }]}>Normal: </Text>
          Ketersediaan air sumur dan irigasi mencukupi.
        </Text>
        <Text style={styles.item}>
          <Text style={[styles.bold, { color: tokens.droughtSeverity.waspada }]}>Waspada: </Text>
          Debit mata air mulai turun; mulai hemat air harian.
        </Text>
        <Text style={styles.item}>
          <Text style={[styles.bold, { color: tokens.droughtSeverity.siaga }]}>Siaga: </Text>
          Sebagian sumur warga kering; atur jadwal distribusi air bersih.
        </Text>
        <Text style={styles.item}>
          <Text style={[styles.bold, { color: tokens.droughtSeverity.awas }]}>Awas: </Text>
          Krisis air bersih meluas; prioritas utama dropping air desa.
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Cara Melapor dari Lapangan</Text>
        <Text style={styles.item}>1. Masuk menggunakan akun di menu Profil.</Text>
        <Text style={styles.item}>2. Buka menu Lapor, tekan Ambil GPS Otomatis & Ambil Foto.</Text>
        <Text style={styles.item}>
          3. Kirim laporan — Admin desa memvalidasi dan menampilkannya di WebGIS.
        </Text>
      </View>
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
    padding: 16,
    gap: 8,
  },
  title: { fontSize: 15, fontWeight: '700', color: tokens.brand.textPrimary },
  item: { fontSize: 13.5, color: tokens.brand.textPrimary, lineHeight: 20 },
  bold: { fontWeight: '700' },
})
