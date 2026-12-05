# Luna Springs sales report — homepage module

Drop-in handler for the Operations reports homepage. Mounts the weekly sales mix and Feb–Nov year comparison (including doubles target + staff incentive calculators) at **`/sales`**, with browser-side Excel/CSV parsing and Postgres persistence.

Auth stays on the homepage. This module **refuses** every request when the host passes no valid `session`.

## Required environment

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Postgres connection string (platform sets this when the app has a database). |
| `DATABASE_URL_UNPOOLED` | Optional direct URL for migrations when `DATABASE_URL` is pooled. |

No login secrets are read here — the homepage owns `LOGIN_*` / `SESSION_SECRET`.

## Build

From the **repo root**:

```bash
npm install
npm run build:module
```

This installs `pg` / `@electric-sql/pglite`, builds the React UI into `homepage-module/dist/`, and runs the idempotent SQL migration when `DATABASE_URL` is set.

## Standalone test server

```bash
export DATABASE_URL='postgresql://USER:PASS@127.0.0.1:5432/DBNAME'
npm run build:module
npm run dev:module
```

Open `http://127.0.0.1:4177/sales/` — the process injects a fake session. Omit `DATABASE_URL` to use in-memory PGlite (data disappears when the process exits).

Unauthenticated API check:

```bash
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:4177/sales/api/weeks
# → 401 when calling handleSalesRequest with session: null
# Dev server always sends a fake session; to test 401 use a tiny script that calls the handler directly (see below).
```

## Homepage `server.js` edits

Copy or `npm`-link this folder so the homepage can `require` it (example: `./modules/luna-springs-sales` → contents of `homepage-module/`).

### 1. Require the handler (top of `server.js`)

```js
const { handleSalesRequest } = require("./modules/luna-springs-sales");
```

### 2. Route `/sales*` after session is known, and allow API writes

Replace the placeholder `/sales` page branch. The homepage currently rejects non-GET methods before session handling — move sales routing to **after** `readSession`, and **before** the generic 405 for other methods, or special-case `/sales` paths:

```js
  const session = readSession(req, cfg);

  // … keep /login handling …

  if (!session) {
    sendRedirect(res, "/login");
    return;
  }

  if (path === "/sales" || path.startsWith("/sales/")) {
    await handleSalesRequest(req, res, {
      session,
      pathname: path,
      method,
    });
    return;
  }
```

Also ensure the early `method !== GET && method !== HEAD → 405` block **does not** run for `/sales` and `/sales/*` (API uses `PUT` / `DELETE`). For example, change that guard to:

```js
  const salesPath = path === "/sales" || path.startsWith("/sales/");
  if (!salesPath && method !== "GET" && method !== "HEAD") {
    sendHtml(res, 405, messagePage("Method not allowed", "That action is not available.", false));
    return;
  }
```

…and read `session` before the sales branch as shown above (sales must not be reachable without a session; the module double-checks and returns **401** for `/sales/api/*` or **303** to `/login` for pages/assets).

### 3. Relax CSP only for module-owned responses

The homepage’s global CSP is `default-src 'none'` with inline styles. This module sets its **own** headers on every response it sends:

```
default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; …
```

So you do **not** need to widen the homepage HTML CSP for Google Fonts or inline scripts. Do **not** wrap the module response with the homepage’s `sendHtml` / `securityHeaders` — let `handleSalesRequest` write the response.

If the homepage later applies CSP via a reverse proxy on all routes, allow at least `script-src 'self'; style-src 'self'; connect-src 'self'` for `/sales` and `/sales/*`.

### 4. Env on the homepage process

Set `DATABASE_URL` (and optionally `DATABASE_URL_UNPOOLED`) on the same process that runs `server.js`. Migrations run on first module request / `ensureMigrated()`.

## API surface (authenticated)

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/sales/api/weeks` | List stored weeks (+ full payloads) |
| `PUT` | `/sales/api/weeks` | Upsert one week (JSON body = organised week) |
| `DELETE` | `/sales/api/weeks/:id` | Delete a week |
| `GET` | `/sales/api/year` | Year-comparison store |
| `PUT` | `/sales/api/year` | Save year store |
| `DELETE` | `/sales/api/year` | Clear both years |
| `DELETE` | `/sales/api/year/:yyyy` | Remove one year |

Uploads are parsed in the browser; only the organised JSON is sent to these endpoints.

## UI notes

- Base path: `/sales/`
- Tabs: **Weekly report** · **Year comparison** (hash `#weekly` / `#year`)
- Back link: `/` (homepage)
- Ships empty — no sample or real figures in the bundle. Upload sheets to populate.
