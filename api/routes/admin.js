import { Router } from "express"
import { sql } from "../lib/db.js"
import { requireAuth, requireAdmin } from "../lib/auth.js"

const router = Router()

router.use(requireAuth, requireAdmin)

// Dashboard stats
router.get("/stats", async (req, res) => {
  try {
    const [users, posts, comments, likes, banned] = await Promise.all([
      sql`SELECT COUNT(*)::int AS c FROM users`,
      sql`SELECT COUNT(*)::int AS c FROM posts`,
      sql`SELECT COUNT(*)::int AS c FROM comments`,
      sql`SELECT COUNT(*)::int AS c FROM likes`,
      sql`SELECT COUNT(*)::int AS c FROM users WHERE is_banned = TRUE`,
    ])
    res.json({
      users: users[0].c,
      posts: posts[0].c,
      comments: comments[0].c,
      likes: likes[0].c,
      banned: banned[0].c,
    })
  } catch (err) {
    console.error("[v0] Admin stats error:", err)
    res.status(500).json({ error: "Failed to load stats" })
  }
})

// All users
router.get("/users", async (req, res) => {
  try {
    const users = await sql`
      SELECT u.id, u.username, u.email, u.full_name, u.avatar_url, u.is_admin, u.is_banned, u.created_at,
        (SELECT COUNT(*)::int FROM posts p WHERE p.user_id = u.id) AS post_count
      FROM users u
      ORDER BY u.created_at DESC
      LIMIT 200
    `
    res.json({ users })
  } catch (err) {
    console.error("[v0] Admin users error:", err)
    res.status(500).json({ error: "Failed to load users" })
  }
})

// Ban / unban user
router.post("/users/:id/ban", async (req, res) => {
  try {
    const id = Number(req.params.id)
    if (id === req.user.id) return res.status(400).json({ error: "You cannot ban yourself" })
    const rows = await sql`SELECT is_banned, is_admin FROM users WHERE id = ${id}`
    if (rows.length === 0) return res.status(404).json({ error: "User not found" })
    if (rows[0].is_admin) return res.status(400).json({ error: "Cannot ban another admin" })
    const newState = !rows[0].is_banned
    await sql`UPDATE users SET is_banned = ${newState} WHERE id = ${id}`
    res.json({ banned: newState })
  } catch (err) {
    console.error("[v0] Ban error:", err)
    res.status(500).json({ error: "Failed to update user" })
  }
})

// Delete user
router.delete("/users/:id", async (req, res) => {
  try {
    const id = Number(req.params.id)
    if (id === req.user.id) return res.status(400).json({ error: "You cannot delete yourself" })
    const rows = await sql`SELECT is_admin FROM users WHERE id = ${id}`
    if (rows.length === 0) return res.status(404).json({ error: "User not found" })
    if (rows[0].is_admin) return res.status(400).json({ error: "Cannot delete another admin" })
    await sql`DELETE FROM users WHERE id = ${id}`
    res.json({ ok: true })
  } catch (err) {
    console.error("[v0] Delete user error:", err)
    res.status(500).json({ error: "Failed to delete user" })
  }
})

// All posts
router.get("/posts", async (req, res) => {
  try {
    const posts = await sql`
      SELECT p.id, p.caption, p.image_url, p.created_at, u.username,
        (SELECT COUNT(*)::int FROM likes l WHERE l.post_id = p.id) AS like_count,
        (SELECT COUNT(*)::int FROM comments c WHERE c.post_id = p.id) AS comment_count
      FROM posts p JOIN users u ON u.id = p.user_id
      ORDER BY p.created_at DESC
      LIMIT 200
    `
    res.json({ posts })
  } catch (err) {
    console.error("[v0] Admin posts error:", err)
    res.status(500).json({ error: "Failed to load posts" })
  }
})

// Delete any post
router.delete("/posts/:id", async (req, res) => {
  try {
    await sql`DELETE FROM posts WHERE id = ${Number(req.params.id)}`
    res.json({ ok: true })
  } catch (err) {
    console.error("[v0] Admin delete post error:", err)
    res.status(500).json({ error: "Failed to delete post" })
  }
})

// All comments
router.get("/comments", async (req, res) => {
  try {
    const comments = await sql`
      SELECT c.id, c.content, c.created_at, u.username, c.post_id
      FROM comments c JOIN users u ON u.id = c.user_id
      ORDER BY c.created_at DESC
      LIMIT 200
    `
    res.json({ comments })
  } catch (err) {
    res.status(500).json({ error: "Failed to load comments" })
  }
})

// Delete any comment
router.delete("/comments/:id", async (req, res) => {
  try {
    await sql`DELETE FROM comments WHERE id = ${Number(req.params.id)}`
    res.json({ ok: true })
  } catch (err) {
    res.status(500).json({ error: "Failed to delete comment" })
  }
})

export default router
