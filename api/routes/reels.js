import { Router } from "express"
import { sql } from "../lib/db.js"
import { requireAuth } from "../lib/auth.js"
import { storeMediaIfDataUrl } from "../lib/media.js"

const router = Router()
const audioRouter = Router()

// ---------- helpers (mirrors posts.js conventions) ----------

function parseHashtags(caption = "") {
  const matches = caption.match(/#([\p{L}\p{N}_]{1,79})/gu) || []
  return [...new Set(matches.map((m) => m.slice(1).toLowerCase()))].slice(0, 30)
}

async function syncHashtags(postId, caption) {
  await sql`DELETE FROM post_hashtags WHERE post_id = ${postId}`
  for (const tag of parseHashtags(caption)) {
    await sql`INSERT INTO post_hashtags (post_id, tag) VALUES (${postId}, ${tag}) ON CONFLICT DO NOTHING`
  }
}

async function syncTaggedUsers(postId, usernames, actorId) {
  await sql`DELETE FROM post_tags WHERE post_id = ${postId}`
  if (!Array.isArray(usernames)) return
  for (const raw of usernames.slice(0, 20)) {
    const uname = String(raw).replace(/^@/, "").toLowerCase().trim()
    if (!uname) continue
    const rows = await sql`SELECT id FROM users WHERE username = ${uname} AND is_banned = FALSE`
    if (rows.length > 0 && rows[0].id !== actorId) {
      await sql`INSERT INTO post_tags (post_id, user_id) VALUES (${postId}, ${rows[0].id}) ON CONFLICT DO NOTHING`
      await sql`INSERT INTO notifications (user_id, actor_id, type, post_id) VALUES (${rows[0].id}, ${actorId}, 'tag', ${postId})`
    }
  }
}

// Base SELECT for reels visible to viewer $1 (same visibility rules as posts).
const REEL_SELECT = `
  SELECT
    p.id, p.caption, p.image_url, p.location, p.created_at, p.comments_enabled, p.hide_likes,
    p.cover_url, p.allow_remix, p.audio_id,
    u.id AS user_id, u.username, u.full_name, u.avatar_url,
    a.title AS audio_title, a.artist_name AS audio_artist,
    (SELECT COUNT(*)::int FROM likes l WHERE l.post_id = p.id) AS like_count,
    (SELECT COUNT(*)::int FROM comments c WHERE c.post_id = p.id) AS comment_count,
    (SELECT COUNT(*)::int FROM post_views v WHERE v.post_id = p.id) AS view_count,
    EXISTS(SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = $1) AS liked_by_me,
    EXISTS(SELECT 1 FROM saved_posts s WHERE s.post_id = p.id AND s.user_id = $1) AS saved_by_me,
    EXISTS(SELECT 1 FROM follows f WHERE f.follower_id = $1 AND f.following_id = u.id) AS following_author,
    COALESCE((SELECT JSON_AGG(JSON_BUILD_OBJECT('url', rc.url, 'trimStart', rc.trim_start, 'trimEnd', rc.trim_end, 'speed', rc.speed) ORDER BY rc.position)
      FROM reel_clips rc WHERE rc.post_id = p.id), '[]') AS clips,
    COALESCE((SELECT JSON_AGG(JSON_BUILD_OBJECT('type', ro.type, 'content', ro.content, 'data', ro.data, 'visibleFrom', ro.visible_from, 'visibleTo', ro.visible_to, 'position', ro.position))
      FROM reel_overlays ro WHERE ro.post_id = p.id), '[]') AS overlays
  FROM posts p
  JOIN users u ON u.id = p.user_id
  LEFT JOIN audio_tracks a ON a.id = p.audio_id
  WHERE p.is_reel = TRUE AND p.is_archived = FALSE
    AND u.is_banned = FALSE AND u.is_deactivated = FALSE
    AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = $1 AND b.blocked_id = u.id) OR (b.blocker_id = u.id AND b.blocked_id = $1))
    AND (u.is_private = FALSE OR u.id = $1 OR EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = $1 AND f.following_id = u.id))
`

// ---------- feed ----------

// GET /api/reels/feed?after=:id&exclude=1,2,3
// Queue = recommendation feed (recent, excluding already-seen ids).
router.get("/feed", requireAuth, async (req, res) => {
  try {
    const exclude = String(req.query.exclude || "")
      .split(",")
      .map((n) => Number(n))
      .filter((n) => Number.isInteger(n) && n > 0)
    const after = Number(req.query.after) || 0
    if (after && !exclude.includes(after)) exclude.push(after)

    const reels = await sql.query(
      `${REEL_SELECT}
       AND NOT EXISTS (SELECT 1 FROM mutes m WHERE m.muter_id = $1 AND m.muted_id = u.id)
       ${exclude.length ? `AND p.id <> ALL($2::int[])` : ""}
       ORDER BY p.created_at DESC LIMIT 5`,
      exclude.length ? [req.user.id, exclude] : [req.user.id],
    )
    res.json({ reels })
  } catch (err) {
    console.error("[v0] Reels feed error:", err)
    res.status(500).json({ error: "Failed to load reels" })
  }
})

// ---------- single reel ----------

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

// ---------- create ----------

const MAX_VIDEO_CHARS = 28_500_000 // ~20MB binary per clip (base64 data URL)
const MAX_IMAGE_CHARS = 4_000_000

router.post("/", requireAuth, async (req, res) => {
  try {
    const {
      clips,
      coverImageUrl,
      caption,
      location,
      taggedUsers,
      overlays,
      audio,
      alsoShareToFeed,
      hideLikeCount,
      commentsOff,
      allowRemix,
    } = req.body || {}

    if (!Array.isArray(clips) || clips.length === 0) {
      return res.status(400).json({ error: "A Reel needs at least one video clip" })
    }
    if (clips.length > 5) return res.status(400).json({ error: "Maximum 5 clips per Reel" })
    if (caption && caption.length > 2200) return res.status(400).json({ error: "Caption is too long (max 2200 chars)" })

    for (const clip of clips) {
      const url = clip?.url
      if (typeof url !== "string" || !/^(data:video\/(mp4|webm|quicktime);base64,|https?:\/\/|\/)/.test(url)) {
        return res.status(400).json({ error: "Unsupported clip format" })
      }
      if (url.length > MAX_VIDEO_CHARS) {
        return res.status(400).json({ error: "A clip is too large. Try a shorter or smaller video." })
      }
    }
    if (coverImageUrl && String(coverImageUrl).length > MAX_IMAGE_CHARS) {
      return res.status(400).json({ error: "Cover image is too large" })
    }

    // Upload base64 media to Blob storage so the DB stores small URLs
    const clipUrls = await Promise.all(clips.map((c) => storeMediaIfDataUrl(c.url, "reels")))
    const coverUrl = coverImageUrl ? await storeMediaIfDataUrl(coverImageUrl, "reels/covers") : ""

    // Audio: reuse an existing track ("Use this audio") or create an Original Audio track
    let audioId = null
    if (audio?.trackId) {
      const track = await sql`SELECT id FROM audio_tracks WHERE id = ${Number(audio.trackId)}`
      if (track.length > 0) audioId = track[0].id
    }
    if (!audioId) {
      const track = await sql`
        INSERT INTO audio_tracks (title, artist_name, owner_user_id)
        VALUES (${audio?.title ? String(audio.title).slice(0, 150) : "Original Audio"}, ${req.user.username}, ${req.user.id})
        RETURNING id
      `
      audioId = track[0].id
    }

    const rows = await sql`
      INSERT INTO posts (user_id, caption, image_url, location, comments_enabled, hide_likes, is_reel, audio_id, cover_url, allow_remix, reel_in_feed)
      VALUES (
        ${req.user.id}, ${caption?.trim() || ""}, ${clipUrls[0]}, ${(location || "").slice(0, 120)},
        ${commentsOff !== true}, ${hideLikeCount === true}, TRUE, ${audioId}, ${coverUrl},
        ${allowRemix !== false}, ${alsoShareToFeed !== false}
      )
      RETURNING id
    `
    const postId = rows[0].id

    for (let i = 0; i < clipUrls.length; i++) {
      const c = clips[i]
      const dur = (v, max) => Math.max(0, Math.min(Number(v) || 0, max))
      await sql`
        INSERT INTO reel_clips (post_id, url, position, trim_start, trim_end, speed)
        VALUES (${postId}, ${clipUrls[i]}, ${i}, ${dur(c.trimStart, 600)}, ${dur(c.trimEnd, 600)}, ${Math.max(0.3, Math.min(Number(c.speed) || 1, 3))})
      `
    }

    if (Array.isArray(overlays)) {
      for (const o of overlays.slice(0, 20)) {
        // Clamp timing to sane bounds; the player also clamps to actual duration
        const from = Math.max(0, Math.min(Number(o.visibleFrom) || 0, 600))
        const to = Math.max(from, Math.min(Number(o.visibleTo) || 0, 600))
        await sql`
          INSERT INTO reel_overlays (post_id, type, content, data, visible_from, visible_to, position)
          VALUES (${postId}, ${String(o.type || "text").slice(0, 20)}, ${String(o.content || "").slice(0, 500)},
                  ${JSON.stringify(o.data || {})}, ${from}, ${to}, ${JSON.stringify(o.position || {})})
        `
      }
    }

    await syncHashtags(postId, caption || "")
    await syncTaggedUsers(postId, taggedUsers, req.user.id)
    res.json({ ok: true, id: postId })
  } catch (err) {
    console.error("[v0] Create reel error:", err)
    res.status(500).json({ error: "Failed to publish Reel" })
  }
})

// ---------- interactions (reels are posts, so reuse the same tables) ----------

router.post("/:id(\\d+)/like", requireAuth, async (req, res) => {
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
        const prefs = await sql`SELECT notif_prefs FROM users WHERE id = ${owner[0].user_id}`
        if (prefs[0]?.notif_prefs?.likes !== false) {
          await sql`INSERT INTO notifications (user_id, actor_id, type, post_id) VALUES (${owner[0].user_id}, ${req.user.id}, 'like', ${id})`
        }
      }
    }
    const count = await sql`SELECT COUNT(*)::int AS c FROM likes WHERE post_id = ${id}`
    res.json({ liked, likeCount: count[0].c })
  } catch (err) {
    console.error("[v0] Reel like error:", err)
    res.status(500).json({ error: "Failed to update like" })
  }
})

