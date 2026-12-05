'use strict'

const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

const MIGRATIONS_DIR = path.join(__dirname, '..', 'migrations')
const BODY_LIMIT = 25 * 1024 * 1024

let pool = null
let localPromise = null
let migrated = false

function databaseUrl() {
  return String(process.env.DATABASE_URL || '').trim()
}

async function ensurePg() {
  if (pool) return pool
  // Lazy require so the module can load without pg installed until first request.
  // eslint-disable-next-line global-require
  const pg = require('pg')
  pool = new pg.Pool({ connectionString: databaseUrl(), max: 5 })
  return pool
}

async function ensureLocal() {
  if (localPromise) return localPromise
  localPromise = (async () => {
    const mod = await import('@electric-sql/pglite')
    const db = new mod.PGlite()
    await applyMigrationsLocal(db)
    return db
  })().catch((err) => {
    localPromise = null
    throw err
  })
  return localPromise
}

function listMigrationFiles() {
  if (!fs.existsSync(MIGRATIONS_DIR)) return []
  return fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort()
}

async function applyMigrationsLocal(db) {
  for (const file of listMigrationFiles()) {
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8')
    await db.exec(sql)
  }
}

/**
 * Idempotent schema migration for Postgres (advisory lock + schema_migrations).
 * Safe to call on every process start / first request.
 */
async function migratePostgres() {
  const url = databaseUrl()
  if (!url) return
  // eslint-disable-next-line global-require
  const pg = require('pg')
  const client = new pg.Client({
    connectionString: String(process.env.DATABASE_URL_UNPOOLED || '').trim() || url,
  })
  await client.connect()
  try {
    await client.query("set lock_timeout = '60s'")
    await client.query('select pg_advisory_lock(7272741)')
    await client.query(
      'create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())',
    )
    const done = new Set(
      (await client.query('select name from schema_migrations')).rows.map((r) => r.name),
    )
    for (const file of listMigrationFiles()) {
      if (done.has(file)) continue
      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8')
      await client.query('begin')
      try {
        await client.query(sql)
        await client.query('insert into schema_migrations (name) values ($1)', [file])
        await client.query('commit')
        console.log(`sales-module migrate: applied ${file}`)
      } catch (err) {
        await client.query('rollback')
        throw err
      }
    }
  } finally {
    try {
      await client.query('select pg_advisory_unlock(7272741)')
    } catch {
      /* ignore */
    }
    await client.end()
  }
}

async function ensureMigrated() {
  if (migrated) return
  if (databaseUrl()) {
    await migratePostgres()
  } else {
    await ensureLocal()
  }
  migrated = true
}

/**
 * @template T
 * @param {string} text
 * @param {unknown[]} [params]
 * @returns {Promise<T[]>}
 */
async function sql(text, params = []) {
  await ensureMigrated()
  if (databaseUrl()) {
    const p = await ensurePg()
    return (await p.query(text, params)).rows
  }
  const db = await ensureLocal()
  const result = await db.query(text, params)
  return result.rows
}

function readBody(req, limit = BODY_LIMIT) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > limit) {
        reject(Object.assign(new Error('Payload too large'), { status: 413 }))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

async function readJson(req) {
  const raw = await readBody(req)
  if (!raw) return null
  try {
    return JSON.parse(raw)
  } catch {
    const err = new Error('Invalid JSON body')
    err.status = 400
    throw err
  }
}

module.exports = {
  sql,
  ensureMigrated,
  migratePostgres,
  readBody,
  readJson,
  databaseUrl,
  BODY_LIMIT,
  migrationsDir: MIGRATIONS_DIR,
  // for tests / tooling
  _resetForTests() {
    migrated = false
    pool = null
    localPromise = null
  },
  pathToFileURL,
}
