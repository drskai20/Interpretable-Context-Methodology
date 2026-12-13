# Native builds — macOS, Windows, Linux, iOS, Android

Fold's product UI is the same React studio in every shell. The native project is
Tauri 2 at `apps/studio/src-tauri`: one Rust crate, one config, and platform
projects generated on demand.

> **What is shipped.** The native shell opens the studio, exposes a `shell_info`
> handshake, and scopes no filesystem, shell, or OS-automation permissions. The
> web studio simulates Clerk's cursor and shows every step. The Rust bridge is
> deliberately small so an armed desktop-control layer can be reviewed before it
> is granted power. Native packaging is not needed to use the product: the PWA
> installs on iOS, Android, and desktop today.

---

## 1. Prerequisites

| Tool | Why |
| --- | --- |
| Node 22+ (24 recommended) and pnpm 12 | Build the studio |
| Rust 1.77.2+ (`rustup`) | Compile the Tauri crate |
| Tauri CLI | Installed in `apps/studio` as `@tauri-apps/cli` |
| Xcode 15+ | macOS and iOS |
| Android Studio, SDK, NDK | Android |
| An Apple Developer account | iOS device / TestFlight |
| A Google Play account | Android store release |

```bash
pnpm install
rustup target add aarch64-apple-darwin x86_64-apple-darwin   # macOS
rustup target add aarch64-apple-ios aarch64-apple-ios-sim     # iOS (Apple Silicon)
rustup target add aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android
```

Start the API in a separate terminal for every native dev run:

```bash
pnpm dev:api
# http://127.0.0.1:8787
```

The studio defaults to `http://127.0.0.1:8787` when it detects the Tauri shell.
Override with `VITE_FOLD_API` at build time. See **API connections** below.

---

## 2. Desktop

Run from the repo root:

```bash
# Live-reload native window (Vite starts through beforeDevCommand)
pnpm --filter @fold/studio tauri:dev

# Release bundles for the current OS
pnpm --filter @fold/studio tauri:build
```

Outputs:

| OS | Artifacts |
| --- | --- |
| macOS | `.app`, `.dmg` in `apps/studio/src-tauri/target/release/bundle/` |
| Windows | `.msi`, `.exe` (NSIS) in the same `bundle/` tree |
| Linux | `.AppImage`, `.deb`, `.rpm` |

Cross-compiling desktop bundles is not supported by Tauri; run the build on each
OS (or in CI with one runner per platform).

### macOS signing and notarization

```bash
export APPLE_CERTIFICATE="$(base64 -i DeveloperIDApplication.p12)"
export APPLE_CERTIFICATE_PASSWORD="..."
export APPLE_SIGNING_IDENTITY="Developer ID Application: Your Name (TEAMID)"
export APPLE_ID="you@example.com"
export APPLE_PASSWORD="app-specific-password"
export APPLE_TEAM_ID="TEAMID"
pnpm --filter @fold/studio tauri:build
```

Unsigned local builds run fine; Gatekeeper will warn other people until the app
is signed and notarized. The bundle identifier is `ai.fold.studio`; change it in
`tauri.conf.json` before publishing.

### Windows / Linux signing

Windows: set `certificateThumbprint`, `digestAlgorithm`, and `timestampUrl` under
`bundle.windows` in `tauri.conf.json`, or use the Tauri signing environment
variables in CI. Linux packages do not require signing for direct distribution;
most stores accept an AppImage or a repository package.

---

## 3. iOS

```bash
pnpm --filter @fold/studio tauri:ios:init     # generates src-tauri/gen/apple
pnpm --filter @fold/studio tauri:ios          # simulator or selected device
pnpm --filter @fold/studio tauri:ios:build    # archive-ready build
```

After `ios:init`, open `apps/studio/src-tauri/gen/apple/fold_studio.xcodeproj` in
Xcode once to set the signing team, bundle identifier, display name, and app
icons. Then:

- **Simulator:** run the scheme. `127.0.0.1` reaches the Mac's API.
- **Physical device:** `127.0.0.1` is the phone. Build with a LAN or hosted API:

