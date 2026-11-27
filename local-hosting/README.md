# Local PWA hosting

This directory contains the single Caddy server used to serve the production
builds of FitBuddy, FitProf, Khord, and Akshun on the existing HTTPS origins.

## Addresses

Landing page: `https://172.26.112.11/`

Use the computer's LAN address with these ports:

- FitBuddy: `https://<desktop-ip>:5193`
- FitProf: `https://<desktop-ip>:5183`
- Khord: `https://<desktop-ip>:5203`
- Akshun: `https://<desktop-ip>:5213`

Caddy also serves the corresponding preview ports (`5194`, `5184`, `5204`, and
`5214`) so an app installed while a Vite preview server was running keeps the
same origin after that preview process is stopped.

The ports intentionally match the existing Vite development addresses. This
preserves the origin of already-installed PWAs, allowing their service workers
to receive updates without reinstalling the apps.

## Start the server

The Windows task **FitBuddy Local PWA Hosting** starts Caddy at system startup,
retries it after failures, and uses logon as a fallback. It runs with the
current user's local credentials and remains active through logout. Install or
repair the task from an Administrator PowerShell:

```powershell
.\local-hosting\Install-StartupTask.ps1
```

To run Caddy manually:

```powershell
.\local-hosting\Start-LocalHosting.ps1
```

## Publish source changes

The static server does not run Vite's hot-reload server. After changing an app,
rebuild the bundles:

```powershell
.\local-hosting\Build-LocalApps.ps1
```

Rebuilding an app updates its `dist` directory. Its existing PWA will then
discover the new service worker according to that app's update behavior; no
reinstall is required.

The build script also refuses to publish an app unless `sw.js`, `dev-sw.js`,
`manifest.webmanifest`, and `version.json` are present and the version metadata
matches that app's `package.json`.

## Update diagnostics

Each app shows the running/server build identifiers, current check stage,
service-worker registration details, errors, warnings, and a recent event log
under **Settings → Install & updates → Update diagnostics**.

Caddy applies `no-store` headers to all update-control files and records JSON
access logs in `local-hosting/logs/fitbuddy-access.log`,
`local-hosting/logs/fitprof-access.log`, and
`local-hosting/logs/khord-access.log`, and
`local-hosting/logs/akshun-access.log`. These logs confirm whether an iOS device
actually requested `version.json`, `sw.js`, or the stale-worker recovery script.

## Windows Firewall

The automatic firewall rule could not be created from the non-administrator
Codex environment. Run `Allow-CaddyFirewall.ps1` once from an **Administrator
PowerShell** if LAN devices cannot connect:

```powershell
.\local-hosting\Allow-CaddyFirewall.ps1
```

The certificate used by Khord and Akshun includes the current LAN and VPN addresses and
uses the existing local `mkcert` CA. If the CA is not already trusted on a
test device, install the same `rootCA.pem` there as described in the project
README files.
