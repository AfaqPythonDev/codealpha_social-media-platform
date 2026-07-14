/* Reels feature migration:
 * - audio_tracks table (for the Audio Page / "Use this audio" flow)
 * - reels columns on posts (is_reel, audio_id, cover_url, allow_remix)
 * - reel_clips (per-clip trim/speed metadata, played client-side)
 * - reel_overlays (timed text/sticker layers)
 * - Backfills existing video posts as reels with an "Original Audio" track.
 */
import { neon } from "@neondatabase/serverless"

const sql = neon(process.env.DATABASE_URL)

async function main() {
  console.log("[v0] Reels migration: creating tables...")

  await sql`
    CREATE TABLE IF NOT EXISTS audio_tracks (
      id SERIAL PRIMARY KEY,
      title VARCHAR(150) NOT NULL DEFAULT 'Original Audio',
      artist_name VARCHAR(100) NOT NULL DEFAULT '',
      owner_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      cover_url TEXT NOT NULL DEFAULT '',
      audio_url TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `

  await sql`ALTER TABLE audio_tracks ADD COLUMN IF NOT EXISTS audio_url TEXT NOT NULL DEFAULT ''`

  await sql`ALTER TABLE posts ADD COLUMN IF NOT EXISTS is_reel BOOLEAN NOT NULL DEFAULT FALSE`
  await sql`ALTER TABLE posts ADD COLUMN IF NOT EXISTS audio_id INTEGER REFERENCES audio_tracks(id) ON DELETE SET NULL`
  await sql`ALTER TABLE posts ADD COLUMN IF NOT EXISTS cover_url TEXT NOT NULL DEFAULT ''`
  await sql`ALTER TABLE posts ADD COLUMN IF NOT EXISTS allow_remix BOOLEAN NOT NULL DEFAULT TRUE`
  await sql`ALTER TABLE posts ADD COLUMN IF NOT EXISTS reel_in_feed BOOLEAN NOT NULL DEFAULT TRUE`

  await sql`
    CREATE TABLE IF NOT EXISTS reel_clips (
      id SERIAL PRIMARY KEY,
      post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      url TEXT NOT NULL,
      position INTEGER NOT NULL DEFAULT 0,
      trim_start REAL NOT NULL DEFAULT 0,
      trim_end REAL NOT NULL DEFAULT 0,
      speed REAL NOT NULL DEFAULT 1
    )
  `

  await sql`
    CREATE TABLE IF NOT EXISTS reel_overlays (
      id SERIAL PRIMARY KEY,
      post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      type VARCHAR(20) NOT NULL DEFAULT 'text',
      content TEXT NOT NULL DEFAULT '',
      data JSONB NOT NULL DEFAULT '{}',
      visible_from REAL NOT NULL DEFAULT 0,
      visible_to REAL NOT NULL DEFAULT 0,
      position JSONB NOT NULL DEFAULT '{}'
    )
  `

  await sql`CREATE INDEX IF NOT EXISTS idx_posts_is_reel ON posts(is_reel) WHERE is_reel = TRUE`
  await sql`CREATE INDEX IF NOT EXISTS idx_reel_clips_post ON reel_clips(post_id)`
  await sql`CREATE INDEX IF NOT EXISTS idx_reel_overlays_post ON reel_overlays(post_id)`
  await sql`CREATE INDEX IF NOT EXISTS idx_posts_audio ON posts(audio_id)`

  console.log("[v0] Backfilling existing video posts as reels...")

  const videoPosts = await sql`
    SELECT p.id, p.user_id, u.username
    FROM posts p JOIN users u ON u.id = p.user_id
    WHERE (p.image_url ILIKE '%.mp4' OR p.image_url ILIKE '%.webm' OR p.image_url ILIKE '%.mov')
      AND p.is_reel = FALSE
  `
  for (const post of videoPosts) {
    const track = await sql`
      INSERT INTO audio_tracks (title, artist_name, owner_user_id)
      VALUES ('Original Audio', ${post.username}, ${post.user_id})
      RETURNING id
    `
    await sql`UPDATE posts SET is_reel = TRUE, audio_id = ${track[0].id} WHERE id = ${post.id}`
    console.log(`[v0] Post ${post.id} marked as reel (audio ${track[0].id})`)
  }

  console.log("[v0] Reels migration complete.")
}

main().catch((err) => {
  console.error("[v0] Reels migration failed:", err)
  process.exit(1)
})
