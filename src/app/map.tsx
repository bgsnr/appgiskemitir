import { useEffect, useMemo, useRef, useState, type ComponentType, type Ref } from 'react'
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { WebView as RawWebView } from 'react-native-webview'
import tokens from '../design-tokens.json'
import {
  API_BASE,
  MAPBOX_TOKEN,
  mobileApi,
  type MapConfig,
  type SpatialLayer,
} from '../lib/api'

interface WebViewHandle {
  injectJavaScript: (script: string) => void
}

const MapWebView = RawWebView as unknown as ComponentType<{
  ref?: Ref<WebViewHandle | null>
  source: { html: string; baseUrl?: string }
  style?: StyleProp<ViewStyle>
  originWhitelist?: string[]
  javaScriptEnabled?: boolean
  domStorageEnabled?: boolean
}>

function buildMapHtml(params: {
  token: string
  apiBase: string
  mapConfig: MapConfig
  layers: SpatialLayer[]
}): string {
  const payload = JSON.stringify({
    token: params.token,
    apiBase: params.apiBase,
    camera: params.mapConfig.camera,
    terrain: params.mapConfig.terrain,
    basemaps: params.mapConfig.basemaps,
    layers: params.layers,
    colors: {
      brand: tokens.brand.primary,
      drought: tokens.droughtSeverity,
      hazard: tokens.hazardClass,
    },
  })

  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
  <link href="https://api.mapbox.com/mapbox-gl-js/v3.12.0/mapbox-gl.css" rel="stylesheet" />
  <script src="https://api.mapbox.com/mapbox-gl-js/v3.12.0/mapbox-gl.js"></script>
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    const CFG = ${payload};
    mapboxgl.accessToken = CFG.token;
    let is3D = Boolean(CFG.terrain.enabled);
    let visibleMap = { observations: true };
    for (const l of CFG.layers) visibleMap[l.slug] = true;

    const defaultStyle = (CFG.basemaps.find(b => b.isDefault) || CFG.basemaps[0] || {}).styleUrl
      || 'mapbox://styles/mapbox/satellite-streets-v12';

    const map = new mapboxgl.Map({
      container: 'map',
      style: defaultStyle,
      center: CFG.camera.center,
      zoom: CFG.camera.zoom,
      pitch: is3D ? CFG.camera.pitch : 0,
      bearing: CFG.camera.bearing,
      antialias: true
    });

    map.addControl(new mapboxgl.NavigationControl({ visualizePitch: true }), 'bottom-left');
    map.addControl(new mapboxgl.GeolocateControl({ trackUserLocation: true }), 'bottom-left');

    function syncLayers() {
      if (is3D && CFG.terrain.enabled && CFG.terrain.url) {
        if (!map.getSource('kemitir-dem')) {
          map.addSource('kemitir-dem', {
            type: 'raster-dem',
            url: CFG.terrain.url,
            tileSize: CFG.terrain.tileSize || 512,
            maxzoom: 14
          });
        }
        map.setTerrain({ source: 'kemitir-dem', exaggeration: CFG.terrain.exaggeration || 1.4 });
      } else {
        map.setTerrain(null);
      }

      for (const l of CFG.layers) {
        if (!l.tileUrlTemplate) continue;
        const srcId = 'src-' + l.slug;
        if (!map.getSource(srcId)) {
          map.addSource(srcId, {
            type: 'vector',
            tiles: [CFG.apiBase + l.tileUrlTemplate],
            minzoom: l.minZoom || 0,
            maxzoom: l.maxZoom || 18
          });
        }
        const vis = visibleMap[l.slug] ? 'visible' : 'none';
        const fillId = 'lyr-' + l.slug + '-fill';
        const lineId = 'lyr-' + l.slug + '-line';
        if (!map.getLayer(fillId)) {
          map.addLayer({
            id: fillId,
            type: 'fill',
            source: srcId,
            'source-layer': l.slug,
            layout: { visibility: vis },
            paint: {
              'fill-opacity': 0.45,
              'fill-color': [
                'match',
                ['coalesce', ['get', 'status_kekeringan'], ['get', 'kelas'], ''],
                'awas', CFG.colors.drought.awas,
                'tinggi', CFG.colors.hazard.tinggi,
                'siaga', CFG.colors.drought.siaga,
                'sedang', CFG.colors.hazard.sedang,
                'waspada', CFG.colors.drought.waspada,
                'rendah', CFG.colors.hazard.rendah,
                'normal', CFG.colors.drought.normal,
                CFG.colors.brand
              ]
            }
          });
        } else {
          map.setLayoutProperty(fillId, 'visibility', vis);
        }
        if (!map.getLayer(lineId)) {
          map.addLayer({
            id: lineId,
            type: 'line',
            source: srcId,
            'source-layer': l.slug,
            layout: { visibility: vis },
            paint: { 'line-color': '#0F172A', 'line-width': 1.5 }
          });
        } else {
          map.setLayoutProperty(lineId, 'visibility', vis);
        }
      }

      if (!map.getSource('src-observations')) {
        map.addSource('src-observations', {
          type: 'vector',
          tiles: [CFG.apiBase + '/api/v1/tiles/observations/{z}/{x}/{y}.mvt']
        });
      }
      const obsVis = visibleMap.observations ? 'visible' : 'none';
      if (!map.getLayer('lyr-observations-pt')) {
        map.addLayer({
          id: 'lyr-observations-pt',
          type: 'circle',
          source: 'src-observations',
          'source-layer': 'observations',
          layout: { visibility: obsVis },
          paint: {
            'circle-radius': 7,
            'circle-stroke-color': '#FFFFFF',
            'circle-stroke-width': 1.5,
            'circle-color': [
              'match', ['get', 'severity'],
              'awas', CFG.colors.drought.awas,
              'siaga', CFG.colors.drought.siaga,
              'waspada', CFG.colors.drought.waspada,
              'normal', CFG.colors.drought.normal,
              CFG.colors.brand
            ]
          }
        });
      } else {
        map.setLayoutProperty('lyr-observations-pt', 'visibility', obsVis);
      }
    }

    map.on('style.load', syncLayers);

    window.__kemitirCmd = function(cmd) {
      if (cmd.type === 'toggle3d') {
        is3D = cmd.value;
        syncLayers();
        map.easeTo({ pitch: is3D ? (CFG.camera.pitch || 45) : 0, duration: 400 });
      } else if (cmd.type === 'basemap' && cmd.styleUrl) {
        map.setStyle(cmd.styleUrl);
      } else if (cmd.type === 'layers') {
        visibleMap = cmd.visibleMap;
        syncLayers();
      }
    };
  </script>
</body>
</html>`
}

export default function MapScreen() {
  const webRef = useRef<WebViewHandle | null>(null)
  const [mapConfig, setMapConfig] = useState<MapConfig | null>(null)
  const [layers, setLayers] = useState<SpatialLayer[]>([])
  const [visibleMap, setVisibleMap] = useState<Record<string, boolean>>({ observations: true })
  const [is3D, setIs3D] = useState(true)
  const [basemapIndex, setBasemapIndex] = useState(0)
  const [showPanel, setShowPanel] = useState(false)

  useEffect(() => {
    Promise.all([mobileApi.getMapConfig(), mobileApi.getLayers()])
      .then(([cfg, layerRes]) => {
        setMapConfig(cfg)
        setLayers(layerRes.items)
        setIs3D(cfg.terrain.enabled)
        const nextVis: Record<string, boolean> = { observations: true }
        for (const l of layerRes.items) nextVis[l.slug] = true
        setVisibleMap(nextVis)
      })
      .catch(() => {
        setMapConfig({
          camera: { center: [110.281, -7.225], zoom: 14, pitch: 45, bearing: 0 },
          terrain: {
            enabled: true,
            mode: 'external_dem',
            type: 'raster-dem',
            url: 'mapbox://mapbox.mapbox-terrain-dem-v1',
            encoding: 'mapbox',
            tileSize: 512,
            exaggeration: 1.4,
          },
          orthophoto: { enabled: false, pmtilesUrl: null, opacity: 1 },
          basemaps: [
            {
              id: 'satellite-streets',
              name: 'Satelit & Jalan',
              styleUrl: 'mapbox://styles/mapbox/satellite-streets-v12',
              isDefault: true,
            },
            {
              id: 'outdoors',
              name: 'Topografi',
              styleUrl: 'mapbox://styles/mapbox/outdoors-v12',
              isDefault: false,
            },
          ],
          overlayPresets: [],
        })
      })
  }, [])

  const hasValidToken = Boolean(
    MAPBOX_TOKEN && MAPBOX_TOKEN.startsWith('pk.') && !MAPBOX_TOKEN.includes('ganti_dengan')
  )

  const html = useMemo(() => {
    if (!mapConfig || !hasValidToken) return ''
    return buildMapHtml({ token: MAPBOX_TOKEN, apiBase: API_BASE, mapConfig, layers })
  }, [mapConfig, layers, hasValidToken])

  const sendCmd = (cmd: Record<string, unknown>) => {
    webRef.current?.injectJavaScript(
      `window.__kemitirCmd && window.__kemitirCmd(${JSON.stringify(cmd)}); true;`
    )
  }

  if (!hasValidToken) {
    return (
      <SafeAreaView style={styles.emptyWrap}>
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>Token Mapbox Belum Diisi</Text>
          <Text style={styles.emptyText}>
            Isi EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN di file .env dengan Public Token (pk.eyJ1...) dari
            dashboard Mapbox Anda (tanpa perlu kartu kredit).
          </Text>
        </View>
      </SafeAreaView>
    )
  }

  if (!mapConfig) {
    return (
      <SafeAreaView style={styles.emptyWrap}>
        <Text style={styles.emptyText}>Memuat peta 3D Desa Kemitir...</Text>
      </SafeAreaView>
    )
  }

  const activeBasemap = mapConfig.basemaps[basemapIndex] ?? mapConfig.basemaps[0]

  return (
    <View style={styles.container}>
      <MapWebView
        ref={webRef}
        source={{ html, baseUrl: API_BASE }}
        style={styles.map}
        originWhitelist={['*']}
        javaScriptEnabled
        domStorageEnabled
      />

      <SafeAreaView pointerEvents="box-none" style={styles.overlayTop}>
        <View style={styles.toolbar}>
          <Pressable
            style={[styles.chip, is3D && styles.chipActive]}
            onPress={() => {
              const next = !is3D
              setIs3D(next)
              sendCmd({ type: 'toggle3d', value: next })
            }}
          >
            <Text style={[styles.chipText, is3D && styles.chipTextActive]}>
              {is3D ? '3D Aktif' : '2D'}
            </Text>
          </Pressable>

          <Pressable
            style={styles.chip}
            onPress={() => {
              const nextIdx = (basemapIndex + 1) % Math.max(1, mapConfig.basemaps.length)
              setBasemapIndex(nextIdx)
              const nextBm = mapConfig.basemaps[nextIdx]
              if (nextBm?.styleUrl) sendCmd({ type: 'basemap', styleUrl: nextBm.styleUrl })
            }}
          >
            <Text style={styles.chipText}>{activeBasemap?.name ?? 'Basemap'}</Text>
          </Pressable>

          <Pressable
            style={[styles.chip, showPanel && styles.chipActive]}
            onPress={() => setShowPanel((v) => !v)}
          >
            <Text style={[styles.chipText, showPanel && styles.chipTextActive]}>Layer</Text>
          </Pressable>
        </View>

        {showPanel && (
          <View style={styles.layerSheet}>
            <Text style={styles.sheetTitle}>Multi-Layer Overlay</Text>
            {[...layers, { slug: 'observations', name: 'Titik Observasi & Laporan' }].map((l) => {
              const on = Boolean(visibleMap[l.slug])
              return (
                <Pressable
                  key={l.slug}
                  style={styles.layerRow}
                  onPress={() => {
                    const next = { ...visibleMap, [l.slug]: !on }
                    setVisibleMap(next)
                    sendCmd({ type: 'layers', visibleMap: next })
                  }}
                >
                  <View style={[styles.checkBox, on && styles.checkBoxOn]} />
                  <Text style={styles.layerName}>{l.name}</Text>
                </Pressable>
              )
            })}
          </View>
        )}
      </SafeAreaView>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  map: { flex: 1 },
  overlayTop: { position: 'absolute', top: 0, left: 12, right: 12 },
  toolbar: { flexDirection: 'row', gap: 8, marginTop: 8 },
  chip: {
    backgroundColor: 'rgba(255,255,255,0.94)',
    borderWidth: 1,
    borderColor: tokens.brand.border,
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  chipActive: { backgroundColor: tokens.brand.primary, borderColor: tokens.brand.primary },
  chipText: { fontSize: 12.5, fontWeight: '600', color: tokens.brand.textPrimary },
  chipTextActive: { color: '#FFFFFF' },
  layerSheet: {
    marginTop: 8,
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderWidth: 1,
    borderColor: tokens.brand.border,
    borderRadius: 8,
    padding: 12,
    gap: 8,
  },
  sheetTitle: { fontSize: 12, fontWeight: '700', color: tokens.brand.textSecondary },
  layerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  checkBox: {
    width: 16,
    height: 16,
    borderRadius: 3,
    borderWidth: 1.5,
    borderColor: tokens.brand.border,
  },
  checkBoxOn: { backgroundColor: tokens.brand.primary, borderColor: tokens.brand.primary },
  layerName: { fontSize: 13, color: tokens.brand.textPrimary, flex: 1 },
  emptyWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    backgroundColor: tokens.brand.background,
  },
  emptyCard: {
    backgroundColor: tokens.brand.surface,
    borderWidth: 1,
    borderColor: tokens.brand.border,
    borderRadius: 8,
    padding: 16,
  },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: tokens.brand.textPrimary, marginBottom: 6 },
  emptyText: { fontSize: 13, color: tokens.brand.textSecondary, lineHeight: 19 },
})
