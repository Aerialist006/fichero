# Fichero

**Fichero** (from *ficha* — domino tile) is a minimalist, monochrome **Tauri v2** phone app for counting dominoes via camera scan or manual entry, with configurable shortcuts (like *Capicúa*, *Pase*, and *Chuchazo*), team names, max match points, and saved rule presets.

## Architecture & Screens

- **Mesa (Scoreboard)**
  - Split high-contrast scoreboard showing both teams, active scoring indicator, progress bar, remaining points, and series tally
  - **Shortcuts bar** displayed horizontally right above the **numeric input** for one-tap bonus scoring
  - Direct **Scan dominoes** launcher (no separate Scan tab)
  - Small secondary **Undo** and **Reset** buttons; **Reset** requires explicit confirmation before clearing
- **Scanner (launched from Mesa)**
  - Live rear camera capture (`getUserMedia` + torch toggle when supported) and photo upload
  - Offline computer-vision pip counter ([pipDetector.ts](src/lib/pipDetector.ts)) supporting Auto, Ivory (dark pips), and Dark (light pips) tiles
  - Interactive tap-to-add / tap-to-remove markers and optional shortcut bonus selection
- **History**
  - Round-by-round ledger with running totals, source tags (`manual`, `scan`, `shortcut`), copy summary, remove/undo, and archived past matches
- **Presets (Two-Screen Flow)**
  - **Screen 1 (`PresetsListView`)**: Preset selector list + **New Preset** button
  - **Screen 2 (`PresetConfigView`)**: Full configuration for the selected preset (preset details, team names, max points, custom shortcuts CRUD with Mesa quick-bar pin toggle, haptic toggle, delete preset, restore defaults)

## Development

```bash
npm install
npm run dev      # Web preview at http://localhost:1420
npm run build    # Type-check & build production bundle
npm run tauri dev
```

### Mobile Builds (Tauri v2)

#### Android
```bash
rustup target add aarch64-linux-android armv7-linux-androideabi x86_64-linux-android
npx tauri android init
```
Add to `src-tauri/gen/android/app/src/main/AndroidManifest.xml`:
```xml
<uses-permission android:name="android.permission.CAMERA" />
```

#### iOS (requires Xcode on macOS)
```bash
rustup target add aarch64-apple-ios aarch64-apple-ios-sim
npx tauri ios init
```
Add to `src-tauri/gen/apple/Fichero_iOS/Info.plist`:
```xml
<key>NSCameraUsageDescription</key>
<string>Fichero uses the camera to scan domino tiles and count pips.</string>
```
