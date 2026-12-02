import type { ColorValue } from 'react-native'
import { Tabs } from 'expo-router'
import { SymbolView, type SymbolViewProps } from 'expo-symbols'
import { AppHeader } from '../../components/AppHeader'
import tokens from '../../design-tokens.json'

/** Ikon tab: Material Symbols di Android, SF Symbols di iOS. */
function tabIcon(name: SymbolViewProps['name']) {
  function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <SymbolView name={name} tintColor={color} size={size} />
  }
  return TabIcon
}

/** Menu utama; hanya tersedia setelah warga masuk (dijaga di src/app/_layout.tsx). */
export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        header: () => <AppHeader />,
        tabBarActiveTintColor: tokens.brand.primary,
        tabBarInactiveTintColor: tokens.brand.textSecondary,
        tabBarStyle: {
          backgroundColor: tokens.brand.surface,
          borderTopColor: tokens.brand.border,
          height: 60,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: 'Beranda', tabBarIcon: tabIcon({ ios: 'house.fill', android: 'home', web: 'home' }) }}
      />
      <Tabs.Screen
        name="map"
        options={{
          title: 'Peta 3D',
          tabBarIcon: tabIcon({ ios: 'map.fill', android: 'map', web: 'map' }),
        }}
      />
      <Tabs.Screen
        name="water"
        options={{
          title: 'Sumber Air',
          tabBarIcon: tabIcon({ ios: 'drop.fill', android: 'water_drop', web: 'water_drop' }),
        }}
      />
      <Tabs.Screen
        name="report"
        options={{
          title: 'Lapor',
          tabBarIcon: tabIcon({ ios: 'mappin.and.ellipse', android: 'add_location_alt', web: 'add_location_alt' }),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profil',
          tabBarIcon: tabIcon({ ios: 'person.crop.circle', android: 'account_circle', web: 'account_circle' }),
        }}
      />
    </Tabs>
  )
}