router.post("/:id(\\d+)/save", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id)
    const existing = await sql`SELECT id FROM saved_posts WHERE post_id = ${id} AND user_id = ${req.user.id}`
    let saved
    if (existing.length > 0) {
      await sql`DELETE FROM saved_posts WHERE post_id = ${id} AND user_id = ${req.user.id}`
      saved = false
    } else {
      await sql`INSERT INTO saved_posts (post_id, user_id) VALUES (${id}, ${req.user.id}) ON CONFLICT DO NOTHING`
      saved = true
    }
    res.json({ saved })
  } catch (err) {
    res.status(500).json({ error: "Failed to save reel" })
  }
})

router.post("/:id(\\d+)/view", requireAuth, async (req, res) => {
  try {
    await sql`INSERT INTO post_views (post_id, viewer_id) VALUES (${Number(req.params.id)}, ${req.user.id}) ON CONFLICT DO NOTHING`
    res.json({ ok: true })
  } catch {
    res.json({ ok: true })
  }
})

// ---------- comments ----------

router.get("/:id(\\d+)/comments", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id)
    const comments = await sql`
      SELECT c.id, c.content, c.created_at, c.parent_comment_id, u.id AS user_id, u.username, u.avatar_url,
        (SELECT COUNT(*)::int FROM comment_likes cl WHERE cl.comment_id = c.id) AS like_count,
        EXISTS(SELECT 1 FROM comment_likes cl WHERE cl.comment_id = c.id AND cl.user_id = ${req.user.id}) AS liked_by_me
      FROM comments c JOIN users u ON u.id = c.user_id
      WHERE c.post_id = ${id}
        AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = ${req.user.id} AND b.blocked_id = u.id) OR (b.blocker_id = u.id AND b.blocked_id = ${req.user.id}))
      ORDER BY c.created_at ASC
      LIMIT 200
    `
    res.json({ comments })
  } catch (err) {
    console.error("[v0] Reel comments error:", err)
    res.status(500).json({ error: "Failed to load comments" })
  }
})

