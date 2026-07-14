/* Migration v5: full comments feature — replies, likes on comments, pinning */
import { neon } from "@neondatabase/serverless"

const sql = neon(process.env.DATABASE_URL)

async function main() {
  console.log("[v0] Migrating comments schema (v5)...")

  // One-level reply nesting; deleting a parent cascade-deletes its replies
  await sql`ALTER TABLE comments ADD COLUMN IF NOT EXISTS parent_comment_id INTEGER REFERENCES comments(id) ON DELETE CASCADE`
  // Owner-pinned comments float to the top of the list
  await sql`ALTER TABLE comments ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN NOT NULL DEFAULT FALSE`

  await sql`
    CREATE TABLE IF NOT EXISTS comment_likes (
      id SERIAL PRIMARY KEY,
      comment_id INTEGER NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(comment_id, user_id)
    )
  `

  await sql`CREATE INDEX IF NOT EXISTS idx_comments_parent ON comments(parent_comment_id)`
  await sql`CREATE INDEX IF NOT EXISTS idx_comment_likes_comment ON comment_likes(comment_id)`

  console.log("[v0] Comments migration v5 complete.")
}

main().catch((err) => {
  console.error("[v0] Migration v5 failed:", err)
  process.exit(1)
})
