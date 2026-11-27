# FitBuddy

FitBuddy is an offline-first strength-training tracker optimized for iPhone 17 Pro portrait use. It stores exercises, routines, active workout state, and completed workout history locally in IndexedDB.

## Development

```sh
npm install
npm run dev
```

The shared PWA update package is included in `vendor/`, so installing FitBuddy does not require a sibling FitProf checkout.

The HTTPS development server uses port `5193`; production preview uses `5194`. Both bind to the local network for phone testing. If `certs/fitbuddy-cert.pem` and `certs/fitbuddy-key.pem` exist, Vite uses them. Otherwise it falls back to a basic self-signed development certificate.

For trusted iPhone testing, create a local mkcert certificate covering `localhost`, loopback, the computer hostname, and LAN IP, then trust the mkcert CA on the phone. Open the LAN HTTPS address printed by Vite in Safari and use Share → Add to Home Screen.

```powershell
mkcert -install
New-Item -ItemType Directory -Force certs
mkcert -cert-file certs/fitbuddy-cert.pem -key-file certs/fitbuddy-key.pem localhost 127.0.0.1 ::1 <computer-name> <lan-ip>
```

Never commit certificate keys. Production hosting must use a normally trusted HTTPS certificate and serve FitBuddy from the origin root, with unknown routes falling back to `index.html`.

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

## Exporting workouts to Strava

Open a completed workout in **History**, scroll to **Export to Strava**, and choose **Export to Strava (.fit)**. Upload the downloaded file at [Strava's file uploader](https://www.strava.com/upload/select). Each file contains one Weight Training activity with its recorded date, total elapsed time including rests, and completed sets with reps, weights, or timed-exercise durations. Skipped exercises and unchecked sets are excluded.

FitBuddy maps exercise names to Garmin FIT exercise categories and subtypes. Exercises without a specific mapping use a broader or unknown category; the export panel lists those names. **Copy workout description** preserves the routine name, original exercise names, sets, and comment for pasting into Strava. If clipboard access is unavailable, the app selects the description for manual copying. Set the activity title on Strava after uploading.

Exports work offline and require no Strava account connection. Weight is stored in kilograms at FIT's 1/16 kg precision, with your preferred display unit included. The original workout start and finish are included in timestamp-only records as well as the summary messages. These records address uploads that Strava dated at import time despite the original summary timestamps. A user-confirmed re-import of a September 14 workout on October 26, 2026 retained the correct original date after adding the boundary records. FitBuddy does not invent individual set timestamps, rep-set durations, calories, heart rate, or GPS data. Exporting does not change workout history or backups. The file structure, dates, and checksums are covered by automated tests. Exercise details from uploaded files are visible in Strava's mobile app; its desktop view may show only the activity summary and pasted description.

## Importing exercise packs

Exercise packs merge new exercises into the library without changing routines, settings, or workout history. FitBuddy validates all exercise names, descriptions, tracking modes, set defaults, and optional PNG icons before importing. For a matching exercise name, FitBuddy preserves the existing exercise ID, user-adjusted workout defaults, and performance data while refreshing its image. Reimporting an updated pack is therefore safe.

The included set and repetition or duration values are editable starting templates for generally healthy adults, not individualized training advice. Adjust them for ability, equipment, goals, and guidance from a qualified professional.

To install the included common gym pack:

1. Open **Settings**.
2. Under **Your data**, choose **Import exercises**.
3. Choose **Add or refresh 56 common exercises**.

To merge a downloaded or custom pack, use **Settings → Import exercises**, select its `.json` file, review the exercise count, and choose **Add exercises**. The included portable file is `public/exercise-packs/common-gym-exercises.json`.

Exercise-pack files use `format: "fitbuddy-exercise-pack"`, `schemaVersion: 1`, a pack `name`, and an `exercises` array. Each exercise supplies `name`, `description`, `trackingMode` (`reps` or `duration`), sequential `defaultSets`, and an optional PNG data URL. Packs can contain up to 250 exercises and each embedded icon must be under 2 MB.

The editable source for the included pack is `exercise-packs/common-gym-exercises.source.json`, the approved full-resolution illustrations are in `exercise-packs/images`, and generated 320 px import images are written to `exercise-packs/generated-icons`. Earlier style comparisons remain in `exercise-packs/proposed-replacements`. After changing the source or an illustration, regenerate the portable JSON file with:

```powershell
.\scripts\generate-exercise-pack.ps1
```

## Product documents

- `requirements.md` — source requirements
- `design.md` — approved product and technical behavior
- `plan.md` — architecture, phases, and acceptance criteria
