'use strict'

const http = require('node:http')
const { handleSalesRequest } = require('../index.cjs')

function request(session, path, method = 'GET') {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      handleSalesRequest(req, res, { session, pathname: path, method }).catch(reject)
    })
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      http
        .get({ host: '127.0.0.1', port, path }, (res) => {
          const chunks = []
          res.on('data', (c) => chunks.push(c))
          res.on('end', () => {
            server.close()
            resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString('utf8'), headers: res.headers })
          })
        })
        .on('error', reject)
    })
  })
}

async function main() {
  const unauthApi = await request(null, '/sales/api/weeks')
  const unauthPage = await request(null, '/sales/')
  const authApi = await request({ exp: Date.now() + 60_000, sub: 't' }, '/sales/api/weeks')
  console.log(JSON.stringify({
    unauthApiStatus: unauthApi.status,
    unauthApiBody: unauthApi.body,
    unauthPageStatus: unauthPage.status,
    unauthPageLocation: unauthPage.headers.location || null,
    authApiStatus: authApi.status,
  }, null, 2))
  if (unauthApi.status !== 401) process.exitCode = 1
  if (unauthPage.status !== 303) process.exitCode = 1
  if (authApi.status !== 200) process.exitCode = 1
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
