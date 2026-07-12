/* Migration: comment likes + threaded replies (Reels comments panel spec) */
import { neon } from "@neondatabase/serverless"

const sql = neon(process.env.DATABASE_URL)

async function migrate() {
  console.log("Adding comment_likes table and parent_comment_id column...")

  await sql`
    CREATE TABLE IF NOT EXISTS comment_likes (
      comment_id INTEGER NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (comment_id, user_id)
    )
  `

  await sql`ALTER TABLE comments ADD COLUMN IF NOT EXISTS parent_comment_id INTEGER REFERENCES comments(id) ON DELETE CASCADE`
  await sql`CREATE INDEX IF NOT EXISTS idx_comments_parent ON comments(parent_comment_id)`

  console.log("Done.")
}

migrate().catch((err) => {
  console.error("Migration failed:", err)
  process.exit(1)
})
