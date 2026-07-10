import { neon } from "@neondatabase/serverless"
import bcrypt from "bcryptjs"

const sql = neon(process.env.DATABASE_URL)

async function main() {
  console.log("[v0] Creating tables...")

  await sql`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username VARCHAR(30) UNIQUE NOT NULL,
      email VARCHAR(255) UNIQUE NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      full_name VARCHAR(100) NOT NULL DEFAULT '',
      bio TEXT NOT NULL DEFAULT '',
      avatar_url TEXT NOT NULL DEFAULT '',
      is_admin BOOLEAN NOT NULL DEFAULT FALSE,
      is_banned BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `

  await sql`
    CREATE TABLE IF NOT EXISTS posts (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      caption TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `

  await sql`
    CREATE TABLE IF NOT EXISTS comments (
      id SERIAL PRIMARY KEY,
      post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `

  await sql`
    CREATE TABLE IF NOT EXISTS likes (
      id SERIAL PRIMARY KEY,
      post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(post_id, user_id)
    )
  `

  await sql`
    CREATE TABLE IF NOT EXISTS follows (
      id SERIAL PRIMARY KEY,
      follower_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      following_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(follower_id, following_id),
      CHECK (follower_id <> following_id)
    )
  `

  await sql`
    CREATE TABLE IF NOT EXISTS notifications (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      actor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type VARCHAR(20) NOT NULL,
      post_id INTEGER REFERENCES posts(id) ON DELETE CASCADE,
      is_read BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `

  await sql`CREATE INDEX IF NOT EXISTS idx_posts_user ON posts(user_id)`
  await sql`CREATE INDEX IF NOT EXISTS idx_posts_created ON posts(created_at DESC)`
  await sql`CREATE INDEX IF NOT EXISTS idx_comments_post ON comments(post_id)`
  await sql`CREATE INDEX IF NOT EXISTS idx_likes_post ON likes(post_id)`
  await sql`CREATE INDEX IF NOT EXISTS idx_follows_follower ON follows(follower_id)`
  await sql`CREATE INDEX IF NOT EXISTS idx_follows_following ON follows(following_id)`
  await sql`CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id)`

  console.log("[v0] Tables created. Seeding admin account...")

  const adminPassword = await bcrypt.hash("Admin@123", 10)
  await sql`
    INSERT INTO users (username, email, password_hash, full_name, bio, is_admin)
    VALUES ('admin', 'admin@vibegram.app', ${adminPassword}, 'VibeGram Admin', 'Official admin account', TRUE)
    ON CONFLICT (username) DO NOTHING
  `

  console.log("[v0] Done. Admin login: admin@vibegram.app / Admin@123")
}

main().catch((err) => {
  console.error("[v0] Setup failed:", err)
  process.exit(1)
})
