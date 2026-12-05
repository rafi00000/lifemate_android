# LifeMate (Local-First)

An integrated, **100% offline, local-first** daily-life companion for Android: tasks and local reminders, expenses and budgets (in taka), recurring bills with variable payment amounts & history, grocery checklists with offline sharing, and searchable quick notes—all backed by an embedded **SQLite** database right on your phone.

| | |
|---|---|
| Mobile (`mobile/`) | React Native 0.86 · Expo SDK 57 · Expo Router · TypeScript · TanStack Query · Zustand · Reanimated 4 · Expo Notifications |
| Database | Embedded on-device **SQLite** (`expo-sqlite`, WAL mode, `PRAGMA foreign_keys = ON`, ACID transactions) |
| Privacy & Backups | Zero cloud servers required · Optional Biometric/PIN App Lock · JSON + `.db` (`VACUUM INTO`) backup/restore · CSV expense export |
| Legacy Migration (`server/`) | Retained read-only for exporting existing MongoDB Atlas / local data (`npm run export:backup`) |

## 1. Run locally (no server or database setup required)

Requires Node.js 20+. From the project root:

```bash
npm install
npm run dev
```

Install **Expo Go** from the Play Store, connect your phone to the same Wi-Fi, and scan the QR code. Everything runs locally on your phone with zero cloud accounts or backend servers.

## 2. Migrate existing MongoDB data (optional)

If you have existing data in MongoDB Atlas (or `server/.data/db`), export a verified, checksummed backup JSON without modifying or deleting your MongoDB data:

```bash
# From MongoDB Atlas (using server/.env MONGODB_URI):
npm run export:backup -- --email your@email.com

# Or from local server/.data/db:
npm run export:backup -- --local --email demo@lifemate.app
```

Copy the generated `backups/lifemate-backup-YYYY-MM-DD.json` file to your Android phone and open **Settings → Data & Backup → Restore from backup**. LifeMate verifies the SHA-256 checksum, previews exact record counts, and restores atomically inside a SQLite transaction.

## 3. Build the standalone Android APK

No backend deployment or `.env` API URL is needed:

```bash
npm run build:apk
```

## Scripts (run from the project root)

| Command | What it does |
|---|---|
| `npm install` | Install mobile dependencies |
| `npm run dev` | Start Expo dev server (phone via Expo Go) |
| `npm run dev:android` | Launch directly on Android emulator/device |
| `npm run export:backup` | Export read-only MongoDB backup JSON for migration |
| `npm test` | Run all mobile unit + real SQLite integration tests |
| `npm run check` | Typecheck (server + mobile), ESLint, and full test suite |
| `npm run build:apk` | Build the standalone offline Android APK with EAS |
