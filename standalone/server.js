'use strict'

const http = require('node:http')
const crypto = require('node:crypto')
const { handleSalesRequest } = require('./sales-module')

/** Published apps expect 0.0.0.0; local preview can still use PORT. */
const HOST = process.env.HOST || '0.0.0.0'
const MAX_AGE_SEC = 60 * 60 * 12
const BODY_LIMIT = 4096
const COOKIE_NAME = 'session'

const REQUIRED_ENV = ['LOGIN_USERNAME', 'LOGIN_PASSWORD', 'SESSION_SECRET']

function readConfig() {
  const username = process.env.LOGIN_USERNAME
  const password = process.env.LOGIN_PASSWORD
  const secret = process.env.SESSION_SECRET
  const missing = []
  if (!present(username)) missing.push('LOGIN_USERNAME')
  if (!present(password)) missing.push('LOGIN_PASSWORD')
  if (!present(secret)) missing.push('SESSION_SECRET')
  return { username, password, secret, missing }
}

function present(value) {
  return typeof value === 'string' && value.length > 0
}

function port() {
  const n = Number(process.env.PORT)
  if (!Number.isInteger(n) || n < 1 || n > 65535) return 3000
  return n
}

function esc(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function safeEqual(left, right, secret) {
  const a = crypto.createHmac('sha256', secret).update(String(left), 'utf8').digest()
  const b = crypto.createHmac('sha256', secret).update(String(right), 'utf8').digest()
  return crypto.timingSafeEqual(a, b)
}

function subjectTag(cfg) {
  return crypto
    .createHmac('sha256', cfg.secret)
    .update(`v1\0${cfg.username}\0${cfg.password}`, 'utf8')
    .digest('base64url')
}

function createSession(cfg) {
  const body = Buffer.from(
    JSON.stringify({
      exp: Date.now() + MAX_AGE_SEC * 1000,
      sub: subjectTag(cfg),
    }),
  ).toString('base64url')
  const sig = crypto.createHmac('sha256', cfg.secret).update(body).digest('base64url')
  return `${body}.${sig}`
}

function parseCookies(header) {
  const out = {}
  if (!header) return out
  for (const part of header.split(';')) {
    const i = part.indexOf('=')
    if (i === -1) continue
    out[part.slice(0, i).trim()] = part.slice(i + 1).trim()
  }
  return out
}

function readSession(req, cfg) {
  const raw = parseCookies(req.headers.cookie)[COOKIE_NAME]
  if (!raw) return null
  const dot = raw.lastIndexOf('.')
  if (dot <= 0) return null
  const body = raw.slice(0, dot)
  const sig = raw.slice(dot + 1)
  const expected = crypto.createHmac('sha256', cfg.secret).update(body).digest('base64url')
  const sigBuf = Buffer.from(sig)
  const expectedBuf = Buffer.from(expected)
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null
  }
  let data
  try {
    data = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'))
  } catch {
    return null
  }
  if (!data || typeof data.exp !== 'number' || !Number.isFinite(data.exp)) return null
  const now = Date.now()
  if (data.exp < now || data.exp > now + MAX_AGE_SEC * 1000 + 60_000) return null
  if (typeof data.sub !== 'string' || !safeEqual(data.sub, subjectTag(cfg), cfg.secret)) return null
  return data
}

