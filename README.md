# Property & Hostel Manager

A mobile-friendly web app for one owner managing rentals, godowns and PG hostels.

## Run locally

Install Node.js 24 or newer, then run:

```sh
npm test
npm start
```

Open http://127.0.0.1:3000. The app runs on your computer and stores records in property-manager.sqlite. Set PROPERTY_DB to choose a different file. The app has no account login or hosted storage.

## Daily tasks

- **Properties** adds buildings, units, floors, hostel rooms, or flats with named areas and beds. Check availability for any date.
- **People** adds monthly tenants, records rent and deposits, manages hostel reservations, and completes move-out or checkout.
- **Money** shows receipts, expenses, refunds, and correction history.
- **Reports** separates rent expected, payments received, expenses and deposits by month or property. Download the selected report as a CSV spreadsheet.
- **Home** shows current totals, recent activity and optional in-app reminders.

See the [requirements](docs/PRD.md), [agent instructions](AGENTS.md) and [Linear project](https://linear.app/miolo-labs/project/property-and-hostel-manager-5002590aba46).
