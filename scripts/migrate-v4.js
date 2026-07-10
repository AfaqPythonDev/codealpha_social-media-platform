/* Migration v4: edit-profile fields (gender, phone, account suggestions) */
import fs from "node:fs"
for (const f of [".env.development.local", ".env.local", ".env"]) {
  if (fs.existsSync(f)) {
    process.loadEnvFile(f)
    break
  }
}
const { neon } = await import("@neondatabase/serverless")
const sql = neon(process.env.DATABASE_URL)

console.log("[v0] Running migration v4...")

await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS gender VARCHAR(30) DEFAULT ''`
await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(30) DEFAULT ''`
await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS show_suggestions BOOLEAN DEFAULT TRUE`

console.log("[v0] Migration v4 complete")
