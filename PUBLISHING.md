# Putting AutoNexa on the internet

GitHub Pages cannot run it. Use a host that runs Docker or Node.js 22.13+, gives HTTPS, and keeps a permanent disk for `/data` (a host that wipes its disk loses your database).

## Settings (environment variables on the host)
- `AUTONEXA_MODE=public`
- `PUBLIC_URL=https://your-address`
- `PORT` (if your host sets it)
- `SMTP_USER`, `SMTP_PASS` (Gmail App Password)
- `OPERATOR_NAME`, `OPERATOR_EMAIL`
- `ADMIN_EMAIL`, `ADMIN_PASSWORD` (12+ characters; first start only)

Start with an empty data folder. Public mode creates no demo accounts. The host must set `X-Forwarded-For` through its HTTPS proxy.

## Before real customers use it
- Data protection (DPDP Act 2023 and Rules 2025): main duties on notice, consent, security, breach reporting and user rights are due from 13 May 2027 unless the government changes the date. Build to them now.
- CERT-In Directions 2022: listed cyber incidents must be reported to CERT-In within 6 hours of noticing them; logs are kept 180 days, within India. Choose an Indian server region.
- Have the privacy notice and terms checked by someone qualified. They are a starting draft.
- Keep your own off-server copy of `/data`.

## If you suspect a breach
1. Stop the app and keep a copy of `/data` (database and logs).
2. Change the SMTP password and admin password; delete the rows in the `sessions` table.
3. Report to CERT-In, and tell affected users.

## Not built yet
Forgot password, password change, garage and admin account editing, encryption of the database file, independent security testing.
