import { neon } from "@neondatabase/serverless"

const connectionString =
  process.env.DATABASE_URL ||
  process.env.POSTGRES_URL ||
  process.env.NEON_DATABASE_URL ||
  process.env.NEON_POSTGRES_URL

// Initialize lazily so a missing env var returns a clear error from routes
// instead of crashing the whole serverless function at module load time.
let _sql = null

function getSql() {
  if (!_sql) {
    if (!connectionString) {
      throw new Error(
        "Database connection string is not set. Add DATABASE_URL to the project's environment variables.",
      )
    }
    _sql = neon(connectionString)
  }
  return _sql
}

// Proxy forwards both tagged-template calls (sql`...`) and method access
// (sql.query, sql.transaction) to the lazily-created neon client.
export const sql = new Proxy(function () {}, {
  apply(_target, _thisArg, args) {
    return getSql()(...args)
  },
  get(_target, prop) {
    const client = getSql()
    const value = client[prop]
    return typeof value === "function" ? value.bind(client) : value
  },
})
