# StyleView (EECS 581 Project 3)

**Person 3D scan:** orbit photos on phone or web → **Apple Photogrammetry** on your Mac → **USDZ** model.

**Tattoos:** upload a tattoo picture → background removed by the backend (**Apple Vision** on macOS, local **ML model** on Windows/Linux) → tap to place it on your 3D scan (iPhone, Android and web).

| Directory | Role |
|-----------|------|
| `styleview/` | Expo app (Expo Go + web). Capture UI, tattoo library and model viewer. |
| `backend/` | Express API on port **3001**; runs macOS reconstruction CLI. |
| `backend/native/` | Swift CLIs: `scan-reconstruct` (`PhotogrammetrySession`) and `tattoo-cutout` (Vision background removal). |
| `backend/viewer/` | Standalone Three.js scan viewer + tattoo decals, served at `/viewer/` (WebView on phones, iframe on web). |

## Quick start

**Requirements:** macOS 13+ with Xcode (for reconstruction; **macOS 14+** for Vision tattoo background removal). Tattoo background removal also works with the backend on **Windows/Linux** via `@imgly/background-removal-node` (free local ONNX model, AGPL-licensed); 3D scans still need the Mac., Node 20+, phone and Mac on the same Wi‑Fi for device testing.

```bash
# 1) Build both native CLIs (once, on the Mac): scan-reconstruct + tattoo-cutout
cd backend/native && swift build -c release 

# 2) Backend
cd backend && cp .env.example .env && npm install && npm run dev
# Listens on 0.0.0.0:3001 (predev builds the 3D viewer bundle into backend/viewer/dist)

# 3) Expo app
cd styleview && npm install && npx expo start
```

Open **Scan person** in the app. Reconstruction takes **several minutes** (normal). Afterwards, pick or upload a tattoo in the tray under the scan and tap the model to place it. **Open last scan** on Home reopens the previous scan without rescanning.

## Configuration

| Variable | Where | Purpose |
|----------|--------|---------|
| `EXPO_PUBLIC_API_URL` | `styleview/.env` only | Backend URL, e.g. `http://192.168.x.x:3001`. Often auto-detected from Expo’s debugger host on device. |
| `ALLOWED_ORIGINS` | `backend/.env` | CORS for **Expo web** only (comma-separated). Expo Go native scan API does not use CORS. |
| `PORT` | `backend/.env` | Default `3001`. |
| `PHOTOGRAMMETRY_CLI` | `backend/.env` | Optional override path to `scan-reconstruct` binary. |
| `TATTOO_CLI` | `backend/.env` | Optional override path to `tattoo-cutout` binary. |

Do **not** put `EXPO_PUBLIC_*` in `backend/.env`.

## API (scan)

| Method | Path | Notes |
|--------|------|--------|
| GET | `/health` | Liveness |
| GET | `/api/scan/status` | macOS + CLI path + photo counts |
| POST | `/api/scan/reconstruct` | Multipart `photos[]` (web) |
| POST | `/api/scan/reconstruct/base64` | JSON `{ images: string[] }` base64 JPEGs (Expo native) |
| GET | `/api/scan/models/:id.usdz` | Download result |
| GET | `/api/tattoo/status` | macOS, engine (`vision` / `ml`), CLI path |
| POST | `/api/tattoo/cutout/base64` | JSON `{ image }` base64 picture → `{ png, method, width, height }` (transparent PNG; `method` = `vision` (macOS) / `ml` (other OS) / `key` (plain-background fallback) / `alpha` (already transparent)) |
| GET | `/viewer/?model=/api/scan/models/:id.usdz` | Shared Three.js viewer page (same-origin models only) |

Models are stored under `~/.styleview/models/`.

## App flow

`App.tsx` → `HomeScreen` → `PersonScanScreen` → `ScanModelViewerScreen` (+ `TattooLibraryScreen` from Home)

- **Native:** uploads base64 (RN `FormData` file parts are unreliable); viewer is the backend's `/viewer/` page in `react-native-webview` (Quick Look still available via the **AR** button on iOS).
- **Web:** multipart upload; same `/viewer/` page in an `<iframe>`.
- Tattoos are stored on the device (native: document directory; web: IndexedDB). Placements are per session.

## For agents

Read `styleview/AGENTS.md` before editing the Expo app. SDK is **Expo 58**; navigation is **state in `App.tsx`**, not Expo Router.