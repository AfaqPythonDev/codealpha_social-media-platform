import { neon } from "@neondatabase/serverless"

const sql = neon(process.env.DATABASE_URL)

async function main() {
  console.log("[v0] Running v2 migration...")

  // ---- User upgrades: privacy, account type, website, prefs ----
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS website VARCHAR(255) NOT NULL DEFAULT ''`
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS is_private BOOLEAN NOT NULL DEFAULT FALSE`
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS account_type VARCHAR(20) NOT NULL DEFAULT 'personal'`
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS notif_prefs JSONB NOT NULL DEFAULT '{"likes":true,"comments":true,"follows":true,"messages":true}'`
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS is_deactivated BOOLEAN NOT NULL DEFAULT FALSE`

  // ---- Post upgrades: edit, archive, location, comment controls ----
  await sql`ALTER TABLE posts ADD COLUMN IF NOT EXISTS location VARCHAR(120) NOT NULL DEFAULT ''`
  await sql`ALTER TABLE posts ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE`
  await sql`ALTER TABLE posts ADD COLUMN IF NOT EXISTS comments_enabled BOOLEAN NOT NULL DEFAULT TRUE`
  await sql`ALTER TABLE posts ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ`

  // ---- Hashtags ----
  await sql`
    CREATE TABLE IF NOT EXISTS post_hashtags (
      id SERIAL PRIMARY KEY,
      post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      tag VARCHAR(80) NOT NULL,
      UNIQUE(post_id, tag)
    )
  `
  await sql`CREATE INDEX IF NOT EXISTS idx_hashtags_tag ON post_hashtags(tag)`

  // ---- Tagged people in posts ----
  await sql`
    CREATE TABLE IF NOT EXISTS post_tags (
      id SERIAL PRIMARY KEY,
      post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE(post_id, user_id)
    )
  `

  // ---- Saved posts (bookmarks) ----
  await sql`
    CREATE TABLE IF NOT EXISTS saved_posts (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(user_id, post_id)
    )
  `

  // ---- Post views (insights) ----
  await sql`
    CREATE TABLE IF NOT EXISTS post_views (
      id SERIAL PRIMARY KEY,
      post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      viewer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(post_id, viewer_id)
    )
  `

  // ---- Stories ----
  await sql`
    CREATE TABLE IF NOT EXISTS stories (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      image_url TEXT NOT NULL DEFAULT '',
      text_overlay TEXT NOT NULL DEFAULT '',
      bg_color VARCHAR(30) NOT NULL DEFAULT '',
      close_friends_only BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      expires_at TIMESTAMPTZ NOT NULL DEFAULT NOW() + INTERVAL '24 hours'
    )
  `
  await sql`CREATE INDEX IF NOT EXISTS idx_stories_user ON stories(user_id)`
  await sql`CREATE INDEX IF NOT EXISTS idx_stories_expires ON stories(expires_at)`

  await sql`
    CREATE TABLE IF NOT EXISTS story_views (
      id SERIAL PRIMARY KEY,
      story_id INTEGER NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
      viewer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(story_id, viewer_id)
    )
  `

  // ---- Highlights ----
  await sql`
    CREATE TABLE IF NOT EXISTS highlights (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title VARCHAR(50) NOT NULL,
      cover_url TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `
  await sql`
    CREATE TABLE IF NOT EXISTS highlight_items (
      id SERIAL PRIMARY KEY,
      highlight_id INTEGER NOT NULL REFERENCES highlights(id) ON DELETE CASCADE,
      image_url TEXT NOT NULL DEFAULT '',
      text_overlay TEXT NOT NULL DEFAULT '',
      bg_color VARCHAR(30) NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `

  // ---- Messaging ----
  await sql`
    CREATE TABLE IF NOT EXISTS conversations (
      id SERIAL PRIMARY KEY,
      is_group BOOLEAN NOT NULL DEFAULT FALSE,
      name VARCHAR(80) NOT NULL DEFAULT '',
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `
  await sql`
    CREATE TABLE IF NOT EXISTS conversation_participants (
      id SERIAL PRIMARY KEY,
      conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      last_read_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(conversation_id, user_id)
    )
  `
  await sql`
    CREATE TABLE IF NOT EXISTS messages (
      id SERIAL PRIMARY KEY,
      conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      content TEXT NOT NULL DEFAULT '',
      shared_post_id INTEGER REFERENCES posts(id) ON DELETE SET NULL,
      story_reply_id INTEGER REFERENCES stories(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `
  await sql`CREATE INDEX IF NOT EXISTS idx_messages_convo ON messages(conversation_id, created_at DESC)`
  await sql`CREATE INDEX IF NOT EXISTS idx_participants_user ON conversation_participants(user_id)`

  // ---- Blocks & mutes ----
  await sql`
    CREATE TABLE IF NOT EXISTS blocks (
      id SERIAL PRIMARY KEY,
      blocker_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      blocked_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(blocker_id, blocked_id),
      CHECK (blocker_id <> blocked_id)
    )
  `
  await sql`
    CREATE TABLE IF NOT EXISTS mutes (
      id SERIAL PRIMARY KEY,
      muter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      muted_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(muter_id, muted_id),
      CHECK (muter_id <> muted_id)
    )
  `

  // ---- Close friends ----
  await sql`
    CREATE TABLE IF NOT EXISTS close_friends (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      friend_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE(user_id, friend_id),
      CHECK (user_id <> friend_id)
    )
  `

  // ---- Follow requests (private accounts) ----
  await sql`
    CREATE TABLE IF NOT EXISTS follow_requests (
      id SERIAL PRIMARY KEY,
      requester_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      target_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(requester_id, target_id),
      CHECK (requester_id <> target_id)
    )
  `

  // ---- Reports (moderation) ----
  await sql`
    CREATE TABLE IF NOT EXISTS reports (
      id SERIAL PRIMARY KEY,
      reporter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      target_type VARCHAR(20) NOT NULL,
      target_id INTEGER NOT NULL,
      reason TEXT NOT NULL DEFAULT '',
      status VARCHAR(20) NOT NULL DEFAULT 'pending',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `

  console.log("[v0] v2 migration complete.")
}

main().catch((err) => {
  console.error("[v0] Migration failed:", err)
  process.exit(1)
})
