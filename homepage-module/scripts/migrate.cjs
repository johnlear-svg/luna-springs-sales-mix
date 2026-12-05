'use strict'

const { migratePostgres, databaseUrl } = require('../lib/db.cjs')

async function main() {
  if (!databaseUrl()) {
    console.log('migrate: nothing to do (DATABASE_URL unset)')
    return
  }
  await migratePostgres()
  console.log('migrate: done')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
