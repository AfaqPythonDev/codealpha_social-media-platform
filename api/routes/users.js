import { Router } from "express"
import { sql } from "../lib/db.js"
import { requireAuth } from "../lib/auth.js"

const router = Router()

// Suggested users (not followed yet)
router.get("/suggestions", requireAuth, async (req, res) => {
  try {
    const users = await sql`
      SELECT u.id, u.username, u.full_name, u.avatar_url,
        (SELECT COUNT(*)::int FROM follows f WHERE f.following_id = u.id) AS follower_count
      FROM users u
      WHERE u.id <> ${req.user.id}
        AND u.is_banned = FALSE
        AND NOT EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = ${req.user.id} AND f.following_id = u.id)
      ORDER BY follower_count DESC, u.created_at DESC
      LIMIT 5
    `
    res.json({ users })
  } catch (err) {
    console.error("[v0] Suggestions error:", err)
    res.status(500).json({ error: "Failed to load suggestions" })
  }
})

// Search users
router.get("/search", requireAuth, async (req, res) => {
  try {
    const q = (req.query.q || "").toString().trim()
    if (!q) return res.json({ users: [] })
    const pattern = `%${q}%`
    const users = await sql`
      SELECT id, username, full_name, avatar_url
      FROM users
      WHERE (username ILIKE ${pattern} OR full_name ILIKE ${pattern}) AND is_banned = FALSE
      ORDER BY username ASC
      LIMIT 20
    `
    res.json({ users })
  } catch (err) {
    console.error("[v0] Search error:", err)
    res.status(500).json({ error: "Search failed" })
  }
})

// Notifications
router.get("/notifications", requireAuth, async (req, res) => {
  try {
    const notifications = await sql`
      SELECT n.id, n.type, n.post_id, n.is_read, n.created_at,
        u.username AS actor_username, u.avatar_url AS actor_avatar
      FROM notifications n
      JOIN users u ON u.id = n.actor_id
      WHERE n.user_id = ${req.user.id}
      ORDER BY n.created_at DESC
      LIMIT 30
    `
    await sql`UPDATE notifications SET is_read = TRUE WHERE user_id = ${req.user.id} AND is_read = FALSE`
    res.json({ notifications })
  } catch (err) {
    console.error("[v0] Notifications error:", err)
    res.status(500).json({ error: "Failed to load notifications" })
  }
})

router.get("/notifications/unread-count", requireAuth, async (req, res) => {
  try {
    const rows = await sql`SELECT COUNT(*)::int AS c FROM notifications WHERE user_id = ${req.user.id} AND is_read = FALSE`
    res.json({ count: rows[0].c })
  } catch {
    res.json({ count: 0 })
  }
})

// Update own profile
router.put("/me", requireAuth, async (req, res) => {
  try {
    const { fullName, bio, avatarUrl } = req.body || {}
    if (bio && bio.length > 300) return res.status(400).json({ error: "Bio is too long (max 300 chars)" })
    if (fullName && fullName.length > 100) return res.status(400).json({ error: "Name is too long" })
    const rows = await sql`
      UPDATE users
      SET full_name = ${fullName ?? req.user.full_name},
          bio = ${bio ?? req.user.bio},
          avatar_url = ${avatarUrl ?? req.user.avatar_url}
      WHERE id = ${req.user.id}
      RETURNING id, username, email, full_name, bio, avatar_url, is_admin
    `
    res.json({ user: rows[0] })
  } catch (err) {
    console.error("[v0] Update profile error:", err)
    res.status(500).json({ error: "Failed to update profile" })
  }
})

// Get profile by username
router.get("/:username", requireAuth, async (req, res) => {
  try {
    const username = req.params.username.toLowerCase()
    const rows = await sql`
      SELECT u.id, u.username, u.full_name, u.bio, u.avatar_url, u.is_admin, u.created_at,
        (SELECT COUNT(*)::int FROM posts p WHERE p.user_id = u.id) AS post_count,
        (SELECT COUNT(*)::int FROM follows f WHERE f.following_id = u.id) AS follower_count,
        (SELECT COUNT(*)::int FROM follows f WHERE f.follower_id = u.id) AS following_count,
        EXISTS(SELECT 1 FROM follows f WHERE f.follower_id = ${req.user.id} AND f.following_id = u.id) AS followed_by_me
      FROM users u
      WHERE u.username = ${username} AND u.is_banned = FALSE
    `
    if (rows.length === 0) return res.status(404).json({ error: "User not found" })

    const posts = await sql`
      SELECT p.id, p.caption, p.image_url, p.created_at,
        (SELECT COUNT(*)::int FROM likes l WHERE l.post_id = p.id) AS like_count,
        (SELECT COUNT(*)::int FROM comments c WHERE c.post_id = p.id) AS comment_count
      FROM posts p
      WHERE p.user_id = ${rows[0].id}
      ORDER BY p.created_at DESC
    `
    res.json({ profile: rows[0], posts })
  } catch (err) {
    console.error("[v0] Profile error:", err)
    res.status(500).json({ error: "Failed to load profile" })
  }
})

// Toggle follow
router.post("/:username/follow", requireAuth, async (req, res) => {
  try {
    const username = req.params.username.toLowerCase()
    const rows = await sql`SELECT id FROM users WHERE username = ${username}`
    if (rows.length === 0) return res.status(404).json({ error: "User not found" })
    const targetId = rows[0].id
    if (targetId === req.user.id) return res.status(400).json({ error: "You cannot follow yourself" })

    const existing = await sql`SELECT id FROM follows WHERE follower_id = ${req.user.id} AND following_id = ${targetId}`
    let following
    if (existing.length > 0) {
      await sql`DELETE FROM follows WHERE follower_id = ${req.user.id} AND following_id = ${targetId}`
      following = false
    } else {
      await sql`INSERT INTO follows (follower_id, following_id) VALUES (${req.user.id}, ${targetId}) ON CONFLICT DO NOTHING`
      await sql`INSERT INTO notifications (user_id, actor_id, type) VALUES (${targetId}, ${req.user.id}, 'follow')`
      following = true
    }
    const count = await sql`SELECT COUNT(*)::int AS c FROM follows WHERE following_id = ${targetId}`
    res.json({ following, followerCount: count[0].c })
  } catch (err) {
    console.error("[v0] Follow error:", err)
    res.status(500).json({ error: "Failed to update follow" })
  }
})

// Followers / following lists
router.get("/:username/followers", requireAuth, async (req, res) => {
  try {
    const username = req.params.username.toLowerCase()
    const users = await sql`
      SELECT u.id, u.username, u.full_name, u.avatar_url
      FROM follows f
      JOIN users target ON target.username = ${username}
      JOIN users u ON u.id = f.follower_id
      WHERE f.following_id = target.id
      ORDER BY f.created_at DESC LIMIT 100
    `
    res.json({ users })
  } catch (err) {
    res.status(500).json({ error: "Failed to load followers" })
  }
})

router.get("/:username/following", requireAuth, async (req, res) => {
  try {
    const username = req.params.username.toLowerCase()
    const users = await sql`
      SELECT u.id, u.username, u.full_name, u.avatar_url
      FROM follows f
      JOIN users source ON source.username = ${username}
      JOIN users u ON u.id = f.following_id
      WHERE f.follower_id = source.id
      ORDER BY f.created_at DESC LIMIT 100
    `
    res.json({ users })
  } catch (err) {
    res.status(500).json({ error: "Failed to load following" })
  }
})

export default router
