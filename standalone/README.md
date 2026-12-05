# Standalone sales report host

Small Node host that signs John in and mounts `sales-module` at `/sales`. Same HMAC session cookie pattern as the Operations homepage so the module can move across unchanged later.

## Env (secrets — never commit values)

- `LOGIN_USERNAME`
- `LOGIN_PASSWORD`
- `SESSION_SECRET`
- `DATABASE_URL` — set by the platform when the app has Postgres (`cursor-app.json`)

Until all three login secrets are set, the app shows a setup page and will not sign anyone in.

## Run locally

```bash
cd standalone
npm install
PORT=3000 node server.js
```

Binds `0.0.0.0` (override with `HOST`). Open `/login`, then `/sales/` after sign-in.
