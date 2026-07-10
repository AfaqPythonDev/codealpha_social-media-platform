import { Router } from "express"
import { sql } from "../lib/db.js"
import { requireAuth } from "../lib/auth.js"

const router = Router()

// Account-level insights for the logged-in user
router.get("/me", requireAuth, async (req, res) => {
  try {
    const uid = req.user.id
    const [totals, followerGrowth, topPosts, recentActivity] = await Promise.all([
      sql`
        SELECT
          (SELECT COUNT(*)::int FROM posts WHERE user_id = ${uid} AND is_archived = FALSE) AS posts,
          (SELECT COUNT(*)::int FROM follows WHERE following_id = ${uid}) AS followers,
          (SELECT COUNT(*)::int FROM follows WHERE follower_id = ${uid}) AS following,
          (SELECT COUNT(*)::int FROM likes l JOIN posts p ON p.id = l.post_id WHERE p.user_id = ${uid}) AS total_likes,
          (SELECT COUNT(*)::int FROM comments c JOIN posts p ON p.id = c.post_id WHERE p.user_id = ${uid}) AS total_comments,
          (SELECT COUNT(*)::int FROM post_views v JOIN posts p ON p.id = v.post_id WHERE p.user_id = ${uid}) AS total_views,
          (SELECT COUNT(*)::int FROM saved_posts s JOIN posts p ON p.id = s.post_id WHERE p.user_id = ${uid}) AS total_saves
      `,
      sql`
        SELECT DATE_TRUNC('day', created_at)::date AS day, COUNT(*)::int AS new_followers
        FROM follows WHERE following_id = ${uid} AND created_at > NOW() - INTERVAL '30 days'
        GROUP BY day ORDER BY day
      `,
      sql`
        SELECT p.id, p.caption, p.image_url, p.created_at,
          (SELECT COUNT(*)::int FROM likes l WHERE l.post_id = p.id) AS like_count,
          (SELECT COUNT(*)::int FROM comments c WHERE c.post_id = p.id) AS comment_count,
          (SELECT COUNT(*)::int FROM post_views v WHERE v.post_id = p.id) AS view_count,
          (SELECT COUNT(*)::int FROM saved_posts s WHERE s.post_id = p.id) AS save_count
        FROM posts p WHERE p.user_id = ${uid} AND p.is_archived = FALSE
        ORDER BY (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) DESC
        LIMIT 5
      `,
      sql`
        SELECT DATE_TRUNC('day', l.created_at)::date AS day, COUNT(*)::int AS likes
        FROM likes l JOIN posts p ON p.id = l.post_id
        WHERE p.user_id = ${uid} AND l.created_at > NOW() - INTERVAL '30 days'
        GROUP BY day ORDER BY day
      `,
    ])
    res.json({
      totals: totals[0],
      followerGrowth,
      topPosts,
      likeActivity: recentActivity,
    })
  } catch (err) {
    console.error("[v0] Insights error:", err)
    res.status(500).json({ error: "Failed to load insights" })
  }
})

// Per-post insights (own posts only)
router.get("/post/:id", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id)
    const rows = await sql`
      SELECT p.id, p.caption, p.image_url, p.created_at, p.user_id,
        (SELECT COUNT(*)::int FROM likes l WHERE l.post_id = p.id) AS like_count,
        (SELECT COUNT(*)::int FROM comments c WHERE c.post_id = p.id) AS comment_count,
        (SELECT COUNT(*)::int FROM post_views v WHERE v.post_id = p.id) AS view_count,
        (SELECT COUNT(*)::int FROM saved_posts s WHERE s.post_id = p.id) AS save_count
      FROM posts p WHERE p.id = ${id}
    `
    if (rows.length === 0) return res.status(404).json({ error: "Post not found" })
    if (rows[0].user_id !== req.user.id && !req.user.is_admin) {
      return res.status(403).json({ error: "You can only view insights for your own posts" })
    }
    res.json({ post: rows[0] })
  } catch (err) {
    res.status(500).json({ error: "Failed to load post insights" })
  }
})

export default router