```bash
VITE_FOLD_API=http://192.168.1.20:8787 pnpm --filter @fold/studio tauri:ios
```

For plain HTTP on a device, add an App Transport Security exception for that
host in the generated `Info.plist` (development only). Production should use
HTTPS.

- **TestFlight / App Store:** Xcode → Product → Archive → Distribute. Add the
  privacy strings required by the App Store (network access, if you add camera
  or photo upload later) and a privacy policy URL. Fold stores data in the
  workspace you point it at; the app itself has no analytics.

---

## 4. Android

```bash
export ANDROID_HOME="$HOME/Library/Android/sdk"
export NDK_HOME="$ANDROID_HOME/ndk/27.0.12077973"   # match your installed NDK
pnpm --filter @fold/studio tauri:android:init       # generates src-tauri/gen/android
pnpm --filter @fold/studio tauri:android            # emulator or device
pnpm --filter @fold/studio tauri:android:build      # release AAB/APK
```

Open `apps/studio/src-tauri/gen/android` in Android Studio to set the application
ID, signing config, version code, and adaptive icons.

- **Emulator:** `10.0.2.2` maps to the host. Build with
  `VITE_FOLD_API=http://10.0.2.2:8787`.
- **Physical device:** use the machine's LAN IP or a hosted API. Android 9+
  blocks cleartext HTTP by default; use HTTPS or add a debug-only
  `android:usesCleartextTraffic="true"` to the manifest.
- **Play Store:** build the `.aab`, create a keystore, upload to the Play Console,
  complete the data-safety form, and provide a privacy policy URL.

---

## 5. API connections

The studio resolves its API base in `apps/studio/src/lib/api.ts`:

| Context | Default |
| --- | --- |
| Served by the API at `/app/` | same origin |
| Vite dev | proxied `/api` → `localhost:8787` |
| Tauri shell | `http://127.0.0.1:8787` |
| Any build with `VITE_FOLD_API` | that URL |

Three supported topologies:

1. **Desktop, local API.** Run `pnpm start` (or the dev API) on the same machine.
   The app talks to `127.0.0.1:8787`. Best privacy; nothing leaves the machine.
2. **Hosted API.** Deploy the Docker image (Fly, Render, VPS), then build the app
   with `VITE_FOLD_API=https://fold.example.com`. Add
   `VITE_FOLD_KEY=...` if the server sets `FOLD_API_TOKEN`. The key is embedded
   in the client, so treat it as a write gate, not a secret.
3. **Bundled sidecar (future).** Tauri's `externalBin` can ship a Node binary and
   the API as a sidecar. Fold does not ship that yet because the API currently
   assumes a writable `workspaces/` directory and a Node runtime. Until then,
   mobile builds use a hosted API.

CORS is open on the API (`origin: *`). For a public deployment, terminate TLS at
a proxy, set `FOLD_API_TOKEN`, and restrict the proxy to the routes you intend to
expose.

---

## 6. PWA route (no store, no Rust)

The studio is installable today:

```bash
pnpm build
pnpm start
```

- **iOS Safari:** Share → Add to Home Screen. The app opens standalone with the
  Fold icon and safe-area layout.
- **Android Chrome:** menu → Install app.
- **Desktop Chrome/Edge:** install icon in the address bar.

The service worker caches the app shell and static assets only. `/api/*` always
goes to the live API. Bump the `VERSION` constant in
`apps/studio/public/sw.js` when you need to invalidate the shell.

---

## 7. Release checklist

- [ ] Change `productName`, `identifier`, version, and icons in
      `apps/studio/src-tauri/tauri.conf.json`.
- [ ] Build with the production API URL (`VITE_FOLD_API`).
- [ ] Verify `/api/health` from the device network.
- [ ] Set `FOLD_API_TOKEN` and `VITE_FOLD_KEY` for a public API.
- [ ] Sign macOS/Windows builds; set iOS team and Android keystore.
- [ ] Add a privacy policy and store screenshots (desk, brand kit, deck).
- [ ] Test offline launch: the PWA shell should open and explain that the API is
      unreachable; the native app should show the same boot error.
- [ ] Back up `.data/` and `workspaces/` before upgrading a hosted instance.
