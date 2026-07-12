/* Migration v5: store the aspect ratio chosen at upload time on each post.
   Values: '1:1' | '4:5' | '16:9' | 'original'. Empty string = legacy post
   (frontend falls back to measuring the media's natural dimensions). */
import fs from "node:fs"
for (const f of [".env.development.local", ".env.local", ".env"]) {
  if (fs.existsSync(f)) {
    process.loadEnvFile(f)
    break
  }
}
const { neon } = await import("@neondatabase/serverless")
const sql = neon(process.env.DATABASE_URL)

console.log("[v0] Running migration v5...")

await sql`ALTER TABLE posts ADD COLUMN IF NOT EXISTS aspect_ratio VARCHAR(10) NOT NULL DEFAULT ''`

console.log("[v0] Migration v5 complete")
