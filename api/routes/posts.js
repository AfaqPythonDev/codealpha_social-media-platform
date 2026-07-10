import { Router } from "express"
import { sql } from "../lib/db.js"
import { requireAuth } from "../lib/auth.js"

const router = Router()

const POST_SELECT = (userId) => sql`
  SELECT
    p.id, p.caption, p.image_url, p.created_at,
    u.id AS user_id, u.username, u.full_name, u.avatar_url,
    (SELECT COUNT(*)::int FROM likes l WHERE l.post_id = p.id) AS like_count,
    (SELECT COUNT(*)::int FROM comments c WHERE c.post_id = p.id) AS comment_count,
    EXISTS(SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = ${userId}) AS liked_by_me
  FROM posts p
  JOIN users u ON u.id = p.user_id
  WHERE u.is_banned = FALSE
  ORDER BY p.created_at DESC
  LIMIT 50
`

// Feed
router.get("/", requireAuth, async (req, res) => {
  try {
    const posts = await POST_SELECT(req.user.id)
    res.json({ posts })
  } catch (err) {
    console.error("[v0] Feed error:", err)
    res.status(500).json({ error: "Failed to load feed" })
  }
})

// Create post
router.post("/", requireAuth, async (req, res) => {
  try {
    const { caption, imageUrl } = req.body || {}
    if (!caption?.trim() && !imageUrl?.trim()) {
      return res.status(400).json({ error: "Post needs a caption or an image" })
    }
    if (caption && caption.length > 2200) {
      return res.status(400).json({ error: "Caption is too long (max 2200 chars)" })
    }
    const rows = await sql`
      INSERT INTO posts (user_id, caption, image_url)
      VALUES (${req.user.id}, ${caption?.trim() || ""}, ${imageUrl?.trim() || ""})
      RETURNING id
    `
    res.json({ ok: true, id: rows[0].id })
  } catch (err) {
    console.error("[v0] Create post error:", err)
    res.status(500).json({ error: "Failed to create post" })
  }
})

// Delete own post
router.delete("/:id", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id)
    const rows = await sql`SELECT user_id FROM posts WHERE id = ${id}`
    if (rows.length === 0) return res.status(404).json({ error: "Post not found" })
    if (rows[0].user_id !== req.user.id && !req.user.is_admin) {
      return res.status(403).json({ error: "You can only delete your own posts" })
    }
    await sql`DELETE FROM posts WHERE id = ${id}`
    res.json({ ok: true })
  } catch (err) {
    console.error("[v0] Delete post error:", err)
    res.status(500).json({ error: "Failed to delete post" })
  }
})

// Toggle like
router.post("/:id/like", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id)
    const existing = await sql`SELECT id FROM likes WHERE post_id = ${id} AND user_id = ${req.user.id}`
    let liked
    if (existing.length > 0) {
      await sql`DELETE FROM likes WHERE post_id = ${id} AND user_id = ${req.user.id}`
      liked = false
    } else {
      await sql`INSERT INTO likes (post_id, user_id) VALUES (${id}, ${req.user.id}) ON CONFLICT DO NOTHING`
      liked = true
      const owner = await sql`SELECT user_id FROM posts WHERE id = ${id}`
      if (owner.length > 0 && owner[0].user_id !== req.user.id) {
        await sql`INSERT INTO notifications (user_id, actor_id, type, post_id) VALUES (${owner[0].user_id}, ${req.user.id}, 'like', ${id})`
      }
    }
    const count = await sql`SELECT COUNT(*)::int AS c FROM likes WHERE post_id = ${id}`
    res.json({ liked, likeCount: count[0].c })
  } catch (err) {
    console.error("[v0] Like error:", err)
    res.status(500).json({ error: "Failed to update like" })
  }
})

// Comments for a post
router.get("/:id/comments", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id)
    const comments = await sql`
      SELECT c.id, c.content, c.created_at, u.id AS user_id, u.username, u.avatar_url
      FROM comments c JOIN users u ON u.id = c.user_id
      WHERE c.post_id = ${id}
      ORDER BY c.created_at ASC
      LIMIT 200
    `
    res.json({ comments })
  } catch (err) {
    console.error("[v0] Comments error:", err)
    res.status(500).json({ error: "Failed to load comments" })
  }
})

// Add comment
router.post("/:id/comments", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id)
    const { content } = req.body || {}
    if (!content?.trim()) return res.status(400).json({ error: "Comment cannot be empty" })
    if (content.length > 1000) return res.status(400).json({ error: "Comment is too long" })

    const rows = await sql`
      INSERT INTO comments (post_id, user_id, content)
      VALUES (${id}, ${req.user.id}, ${content.trim()})
      RETURNING id, content, created_at
    `
    const owner = await sql`SELECT user_id FROM posts WHERE id = ${id}`
    if (owner.length > 0 && owner[0].user_id !== req.user.id) {
      await sql`INSERT INTO notifications (user_id, actor_id, type, post_id) VALUES (${owner[0].user_id}, ${req.user.id}, 'comment', ${id})`
    }
    res.json({
      comment: {
        ...rows[0],
        user_id: req.user.id,
        username: req.user.username,
        avatar_url: req.user.avatar_url,
      },
    })
  } catch (err) {
    console.error("[v0] Add comment error:", err)
    res.status(500).json({ error: "Failed to add comment" })
  }
})

// Delete comment (own or admin)
router.delete("/comments/:commentId", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.commentId)
    const rows = await sql`SELECT user_id FROM comments WHERE id = ${id}`
    if (rows.length === 0) return res.status(404).json({ error: "Comment not found" })
    if (rows[0].user_id !== req.user.id && !req.user.is_admin) {
      return res.status(403).json({ error: "You can only delete your own comments" })
    }
    await sql`DELETE FROM comments WHERE id = ${id}`
    res.json({ ok: true })
  } catch (err) {
    console.error("[v0] Delete comment error:", err)
    res.status(500).json({ error: "Failed to delete comment" })
  }
})

export default router