function cookieAttrs(req) {
  const proto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase()
  const secure = proto === 'https' ? '; Secure' : ''
  return `HttpOnly; SameSite=Lax; Path=/${secure}`
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > BODY_LIMIT) {
        reject(Object.assign(new Error('too large'), { status: 413 }))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

const CSS = `
:root {
  --bg: #f3f4f6;
  --surface: #ffffff;
  --ink: #1a2332;
  --muted: #5b677a;
  --line: #d9dee7;
  --navy: #1e3a5f;
  --danger: #8c2f2f;
  --danger-bg: #f8ecec;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: "Segoe UI", ui-sans-serif, system-ui, sans-serif;
  background: var(--bg);
  color: var(--ink);
  line-height: 1.5;
  min-height: 100vh;
}
.gate { display: grid; place-items: center; padding: 24px; }
.panel-card {
  width: min(100%, 420px);
  background: var(--surface);
  border: 1px solid var(--line);
  border-top: 3px solid var(--navy);
  border-radius: 10px;
  padding: 28px 24px;
}
.kicker {
  margin: 0 0 8px;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  font-size: 12px;
  font-weight: 600;
  color: var(--muted);
}
h1 { font-size: 1.75rem; font-weight: 600; margin: 0 0 8px; }
.lede { color: var(--muted); margin: 0 0 24px; }
label { display: block; font-weight: 600; font-size: 0.92rem; margin-bottom: 14px; }
input {
  display: block;
  width: 100%;
  margin-top: 6px;
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: 6px;
  font: inherit;
  background: #fff;
  color: inherit;
}
.panel-card button {
  width: 100%;
  background: var(--navy);
  color: #fff;
  border: 0;
  border-radius: 6px;
  padding: 10px 14px;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
.error {
  background: var(--danger-bg);
  color: var(--danger);
  border-radius: 6px;
  padding: 8px 10px;
  margin: 0 0 14px;
}
.setup code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.92em; }
:focus-visible { outline: 2px solid var(--navy); outline-offset: 2px; }
`

function document({ title, body }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(title)}</title>
<style>${CSS}</style>
</head>
<body class="gate">
${body}
</body>
</html>`
}

function setupPage(missing) {
  const items = REQUIRED_ENV.map((name) => {
    const state = missing.includes(name) ? 'missing' : 'set'
    return `<li><code>${esc(name)}</code> — ${state}</li>`
  }).join('')
  return document({
    title: 'Setup required',
    body: `<main class="panel-card setup">
  <h1>Setup required</h1>
  <p class="lede">The server will not start a session until every variable below is set. Report pages stay closed.</p>
  <ul>${items}</ul>
  <p>Add them in the app Secrets settings, then republish or restart. Values are read only from the environment.</p>
</main>`,
  })
}

function loginPage(error) {
  const alert = error ? `<p class="error" role="alert">${esc(error)}</p>` : ''
  return document({
    title: 'Sign in',
    body: `<main class="panel-card">
  <p class="kicker">Operations</p>
  <h1>Reports</h1>
  <p class="lede">Sign in to view the product sales report.</p>
  ${alert}
  <form method="post" action="/login">
    <label>Username
      <input name="username" autocomplete="username" required autofocus>
    </label>
    <label>Password
      <input name="password" type="password" autocomplete="current-password" required>
    </label>
    <button type="submit">Sign in</button>
  </form>
</main>`,
  })
}

function messagePage(title, message) {
  return document({
    title,
    body: `<main class="panel-card">
  <h1>${esc(title)}</h1>
  <p class="lede">${esc(message)}</p>
</main>`,
  })
}

function securityHeaders() {
  return {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy':
      "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  }
}

function sendHtml(res, status, html, headOnly) {
  res.writeHead(status, securityHeaders())
  res.end(headOnly ? undefined : html)
}

function sendRedirect(res, location, extra) {
  res.writeHead(303, {
    ...securityHeaders(),
    Location: location,
    ...extra,
  })
  res.end(
    `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Redirect</title></head><body><p><a href="${esc(location)}">Continue</a></p></body></html>`,
  )
}

async function handle(req, res) {
  const cfg = readConfig()
  const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`)
  const pathName = url.pathname
  const method = req.method || 'GET'

  if (cfg.missing.length) {
    sendHtml(res, 503, setupPage(cfg.missing), method === 'HEAD')
    return
  }

  if (method === 'POST' && (pathName === '/login' || pathName === '/logout')) {
    const body = await readBody(req)
    if (pathName === '/logout') {
      sendRedirect(res, '/login', {
        'Set-Cookie': `${COOKIE_NAME}=; ${cookieAttrs(req)}; Max-Age=0`,
      })
      return
    }
    const form = new URLSearchParams(body)
    const userOk = safeEqual(form.get('username') ?? '', cfg.username, cfg.secret)
    const passOk = safeEqual(form.get('password') ?? '', cfg.password, cfg.secret)
    if (!userOk || !passOk) {
      sendHtml(res, 401, loginPage('Username or password is incorrect.'))
      return
    }
    const token = createSession(cfg)
    sendRedirect(res, '/sales/', {
      'Set-Cookie': `${COOKIE_NAME}=${token}; ${cookieAttrs(req)}; Max-Age=${MAX_AGE_SEC}`,
    })
    return
  }

  const salesPath = pathName === '/sales' || pathName.startsWith('/sales/')
  if (!salesPath && method !== 'GET' && method !== 'HEAD') {
    sendHtml(res, 405, messagePage('Method not allowed', 'That action is not available.'))
    return
  }

  const session = readSession(req, cfg)
  const headOnly = method === 'HEAD'

  if (pathName === '/login') {
    if (session) {
      sendRedirect(res, '/sales/')
      return
    }
    sendHtml(res, 200, loginPage(''), headOnly)
    return
  }

  if (!session) {
    sendRedirect(res, '/login')
    return
  }

  if (pathName === '/' || pathName === '') {
    sendRedirect(res, '/sales/')
    return
  }

  if (salesPath) {
    await handleSalesRequest(req, res, {
      session,
      pathname: pathName,
      method,
    })
    return
  }

  sendHtml(res, 404, messagePage('Page not found', 'That page is not available.'), headOnly)
}

const server = http.createServer((req, res) => {
  handle(req, res).catch((err) => {
    if (res.headersSent) return
    const status = err && err.status === 413 ? 413 : 500
    const title = status === 413 ? 'Request too large' : 'Something went wrong'
    const message =
      status === 413 ? 'The sign-in form was too large.' : 'The request could not be completed.'
    sendHtml(res, status, messagePage(title, message))
  })
})

server.listen(port(), HOST, () => {
  const cfg = readConfig()
  if (cfg.missing.length) {
    console.log(`Listening on http://${HOST}:${port()} (setup incomplete)`)
    return
  }
  console.log(`Listening on http://${HOST}:${port()}`)
})

function shutdown() {
  server.close(() => process.exit(0))
  setTimeout(() => process.exit(0), 2000).unref()
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
