This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing code that uses an Expo, EAS, or React Native module, function, option, or config key that is **not already used in this repo** (new import, new function, new option/field, `app.json`/`eas.json` change, SDK upgrade):

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

This repo uses **npm** (`package-lock.json`, no `bun.lock`): use `npm` / `npx`, not bun. For EAS run `npx eas-cli@latest <command>`.

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

Reusing an Expo/React Native API that the repo already calls, the same way (e.g. wrapping `Location.getCurrentPositionAsync` in `try/catch`), does not require re-reading the docs.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `npx eas-cli@latest <command>` (this repo uses npm); substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## Kontrak Proyek Kemitir Tangguh Bencana

- **Backend API:** `${process.env.EXPO_PUBLIC_API_BASE_URL}/api/v1` (repo [`bekemitir`](https://github.com/bgsnr/bekemitir), spesifikasi di `../bekemitir/openapi.json`).
- **Autentikasi Mobile (Bearer + Refresh Token):** Login dengan `clientType: 'mobile'`. Simpan `accessToken` di memori dan `refreshToken` di `expo-secure-store`. Kirim header `Authorization: Bearer <accessToken>`. Saat `401`, rotasi via `POST /api/v1/auth/refresh` dan segera timpa token lama.
- **Peta Mapbox 3D Native (`@rnmapbox/maps` / Mapbox Maps SDK Android v11):** Menggunakan Public Token `EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN` (`pk.`) untuk render peta runtime, dan Secret Downloads Token `RNMAPBOX_MAPS_DOWNLOAD_TOKEN` (`sk.`, scope `DOWNLOADS:READ`) di EAS Environment Variables (visibility `secret`) saat build Gradle. Konfigurasi kamera, nyala/mati & skala terrain 3D (`terrain: { enabled, mode, exaggeration }`), daftar basemap, grup layer, dan preset overlay diambil dari `GET /api/v1/map-config` + `GET /api/v1/layers`. Sumber DEM terrain app (`mapbox://mapbox.mapbox-terrain-dem-v1`) ditetapkan di `MAPBOX_TERRAIN_DEM` (`src/app/(tabs)/map.tsx`), bukan dari backend, karena web memakai DEM AWS Terrarium. Basemap dari backend hanya berisi `id` (`satellite-streets` | `outdoors` | `streets`), `name`, dan `isDefault`; URL style Mapbox tiap `id` ada di `MAPBOX_STYLES` (`src/app/(tabs)/map.tsx`), karena web memetakan `id` yang sama ke MapLibre (Esri/Carto). Jenis basemap baru wajib ditambahkan di backend, web, dan app sekaligus. Layer vektor dimuat sebagai MVT (`/api/v1/tiles/:slug/{z}/{x}/{y}.mvt`).
- **Optimasi Vector Tiles MVT (`maxZoomLevel` 14–15 & `bounds`):** Pada setiap `<VectorSource>` (termasuk layer dinamis `laporan` dan `sumber-air`), wajib atur `minZoomLevel` dan `maxZoomLevel` ke `14` (maks `15` bila presisi persil) agar Mapbox SDK melakukan *client-side overzooming* hingga zoom tinggi tanpa menembak ratusan request tile baru ke `bekemitir` (z18 memicu 256× lebih banyak tile dibanding z14). Manfaatkan `bbox` dari `GET /api/v1/layers` untuk membatasi cakupan source/kamera agar kamera 3D miring (`pitch: 45°`) tidak membanjiri request tile kosong. Backend mengembalikan `204 No Content` untuk tile kosong serta `ETag` / `Cache-Control` (pendek untuk layer dinamis `laporan`, `sumber-air`, `partisipatif`; panjang untuk layer statis).
- **Kuota Mapbox Mobile (MAU) & ToS:** Mapbox Maps SDK mobile dihitung per **MAU** (*Monthly Active Users*; tile basemap & terrain selama pemakaian peta sudah termasuk). Akun Mapbox proyek saat ini **tanpa kartu (demo access)**: batas **100 MAU/bulan untuk satu akun** (pasang ulang aplikasi = MAU baru). Bila terlampaui, semua API Mapbox mati untuk app sampai bulan berikutnya (web tidak terdampak karena memakai MapLibre tanpa Mapbox). Pada akun demo tile `mapbox.satellite` ditolak `429`, jadi basemap satelit memakai cadangan Esri World Imagery (`src-sat-fallback`) — jangan dihapus selama akun belum berkartu. **Dilarang** mem-proxy atau men-cache tile basemap/terrain Mapbox di server sendiri (melanggar ToS Mapbox); gunakan mekanisme offline pack resmi Mapbox SDK bila butuh peta offline. Hindari *unmount → remount* `<MapView>` yang tidak perlu saat berpindah tab agar transisi 3D mulus dan hemat memori/baterai.
- **7 Menu Utama:** Beranda, Peta, Sumber Air, Laporkan Kondisi, Pemetaan Partisipatif, Informasi/Edukasi, Profil.
- **Offline-First:** Gunakan `clientId` UUID v4 untuk sinkronisasi idempoten (`POST /api/v1/reports/sync`).
- **Design System Bersama:** Gunakan token warna dari [src/design-tokens.json](src/design-tokens.json). Sumber tunggalnya `bekemitir/src/utils/designTokens.ts`; file ini salinan dari `data.designTokens` pada `GET /api/v1/map-config` (identik dengan salinan di `webgiskemitir`). Ubah warna di backend dulu, lalu salin ulang ke web dan app.
- **EAS Build:** Profil `development` & `preview` di `eas.json` menghasilkan APK Android; pastikan `RNMAPBOX_MAPS_DOWNLOAD_TOKEN` sudah diset sebagai EAS Secret sebelum menjalankan `eas build`.
- **Pemisahan development vs production:** tiap profil build memakai EAS environment bernama sama (`"environment": "development" | "preview" | "production"` di `eas.json`). `.env` lokal hanya untuk `npx expo start`; build cloud mengambil `EXPO_PUBLIC_*` dari EAS environment profilnya, jadi isi nilai produksi (URL API server, token Mapbox `pk.` produksi, Google Web Client ID) di environment `production`, misalnya `npx eas-cli@latest env:set production --name EXPO_PUBLIC_API_BASE_URL --value https://<domain-api> --visibility plaintext`. Nilai `EXPO_PUBLIC_*` ikut tertanam di aplikasi, jadi jangan pernah menaruh rahasia server di variabel berawalan itu.
