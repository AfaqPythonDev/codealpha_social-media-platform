import { Router } from "express"
import { sql } from "../lib/db.js"
import { requireAuth } from "../lib/auth.js"

const router = Router()

// A "reel" is a post whose primary media is a video.
const IS_VIDEO_SQL = `(
  p.image_url ILIKE '%.mp4' OR p.image_url ILIKE '%.webm' OR p.image_url ILIKE '%.mov'
  OR p.image_url LIKE 'data:video%'
)`

// Base SELECT for reels visible to the viewer ($1 = viewer id).
// Mirrors posts.js visibility rules and adds follow state for the Follow button.
const REEL_SELECT = `
  SELECT
    p.id, p.caption, p.image_url, p.location, p.created_at, p.comments_enabled, p.hide_likes,
    u.id AS user_id, u.username, u.full_name, u.avatar_url,
    (SELECT COUNT(*)::int FROM likes l WHERE l.post_id = p.id) AS like_count,
    (SELECT COUNT(*)::int FROM comments c WHERE c.post_id = p.id) AS comment_count,
    EXISTS(SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = $1) AS liked_by_me,
    EXISTS(SELECT 1 FROM saved_posts s WHERE s.post_id = p.id AND s.user_id = $1) AS saved_by_me,
    EXISTS(SELECT 1 FROM follows f WHERE f.follower_id = $1 AND f.following_id = u.id) AS followed_by_me
  FROM posts p
  JOIN users u ON u.id = p.user_id
  WHERE p.is_archived = FALSE
    AND ${IS_VIDEO_SQL}
    AND u.is_banned = FALSE AND u.is_deactivated = FALSE
    AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = $1 AND b.blocked_id = u.id) OR (b.blocker_id = u.id AND b.blocked_id = $1))
    AND (u.is_private = FALSE OR u.id = $1 OR EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = $1 AND f.following_id = u.id))
`

// Reels queue: general recommendation feed (most engaged first, then recent).
// ?after=:id  → the reel the user entered from (excluded, it's already shown)
// ?exclude=1,2,3 → ids already loaded on the client (infinite scroll)
router.get("/feed", requireAuth, async (req, res) => {
  try {
    const excludeIds = String(req.query.exclude || "")
      .split(",")
      .map((s) => Number(s))
      .filter((n) => Number.isInteger(n) && n > 0)
      .slice(0, 200)
    const after = Number(req.query.after)
    if (Number.isInteger(after) && after > 0 && !excludeIds.includes(after)) excludeIds.push(after)

    const params = [req.user.id]
    let excludeWhere = ""
    if (excludeIds.length > 0) {
      params.push(excludeIds)
      excludeWhere = `AND p.id <> ALL($2::int[])`
    }
    const reels = await sql.query(
      `${REEL_SELECT} ${excludeWhere}
       ORDER BY (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) + (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) DESC,
                p.created_at DESC
       LIMIT 10`,
      params,
    )
    res.json({ reels })
  } catch (err) {
    console.error("[v0] Reels feed error:", err)
    res.status(500).json({ error: "Failed to load reels" })
  }
})

// Single reel (entry point when clicking a video in the home feed)
router.get("/:id(\\d+)", requireAuth, async (req, res) => {
  try {
    const rows = await sql.query(`${REEL_SELECT} AND p.id = $2 LIMIT 1`, [req.user.id, Number(req.params.id)])
    if (rows.length === 0) return res.status(404).json({ error: "This Reel is no longer available" })
    res.json({ reel: rows[0] })
  } catch (err) {
    console.error("[v0] Single reel error:", err)
    res.status(500).json({ error: "Failed to load reel" })
  }
})

export default router
