# Property & Hostel Manager

This is a standalone mobile-friendly owner app. Read docs/PRD.md and check Linear project P-MIO-4 before changing code.

## Delivery
- Pick the highest-priority unblocked Linear issue. Set it In Progress, use its branch name, and put its ID in commits and the PR title.
- Write an acceptance or regression test first. Run it and capture the expected failure. Implement the smallest change that passes, then refactor with tests green.
- Run npm test before committing. Each implementation PR must include automated tests for the changed behavior, the red and green results, and manual mobile evidence for UI changes.
- Review the diff and wait for the Test workflow to pass on the latest commit. Resolve findings before merging. Link the merge in Linear, mark the issue Done, then start the next issue.
- Keep this file current when major capabilities or commands change. Use Linear for live task status.

## Product rules
- Keep the five app sections and use plain language. Verify phone layouts at 320px and common larger widths.
- Represent money in integer paise. Keep rent due, cash received, advance rent and refundable deposits separate.
- Preserve payment history through corrections and move-out. Check overlapping occupancy when creating or extending a stay.
- Write exact-amount tests for partial payments, advance allocation, deposits and reports. Test persistence and concurrent conflict handling when adding writes.

## Current implementation
MIO-169 adds the dependency-free Node web foundation, five-section navigation, Home empty state, and HTTP smoke tests. MIO-170 adds property, unit, room and bed setup with local SQLite storage. Bookings and selected-date occupancy are implemented in the tenant and stay issues. MIO-176 adds Hostel → Flat → Area → Bed alongside the two individual-room tracking modes. MIO-171 adds monthly tenants, rent due schedules, advances, payment allocations and occupancy. MIO-172 adds dated daily and monthly hostel stays, selected-date availability, overlap checks across reservations and tenancies, and checkout settlement. Bookings use locationKey for whole rooms, room beds and flat-area beds. MIO-173 adds move-out, immutable deposit entries and follow-up refunds for tenants and hostel guests. MIO-174 adds property and space expenses, vacant-space costs, Money history and auditable rent and expense corrections. MIO-175 adds Home attention, monthly portfolio and property reports, and CSV export. GitHub requires the Test workflow on main. MIO-179 adds Railway deployment configuration, a public health probe and owner credentials for hosted mode. Railway needs a persistent volume and a configured password before startup. MIO-180 adds the Android wrapper in android/ with host and export-policy tests in CI. Keep signing keys outside Git. MIO-183 adds guided flat setup, quick area choices, date/status filters, and direct occupied-space actions. MIO-184 adds hostel scope to vacancy and unpaid-rent filters. MIO-185 adds hosted signup and sign-in, with per-account SQLite databases on the mounted volume and the existing owner database preserved. See Linear for live status.

## Commands
- npm start to serve locally at http://127.0.0.1:3000
- npm test to run the automated suite
