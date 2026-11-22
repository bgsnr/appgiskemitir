import { useEffect } from 'react'
import { Tabs } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import tokens from '../design-tokens.json'

SplashScreen.preventAutoHideAsync()

export default function RootLayout() {
  useEffect(() => {
    SplashScreen.hideAsync()
  }, [])

  return (
    <>
      <StatusBar style="dark" />
      <Tabs
        screenOptions={{
          headerStyle: { backgroundColor: tokens.brand.surface },
          headerTitleStyle: { fontWeight: '700', fontSize: 16, color: tokens.brand.textPrimary },
          headerShadowVisible: true,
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
        <Tabs.Screen name="index" options={{ title: 'Beranda' }} />
        <Tabs.Screen name="map" options={{ title: 'Peta 3D', headerShown: false }} />
        <Tabs.Screen name="water" options={{ title: 'Sumber Air' }} />
        <Tabs.Screen name="report" options={{ title: 'Lapor' }} />
        <Tabs.Screen name="profile" options={{ title: 'Profil' }} />
        <Tabs.Screen
          name="education"
          options={{ title: 'Informasi & Edukasi', href: null }}
        />
      </Tabs>
    </>
  )
}
