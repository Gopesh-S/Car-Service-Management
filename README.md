# AutoNexa: Car Service Management

## Run (Windows)
1. Install Node.js LTS from https://nodejs.org (once).
2. Unzip to a permanent folder.
3. Double-click **Create Desktop Icon.bat** (once).
4. Double-click the **AutoNexa** icon. Close the minimised window to stop.

## Layers
- Website: `client/` (React, already built into `client/dist`)
- API: `server/server.mjs` (Node.js)
- Database: `data/autonexa.db` (SQLite, created on first run). Back up this file to keep your data.

`database-mysql-reference/` holds the earlier MySQL design. The app does not use it.

## Demo accounts (password: `password`)
admin@demo.cars, ananya.rao@demo.cars, monsoon@demo.cars
These are public test passwords. Use the app on your own computer only.

## Change the website code
`cd client`, `npm ci`, `npm run build` (the server's email library is already in `server/node_modules`)

## Reminders, alerts and codes
- Reminders appear in the client's Notifications page from 7 days before the due date (checked hourly while the app runs).
- Double-click **Setup Email.bat** to also send emails, sign-up codes and admin sign-in codes. Without it, these are off.
- Demo (`@demo.cars`) accounts are never emailed.

## Publishing
See PUBLISHING.md. Never upload `config.json` or `data/` to GitHub.
