# Property & Hostel Manager

A mobile-friendly web app for one owner managing rentals, godowns and PG hostels.

## Run locally

Install Node.js 24 or newer, then run:

```sh
npm test
npm start
```

Open http://127.0.0.1:3000. The app runs on your computer and stores records in property-manager.sqlite. Set PROPERTY_DB to choose a different file. Local mode runs without sign-in by default. To preview sign-up locally, set PROPERTY_ACCOUNTS_DIR and APP_OWNER_PASSWORD before starting.

## Daily tasks

- **Properties** adds buildings, units, floors, hostel rooms, or flats with named areas and beds. Check availability for any date.
- **People** adds monthly tenants, records rent and deposits, manages hostel reservations, and completes move-out or checkout.
- **Money** shows receipts, expenses, refunds, and correction history.
- **Reports** separates rent expected, payments received, expenses and deposits by month or property. Download the selected report as a CSV spreadsheet.
- **Home** shows current totals, recent activity and optional in-app reminders.

See the [requirements](docs/PRD.md), [agent instructions](AGENTS.md) and [Linear project](https://linear.app/miolo-labs/project/property-and-hostel-manager-5002590aba46).

## Run on Railway

Deploy the repository using its Dockerfile. Attach a persistent volume at /data and keep one running replica for the SQLite database. Set APP_OWNER_PASSWORD to a unique random value of at least 8 characters. APP_OWNER_USERNAME defaults to owner. Railway supplies PORT and RAILWAY_VOLUME_MOUNT_PATH. The application refuses Railway startup until the storage and password are configured. After deployment succeeds, generate a Railway HTTPS domain. The health endpoint is /healthz. Hosted sign-up creates a private workspace with its own SQLite database on the volume. The existing owner signs in using the configured credentials and keeps the original database. App pages and exports require sign-in.

## Android APK

The Android app uses the hosted sign-in and sign-up pages and requires internet access. Version 1.1.0 supports authenticated CSV downloads for accounts created through sign-up. It supports Android 8.0 and newer. The build uses JDK 17, Android SDK Platform 35, and Android Build Tools 35.0.0 on Windows. Set PROPERTY_APK_KEY_PASSWORD and run android/build.ps1 with OutputApk and Keystore. Keep the signing key outside Git and reuse it for updates. Android origin and report download tests run through android/test.ps1.
