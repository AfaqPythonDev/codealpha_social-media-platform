/* Migration v3: create-post upload flow — carousel images, alt text, hide likes */
import { neon } from "@neondatabase/serverless"

const sql = neon(process.env.DATABASE_URL)

async function main() {
  console.log("[v0] Running v3 migration...")

  await sql`
    CREATE TABLE IF NOT EXISTS post_images (
      id SERIAL PRIMARY KEY,
      post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      image_url TEXT NOT NULL,
      alt_text TEXT DEFAULT '',
      position INTEGER NOT NULL DEFAULT 0
    )
  `
  await sql`CREATE INDEX IF NOT EXISTS idx_post_images_post ON post_images(post_id, position)`

  await sql`ALTER TABLE posts ADD COLUMN IF NOT EXISTS hide_likes BOOLEAN NOT NULL DEFAULT FALSE`
  await sql`ALTER TABLE posts ADD COLUMN IF NOT EXISTS alt_text TEXT DEFAULT ''`

  // Backfill: existing single-image posts get a post_images row
  await sql`
    INSERT INTO post_images (post_id, image_url, position)
    SELECT p.id, p.image_url, 0 FROM posts p
    WHERE p.image_url IS NOT NULL AND p.image_url <> ''
      AND NOT EXISTS (SELECT 1 FROM post_images pi WHERE pi.post_id = p.id)
  `

  console.log("[v0] v3 migration complete")
}

main().catch((err) => {
  console.error("[v0] Migration failed:", err.message)
  process.exit(1)
})
