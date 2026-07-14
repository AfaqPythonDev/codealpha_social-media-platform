import { Router } from "express"
import { sql } from "../lib/db.js"
import { requireAuth } from "../lib/auth.js"

const router = Router()

/* Toggle like on a comment */
router.post("/:id(\\d+)/like", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id)
    const exists = await sql`SELECT id FROM comments WHERE id = ${id}`
    if (exists.length === 0) return res.status(404).json({ error: "Comment not found" })

    const existing = await sql`SELECT id FROM comment_likes WHERE comment_id = ${id} AND user_id = ${req.user.id}`
    let liked
    if (existing.length > 0) {
      await sql`DELETE FROM comment_likes WHERE comment_id = ${id} AND user_id = ${req.user.id}`
      liked = false
    } else {
      await sql`INSERT INTO comment_likes (comment_id, user_id) VALUES (${id}, ${req.user.id}) ON CONFLICT DO NOTHING`
      liked = true
    }
    const count = await sql`SELECT COUNT(*)::int AS c FROM comment_likes WHERE comment_id = ${id}`
    res.json({ liked, likeCount: count[0].c })
  } catch (err) {
    console.error("[v0] Comment like error:", err)
    res.status(500).json({ error: "Failed to update comment like" })
  }
})

/* Delete a comment (author, post owner, or admin). Replies cascade-delete. */
router.delete("/:id(\\d+)", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id)
    const rows = await sql`
      SELECT c.user_id, p.user_id AS post_owner_id, p.id AS post_id
      FROM comments c JOIN posts p ON p.id = c.post_id
      WHERE c.id = ${id}
    `
    if (rows.length === 0) return res.status(404).json({ error: "Comment not found" })
    const canDelete = rows[0].user_id === req.user.id || rows[0].post_owner_id === req.user.id || req.user.is_admin
    if (!canDelete) return res.status(403).json({ error: "You cannot delete this comment" })
    await sql`DELETE FROM comments WHERE id = ${id}`
    const count = await sql`SELECT COUNT(*)::int AS c FROM comments WHERE post_id = ${rows[0].post_id}`
    res.json({ ok: true, commentCount: count[0].c })
  } catch (err) {
    console.error("[v0] Delete comment error:", err)
    res.status(500).json({ error: "Failed to delete comment" })
  }
})

/* Pin / unpin a top-level comment — post/reel owner only (server-side check) */
router.put("/:id(\\d+)/pin", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id)
    const rows = await sql`
      SELECT c.is_pinned, c.parent_comment_id, p.user_id AS post_owner_id
      FROM comments c JOIN posts p ON p.id = c.post_id
      WHERE c.id = ${id}
    `
    if (rows.length === 0) return res.status(404).json({ error: "Comment not found" })
    if (rows[0].post_owner_id !== req.user.id && !req.user.is_admin) {
      return res.status(403).json({ error: "Only the post owner can pin comments" })
    }
    if (rows[0].parent_comment_id) {
      return res.status(400).json({ error: "Replies cannot be pinned" })
    }
    const newState = !rows[0].is_pinned
    await sql`UPDATE comments SET is_pinned = ${newState} WHERE id = ${id}`
    res.json({ pinned: newState })
  } catch (err) {
    console.error("[v0] Pin comment error:", err)
    res.status(500).json({ error: "Failed to pin comment" })
  }
})

export default router
