# FitBuddy

FitBuddy is an offline-first strength-training tracker optimized for iPhone 17 Pro portrait use. It stores exercises, routines, active workout state, and completed workout history locally in IndexedDB.

## Development

```sh
npm install
npm run dev
```

The HTTPS development server uses port `5193`; production preview uses `5194`. Both bind to the local network for phone testing. If `certs/fitbuddy-cert.pem` and `certs/fitbuddy-key.pem` exist, Vite uses them. Otherwise it falls back to a basic self-signed development certificate.

For trusted iPhone testing, create a local mkcert certificate covering `localhost`, loopback, the computer hostname, and LAN IP, then trust the mkcert CA on the phone. Open the LAN HTTPS address printed by Vite in Safari and use Share → Add to Home Screen.

```powershell
mkcert -install
New-Item -ItemType Directory -Force certs
mkcert -cert-file certs/fitbuddy-cert.pem -key-file certs/fitbuddy-key.pem localhost 127.0.0.1 ::1 <computer-name> <lan-ip>
```

Never commit certificate keys. Production hosting must use a normally trusted HTTPS certificate.

## Install and update the app

FitBuddy offers the browser's native install prompt when available. On iPhone or iPad, choose **Install FitBuddy** and follow the displayed Safari **Share → Add to Home Screen** instructions.

FitBuddy checks for updates when it starts, returns to the foreground, reconnects to the internet, and once an hour while open. Use **Settings → Install & updates → Check for updates** for a manual check. When an update is ready, choose **Update now**. Updates are deferred while a workout is active so recorded sets cannot be interrupted.

## Verification

```sh
npm test
npm run build
npm run preview
```

Test the app at 402 CSS pixels wide, including 402x714 with Safari chrome expanded and 402x874 in standalone mode. Verify exercise/routine editing, an interrupted workout reload, completed history, progress charts, backup round-trip, offline relaunch, safe-area padding, and all font/theme/size settings.

## Data and backups

FitBuddy data is device-local. Export backups regularly from Settings before clearing browser data. Backups contain exercises, routines, optional PNG images, and completed workout history. Per the product decision, settings and an active workout are excluded.

Import is a complete restore of exported content. FitBuddy validates the file before replacing existing exercises, routines, and completed history. Restore is unavailable while a workout is active; finish or discard it first.

## Product documents

- `requirements.md` — source requirements
- `design.md` — approved product and technical behavior
- `plan.md` — architecture, phases, and acceptance criteria