router.post("/:id(\\d+)/comments", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id)
    const { content, parentCommentId } = req.body || {}
    if (!content?.trim()) return res.status(400).json({ error: "Comment cannot be empty" })
    if (content.length > 1000) return res.status(400).json({ error: "Comment is too long" })

    const post = await sql`SELECT user_id, comments_enabled FROM posts WHERE id = ${id}`
    if (post.length === 0) return res.status(404).json({ error: "Reel not found" })
    if (!post[0].comments_enabled) return res.status(403).json({ error: "Comments are turned off for this Reel" })

    // Validate reply parent belongs to the same reel
    let parentId = null
    if (parentCommentId) {
      const parent = await sql`SELECT id FROM comments WHERE id = ${Number(parentCommentId)} AND post_id = ${id}`
      if (parent.length > 0) parentId = parent[0].id
    }

    const rows = await sql`
      INSERT INTO comments (post_id, user_id, content, parent_comment_id)
      VALUES (${id}, ${req.user.id}, ${content.trim()}, ${parentId})
      RETURNING id, content, created_at, parent_comment_id
    `
    if (post[0].user_id !== req.user.id) {
      const prefs = await sql`SELECT notif_prefs FROM users WHERE id = ${post[0].user_id}`
      if (prefs[0]?.notif_prefs?.comments !== false) {
        await sql`INSERT INTO notifications (user_id, actor_id, type, post_id) VALUES (${post[0].user_id}, ${req.user.id}, 'comment', ${id})`
      }
    }
    res.json({
      comment: { ...rows[0], user_id: req.user.id, username: req.user.username, avatar_url: req.user.avatar_url },
    })
  } catch (err) {
    console.error("[v0] Reel add comment error:", err)
    res.status(500).json({ error: "Failed to add comment" })
  }
})

