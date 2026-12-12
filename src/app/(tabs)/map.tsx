import { useEffect, useRef, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import * as Location from 'expo-location'
import Mapbox from '@rnmapbox/maps'
import tokens from '../../design-tokens.json'
import {
  API_BASE,
  MAPBOX_TOKEN,
  mobileApi,
  type BasemapId,
  type MapConfig,
  type SpatialLayer,
} from '../../lib/api'

/** Style Mapbox untuk tiap jenis basemap dari /map-config (web memetakan id yang sama ke Esri/Carto). */
const MAPBOX_STYLES: Record<BasemapId, string> = {
  'satellite-streets': 'mapbox://styles/mapbox/satellite-streets-v12',
  outdoors: 'mapbox://styles/mapbox/outdoors-v12',
  streets: 'mapbox://styles/mapbox/streets-v12',
}

/** DEM terrain 3D app; backend hanya mengatur nyala/mati & skala (web memakai AWS Terrarium). */
const MAPBOX_TERRAIN_DEM = 'mapbox://mapbox.mapbox-terrain-dem-v1'

const HAS_VALID_TOKEN = Boolean(
  MAPBOX_TOKEN && MAPBOX_TOKEN.startsWith('pk.') && !MAPBOX_TOKEN.includes('ganti_dengan')
)

if (HAS_VALID_TOKEN) {
  void Mapbox.setAccessToken(MAPBOX_TOKEN)
}

interface InspectedFeature {
  layerName: string
  properties: Record<string, unknown>
}

export default function MapScreen() {
  const cameraRef = useRef<Mapbox.Camera>(null)
  const [mapConfig, setMapConfig] = useState<MapConfig | null>(null)
  const [layers, setLayers] = useState<SpatialLayer[]>([])
  const [visibleMap, setVisibleMap] = useState<Record<string, boolean>>({
    laporan: true,
    'sumber-air': true,
  })
  const [showDetail, setShowDetail] = useState(false)
  const [is3D, setIs3D] = useState(true)
  const [basemapIndex, setBasemapIndex] = useState(0)
  const [showPanel, setShowPanel] = useState(false)
  const [hasLocationPerm, setHasLocationPerm] = useState(false)
  const [selectedFeature, setSelectedFeature] = useState<InspectedFeature | null>(null)

  useEffect(() => {
    let active = true

    Location.getForegroundPermissionsAsync()
      .then((perm) => {
        if (active && perm.status === 'granted') setHasLocationPerm(true)
      })
      .catch(() => {})

    Promise.all([mobileApi.getMapConfig(), mobileApi.getLayers()])
      .then(([cfg, layerRes]) => {
        if (!active) return
        setMapConfig(cfg)
        setBasemapIndex(Math.max(0, cfg.basemaps.findIndex((b) => b.isDefault)))
        setLayers(layerRes.items)
        setIs3D(cfg.terrain.enabled)
        const nextVis: Record<string, boolean> = { laporan: true, 'sumber-air': true }
        for (const l of layerRes.items) {
          nextVis[l.slug] = l.slug === 'batas-desa-kemitir' || l.slug === 'batas-dusun-kemitir'
        }
        setVisibleMap(nextVis)
      })
      .catch(() => {
        if (!active) return
        setMapConfig({
          camera: { center: [110.281, -7.225], zoom: 14, pitch: 45, bearing: 0 },
          terrain: { enabled: true, mode: 'external_dem', exaggeration: 1.4 },
          basemaps: [
            { id: 'satellite-streets', name: 'Satelit & Nama Desa', isDefault: true },
            { id: 'outdoors', name: 'Lereng & Topografi', isDefault: false },
            { id: 'streets', name: 'Peta Jalan Desa', isDefault: false },
          ],
          overlayPresets: [],
        })
      })

    return () => {
      active = false
    }
  }, [])

  if (!HAS_VALID_TOKEN) {
    return (
      <SafeAreaView style={styles.emptyWrap}>
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>Token Mapbox Belum Diisi</Text>
          <Text style={styles.emptyText}>
            Isi EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN di file .env dengan Public Token (pk.eyJ1...) dari
            dashboard Mapbox Anda.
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
  // id tak dikenal (backend lama) jatuh ke satelit, bukan crash di .includes di bawah
  const activeStyleUrl =
    MAPBOX_STYLES[activeBasemap?.id ?? 'satellite-streets'] ?? MAPBOX_STYLES['satellite-streets']
  const resolveTileUrl = (tpl: string) =>
    tpl.startsWith('http://') || tpl.startsWith('https://') ? tpl : `${API_BASE}${tpl}`

  const handleToggle3D = () => {
    const next = !is3D
    setIs3D(next)
    cameraRef.current?.setCamera({
      pitch: next ? mapConfig.camera.pitch || 45 : 0,
      animationDuration: 400,
      animationMode: 'easeTo',
    })
  }

  // Komponen rumus risiko selain hasil akhirnya dilipat ke "Detail analisis" agar daftar ringkas
  const isAnalysisDetail = (l: SpatialLayer) =>
    Boolean(l.analysisRole) && l.analysisRole !== 'risiko'
  const mainLayers = layers.filter((l) => !isAnalysisDetail(l))
  const detailLayers = layers.filter(isAnalysisDetail)

  const renderLayerRow = (l: { slug: string; name: string }) => {
    const on = Boolean(visibleMap[l.slug])
    return (
      <Pressable
        key={l.slug}
        style={styles.layerRow}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: on }}
        onPress={() => {
          setVisibleMap((prev) => ({ ...prev, [l.slug]: !on }))
        }}
      >
        <View style={[styles.checkBox, on && styles.checkBoxOn]} />
        <Text style={styles.layerName}>{l.name}</Text>
      </Pressable>
    )
  }

  const handleFeaturePress = (
    layerName: string,
    event: { features: GeoJSON.Feature[] }
  ) => {
    const first = event.features[0]
    if (!first?.properties) return
    setSelectedFeature({
      layerName,
      properties: first.properties as Record<string, unknown>,
    })
  }

  return (
    <View style={styles.container}>
      <Mapbox.MapView
        style={styles.map}
        styleURL={activeStyleUrl}
        pitchEnabled
        rotateEnabled
        compassEnabled
        scaleBarEnabled
        scaleBarUnits="metric"
        onPress={() => setSelectedFeature(null)}
      >
        <Mapbox.Camera
          ref={cameraRef}
          defaultSettings={{
            centerCoordinate: mapConfig.camera.center,
            zoomLevel: mapConfig.camera.zoom,
            pitch: mapConfig.terrain.enabled ? mapConfig.camera.pitch : 0,
            heading: mapConfig.camera.bearing,
          }}
        />

        {hasLocationPerm && (
          <Mapbox.LocationPuck
            puckBearingEnabled
            puckBearing="heading"
            pulsing={{ isEnabled: true }}
          />
        )}

        {is3D && mapConfig.terrain.enabled && (
          <Mapbox.RasterDemSource
            id="kemitir-dem"
            url={MAPBOX_TERRAIN_DEM}
            tileSize={512}
            maxZoomLevel={14}
          >
            <Mapbox.Terrain
              sourceID="kemitir-dem"
              style={{ exaggeration: mapConfig.terrain.exaggeration || 1.4 }}
            />
          </Mapbox.RasterDemSource>
        )}

        {/* Fallback citra satelit Esri jika akun Mapbox masih berstatus Usage-limited pada mapbox.satellite */}
        {activeStyleUrl.includes('satellite') && (
          <Mapbox.RasterSource
            id="src-sat-fallback"
            tileUrlTemplates={[
              'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
            ]}
            maxZoomLevel={18}
            tileSize={256}
          >
            <Mapbox.RasterLayer id="lyr-sat-fallback" layerIndex={1} style={{ rasterOpacity: 1 }} />
          </Mapbox.RasterSource>
        )}

        {layers.map((l) => {
          const visibility = visibleMap[l.slug] ? 'visible' : 'none'
          const isPointLayer = l.geometryType === 'Point'
          const isCapacity = /kapasitas/i.test(l.slug)
          // Batas wilayah (styleConfig.outlineOnly): garis + isian tipis opsional per labelProp
          const style = l.styleConfig ?? {}
          const isOutlineOnly = style.outlineOnly === true
          const dash = style.strokeDasharray
          const fillPairs =
            typeof style.labelProp === 'string' && typeof style.fillColors === 'object'
              ? Object.entries((style.fillColors ?? {}) as Record<string, unknown>).filter(
                  (e): e is [string, string] => typeof e[1] === 'string'
                )
              : []
          return (
            <Mapbox.VectorSource
              key={l.slug}
              id={`src-${l.slug}`}
              tileUrlTemplates={[resolveTileUrl(l.tileUrlTemplate)]}
              minZoomLevel={l.minZoom || 0}
              maxZoomLevel={Math.min(l.maxZoom || 14, 14)}
              onPress={(e) => handleFeaturePress(l.name, e)}
            >
              {isPointLayer ? (
                <Mapbox.CircleLayer
                  id={`lyr-${l.slug}-pt`}
                  sourceLayerID={l.slug}
                  style={{
                    visibility,
                    circleRadius: 6.5,
                    circleStrokeWidth: 2,
                    circleStrokeColor: '#FFFFFF',
                    circleColor: tokens.brand.primary,
                  }}
                />
              ) : isOutlineOnly ? (
                <>
                  {fillPairs.length > 0 && (
                    <Mapbox.FillLayer
                      id={`lyr-${l.slug}-fill`}
                      sourceLayerID={l.slug}
                      style={{
                        visibility,
                        fillOpacity: 0.4,
                        fillColor: [
                          'match',
                          ['get', style.labelProp as string],
                          ...fillPairs.flat(),
                          'rgba(0,0,0,0)',
                        ],
                      }}
                    />
                  )}
                  <Mapbox.LineLayer
                    id={`lyr-${l.slug}-line`}
                    sourceLayerID={l.slug}
                    style={{
                      visibility,
                      lineColor:
                        typeof style.strokeColor === 'string' ? style.strokeColor : '#0F172A',
                      lineWidth: typeof style.strokeWidth === 'number' ? style.strokeWidth : 2,
                      ...(Array.isArray(dash) && dash.every((n) => typeof n === 'number')
                        ? { lineDasharray: dash as number[] }
                        : {}),
                    }}
                  />
                </>
              ) : (
                <>
                  <Mapbox.FillLayer
                    id={`lyr-${l.slug}-fill`}
                    sourceLayerID={l.slug}
                    style={{
                      visibility,
                      fillOpacity: l.defaultOpacity || 0.45,
                      fillColor: isCapacity
                        ? [
                            'match',
                            [
                              'downcase',
                              ['to-string', ['coalesce', ['get', 'kelas'], ['get', 'Kelas'], '']],
                            ],
                            'tinggi',
                            '#0D9488',
                            'sedang',
                            tokens.hazardClass.sedang,
                            'rendah',
                            tokens.hazardClass.tinggi,
                            '#64748B',
                          ]
                        : [
                            'match',
                            [
                              'downcase',
                              [
                                'to-string',
                                [
                                  'coalesce',
                                  ['get', 'status_kekeringan'],
                                  ['get', 'kelas'],
                                  ['get', 'Kelas'],
                                  '',
                                ],
                              ],
                            ],
                            'awas',
                            tokens.droughtSeverity.awas,
                            'tinggi',
                            tokens.hazardClass.tinggi,
                            'siaga',
                            tokens.droughtSeverity.siaga,
                            'sedang',
                            tokens.hazardClass.sedang,
                            'waspada',
                            tokens.droughtSeverity.waspada,
                            'rendah',
                            tokens.hazardClass.rendah,
                            'normal',
                            tokens.droughtSeverity.normal,
                            tokens.brand.primary,
                          ],
                    }}
                  />
                  <Mapbox.LineLayer
                    id={`lyr-${l.slug}-line`}
                    sourceLayerID={l.slug}
                    style={{
                      visibility,
                      lineColor: '#0F172A',
                      lineWidth: 1.5,
                    }}
                  />
                </>
              )}
            </Mapbox.VectorSource>
          )
        })}

        <Mapbox.VectorSource
          id="src-sumber-air"
          tileUrlTemplates={[`${API_BASE}/api/v1/tiles/sumber-air/{z}/{x}/{y}.mvt`]}
          minZoomLevel={0}
          maxZoomLevel={14}
          onPress={(e) => handleFeaturePress('Sumber Air Desa', e)}
        >
          <Mapbox.CircleLayer
            id="lyr-sumber-air-pt"
            sourceLayerID="sumber-air"
            style={{
              visibility: visibleMap['sumber-air'] ? 'visible' : 'none',
              circleRadius: 7.5,
              circleStrokeColor: '#FFFFFF',
              circleStrokeWidth: 2,
              circleColor: tokens.waterCondition.baik,
            }}
          />
        </Mapbox.VectorSource>

        <Mapbox.VectorSource
          id="src-laporan"
          tileUrlTemplates={[`${API_BASE}/api/v1/tiles/laporan/{z}/{x}/{y}.mvt`]}
          minZoomLevel={0}
          maxZoomLevel={14}
          onPress={(e) => handleFeaturePress('Laporan Kekeringan Warga', e)}
        >
          <Mapbox.CircleLayer
            id="lyr-laporan-pt"
            sourceLayerID="laporan"
            style={{
              visibility: visibleMap.laporan ? 'visible' : 'none',
              circleRadius: 7,
              circleStrokeColor: '#FFFFFF',
              circleStrokeWidth: 1.5,
              circleColor: [
                'match',
                ['get', 'severity'],
                'awas',
                tokens.droughtSeverity.awas,
                'siaga',
                tokens.droughtSeverity.siaga,
                'waspada',
                tokens.droughtSeverity.waspada,
                'normal',
                tokens.droughtSeverity.normal,
                tokens.brand.primary,
              ],
            }}
          />
        </Mapbox.VectorSource>
      </Mapbox.MapView>

      <SafeAreaView pointerEvents="box-none" style={styles.overlayTop}>
        <View style={styles.toolbar}>
          <Pressable
            style={[styles.chip, is3D && styles.chipActive]}
            onPress={handleToggle3D}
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
            {[
              ...mainLayers,
              { slug: 'sumber-air', name: 'Titik Sumber Air Desa' },
              { slug: 'laporan', name: 'Laporan Kekeringan Warga' },
            ].map(renderLayerRow)}
            {detailLayers.length > 0 && (
              <>
                <Pressable
                  style={styles.layerRow}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: showDetail }}
                  onPress={() => setShowDetail((v) => !v)}
                >
                  <Text style={styles.detailToggle}>
                    {showDetail ? '▾' : '▸'} Detail analisis risiko ({detailLayers.length})
                  </Text>
                </Pressable>
                {showDetail && detailLayers.map(renderLayerRow)}
              </>
            )}
          </View>
        )}
      </SafeAreaView>

      {selectedFeature && (
        <View style={styles.inspectCard}>
          <View style={styles.inspectHeader}>
            <Text style={styles.inspectTitle}>{selectedFeature.layerName}</Text>
            <Pressable onPress={() => setSelectedFeature(null)}>
              <Text style={styles.inspectClose}>Tutup</Text>
            </Pressable>
          </View>
          {Object.entries(selectedFeature.properties)
            .slice(0, 6)
            .map(([k, v]) => (
              <Text key={k} style={styles.inspectLine} numberOfLines={2}>
                <Text style={styles.inspectKey}>{k}: </Text>
                {String(v ?? '-')}
              </Text>
            ))}
        </View>
      )}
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
  detailToggle: { fontSize: 12.5, fontWeight: '600', color: tokens.brand.textSecondary },
  inspectCard: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 16,
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderWidth: 1,
    borderColor: tokens.brand.border,
    borderRadius: 8,
    padding: 12,
    gap: 4,
  },
  inspectHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  inspectTitle: { fontSize: 13, fontWeight: '700', color: tokens.brand.textPrimary },
  inspectClose: { fontSize: 12, fontWeight: '600', color: tokens.brand.primary },
  inspectLine: { fontSize: 12, color: tokens.brand.textSecondary },
  inspectKey: { fontWeight: '600', color: tokens.brand.textPrimary },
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
