'use strict'

/**
 * Standalone module dev server with a fake session.
 * Usage: DATABASE_URL=... node homepage-module/dev-server.cjs
 * Or omit DATABASE_URL to use in-memory PGlite.
 */

const http = require('node:http')
const path = require('node:path')
const { handleSalesRequest, ensureMigrated } = require('./index.cjs')

const HOST = process.env.HOST || '127.0.0.1'
const PORT = Number(process.env.PORT) || 4177

const fakeSession = {
  exp: Date.now() + 12 * 60 * 60 * 1000,
  sub: 'dev-module',
}

function send(res, status, html) {
  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
  })
  res.end(html)
}

async function main() {
  await ensureMigrated()
  const server = http.createServer((req, res) => {
    const url = new URL(req.url || '/', `http://${HOST}`)
    const pathname = url.pathname
    const method = req.method || 'GET'

    if (pathname === '/' || pathname === '/home') {
      send(
        res,
        200,
        `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Module dev</title></head>
<body style="font-family:system-ui;padding:2rem;background:#0b1220;color:#e8eef7">
  <h1>Sales module (dev)</h1>
  <p>Fake session is active. Open the report:</p>
  <p><a href="/sales/" style="color:#e8c47a">/sales/</a></p>
  <p>Unauthed check: <a href="/sales/?__noauth=1" style="color:#e8c47a">force no session</a> (use curl without cookie for API 401).</p>
</body></html>`,
      )
      return
    }

    if (pathname === '/login') {
      send(res, 200, '<!DOCTYPE html><html><body><h1>Login stub</h1><p>Dev server has no real login.</p></body></html>')
      return
    }

    const forceNoAuth = url.searchParams.get('__noauth') === '1'
    const session = forceNoAuth ? null : fakeSession

    handleSalesRequest(req, res, { session, pathname, method }).catch((err) => {
      console.error(err)
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'text/plain' })
        res.end('Internal error')
      }
    })
  })

  server.listen(PORT, HOST, () => {
    console.log(`Sales module listening on http://${HOST}:${PORT}/sales/`)
    console.log(`DATABASE_URL ${process.env.DATABASE_URL ? 'set (Postgres)' : 'unset (PGlite)'}`)
    console.log(`Static assets: ${path.join(__dirname, 'dist')}`)
  })
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