// POST /api/reels/comments/:commentId/like — toggle a like on a comment
router.post("/comments/:commentId(\\d+)/like", requireAuth, async (req, res) => {
  try {
    const commentId = Number(req.params.commentId)
    const comment = await sql`SELECT id, user_id FROM comments WHERE id = ${commentId}`
    if (comment.length === 0) return res.status(404).json({ error: "Comment not found" })

    const existing = await sql`SELECT 1 FROM comment_likes WHERE comment_id = ${commentId} AND user_id = ${req.user.id}`
    let liked
    if (existing.length > 0) {
      await sql`DELETE FROM comment_likes WHERE comment_id = ${commentId} AND user_id = ${req.user.id}`
      liked = false
    } else {
      await sql`INSERT INTO comment_likes (comment_id, user_id) VALUES (${commentId}, ${req.user.id}) ON CONFLICT DO NOTHING`
      liked = true
    }
    const count = await sql`SELECT COUNT(*)::int AS c FROM comment_likes WHERE comment_id = ${commentId}`
    res.json({ liked, likeCount: count[0].c })
  } catch (err) {
    console.error("[v0] Comment like error:", err)
    res.status(500).json({ error: "Failed to update comment like" })
  }
})

// ---------- audio page ----------

// GET /api/audio — recent audio tracks (for the "Add audio" picker in the creator)
audioRouter.get("/", requireAuth, async (req, res) => {
  try {
    const q = String(req.query.q || "").trim().toLowerCase()
    const tracks = await sql`
      SELECT a.id, a.title, a.artist_name, a.cover_url,
        (SELECT COUNT(*)::int FROM posts p WHERE p.audio_id = a.id AND p.is_reel = TRUE) AS reel_count
      FROM audio_tracks a
      WHERE ${q} = '' OR LOWER(a.title) LIKE ${"%" + q + "%"} OR LOWER(a.artist_name) LIKE ${"%" + q + "%"}
      ORDER BY a.created_at DESC LIMIT 20
    `
    res.json({ tracks })
  } catch (err) {
    console.error("[v0] Audio list error:", err)
    res.status(500).json({ error: "Failed to load audio tracks" })
  }
})

// GET /api/audio/:audioId/reels — all reels using this sound
audioRouter.get("/:audioId(\\d+)/reels", requireAuth, async (req, res) => {
  try {
    const audioId = Number(req.params.audioId)
    const track = await sql`
      SELECT a.id, a.title, a.artist_name, a.cover_url, u.username AS owner_username, u.avatar_url AS owner_avatar
      FROM audio_tracks a LEFT JOIN users u ON u.id = a.owner_user_id
      WHERE a.id = ${audioId}
    `
    if (track.length === 0) return res.status(404).json({ error: "Audio not found" })
    const reels = await sql.query(`${REEL_SELECT} AND p.audio_id = $2 ORDER BY p.created_at DESC LIMIT 60`, [
      req.user.id,
      audioId,
    ])
    res.json({ audio: track[0], reels })
  } catch (err) {
    console.error("[v0] Audio page error:", err)
    res.status(500).json({ error: "Failed to load audio page" })
  }
})

export { router as reelsRouter, audioRouter }
