import { Router } from "express"
import { sql } from "../lib/db.js"
import { requireAuth } from "../lib/auth.js"
import { storeMediaIfDataUrl } from "../lib/media.js"

const router = Router()

// ---------- helpers ----------

function parseHashtags(caption = "") {
  const matches = caption.match(/#([\p{L}\p{N}_]{1,79})/gu) || []
  return [...new Set(matches.map((m) => m.slice(1).toLowerCase()))].slice(0, 30)
}

async function syncHashtags(postId, caption) {
  await sql`DELETE FROM post_hashtags WHERE post_id = ${postId}`
  const tags = parseHashtags(caption)
  for (const tag of tags) {
    await sql`INSERT INTO post_hashtags (post_id, tag) VALUES (${postId}, ${tag}) ON CONFLICT DO NOTHING`
  }
}

async function syncTaggedUsers(postId, usernames, actorId) {
  await sql`DELETE FROM post_tags WHERE post_id = ${postId}`
  if (!Array.isArray(usernames)) return
  for (const raw of usernames.slice(0, 20)) {
    const uname = String(raw).replace(/^@/, "").toLowerCase().trim()
    if (!uname) continue
    const rows = await sql`SELECT id, notif_prefs FROM users WHERE username = ${uname} AND is_banned = FALSE`
    if (rows.length > 0 && rows[0].id !== actorId) {
      await sql`INSERT INTO post_tags (post_id, user_id) VALUES (${postId}, ${rows[0].id}) ON CONFLICT DO NOTHING`
      await sql`INSERT INTO notifications (user_id, actor_id, type, post_id) VALUES (${rows[0].id}, ${actorId}, 'tag', ${postId})`
    }
  }
}

// Base SELECT for visible posts. $1 is always the viewer's user id.
// Visibility: not archived, author not banned/deactivated, no block either way,
// and (author public OR viewer follows author OR own post).
const VISIBLE_SELECT = `
  SELECT
    p.id, p.caption, p.image_url, p.location, p.created_at, p.updated_at, p.comments_enabled, p.is_archived, p.hide_likes, p.alt_text, p.is_reel,
    u.id AS user_id, u.username, u.full_name, u.avatar_url, u.is_private,
    COALESCE((SELECT ARRAY_AGG(pi.image_url ORDER BY pi.position) FROM post_images pi WHERE pi.post_id = p.id), '{}') AS images,
    (SELECT COUNT(*)::int FROM likes l WHERE l.post_id = p.id) AS like_count,
    (SELECT COUNT(*)::int FROM comments c WHERE c.post_id = p.id) AS comment_count,
    EXISTS(SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = $1) AS liked_by_me,
    EXISTS(SELECT 1 FROM saved_posts s WHERE s.post_id = p.id AND s.user_id = $1) AS saved_by_me,
    COALESCE((SELECT ARRAY_AGG(h.tag) FROM post_hashtags h WHERE h.post_id = p.id), '{}') AS hashtags,
    COALESCE((SELECT ARRAY_AGG(tu.username) FROM post_tags pt JOIN users tu ON tu.id = pt.user_id WHERE pt.post_id = p.id), '{}') AS tagged_users
  FROM posts p
  JOIN users u ON u.id = p.user_id
  WHERE p.is_archived = FALSE
    AND u.is_banned = FALSE AND u.is_deactivated = FALSE
    AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = $1 AND b.blocked_id = u.id) OR (b.blocker_id = u.id AND b.blocked_id = $1))
    AND (u.is_private = FALSE OR u.id = $1 OR EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = $1 AND f.following_id = u.id))
`

// extraWhere/orderLimit are hardcoded strings in this file (never user input);
// user-provided values are always passed as parameters.
function visiblePosts(userId, extraWhere = "", extraParams = [], orderLimit = "ORDER BY p.created_at DESC LIMIT 50") {
  return sql.query(`${VISIBLE_SELECT} ${extraWhere} ${orderLimit}`, [userId, ...extraParams])
}

// ---------- feed / discovery ----------

// Hashtag autosuggest for the create-post caption field
router.get("/hashtags/suggest", requireAuth, async (req, res) => {
  try {
    const q = String(req.query.q || "").toLowerCase().replace(/[^\p{L}\p{N}_]/gu, "").slice(0, 79)
    if (!q) return res.json({ tags: [] })
    const rows = await sql`
      SELECT tag, COUNT(*)::int AS count FROM post_hashtags
      WHERE tag LIKE ${q + "%"}
      GROUP BY tag ORDER BY count DESC LIMIT 8
    `
    res.json({ tags: rows })
  } catch (err) {
    res.status(500).json({ error: "Failed to suggest hashtags" })
  }
})

// Home feed: own posts + followed users + public posts, excluding muted
router.get("/", requireAuth, async (req, res) => {
  try {
    const rows = await visiblePosts(
      req.user.id,
      `AND (u.id = $1 OR EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = $1 AND f.following_id = u.id) OR u.is_private = FALSE)
       AND NOT EXISTS (SELECT 1 FROM mutes m WHERE m.muter_id = $1 AND m.muted_id = u.id)
       AND (p.is_reel = FALSE OR p.reel_in_feed = TRUE)`,
    )

    // Interleave photo posts and reels so the feed feels mixed:
    // roughly 2 photo posts, then 1 reel, repeating. Each type keeps
    // its own recency order; leftovers are appended at the end.
    const photos = rows.filter((p) => !p.is_reel)
    const reels = rows.filter((p) => p.is_reel)
    const posts = []
    let pi = 0
    let ri = 0
    while (pi < photos.length || ri < reels.length) {
      for (let k = 0; k < 2 && pi < photos.length; k++) posts.push(photos[pi++])
      if (ri < reels.length) posts.push(reels[ri++])
      if (pi >= photos.length) {
        while (ri < reels.length) posts.push(reels[ri++])
      }
    }
    res.json({ posts })
  } catch (err) {
    console.error("[v0] Feed error:", err)
    res.status(500).json({ error: "Failed to load feed" })
  }
})

// Explore: popular public posts from others
router.get("/explore", requireAuth, async (req, res) => {
  try {
    const posts = await visiblePosts(
      req.user.id,
      `AND u.id <> $1 AND u.is_private = FALSE`,
      [],
      `ORDER BY (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) + (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) DESC, p.created_at DESC LIMIT 60`,
    )
    res.json({ posts })
  } catch (err) {
    console.error("[v0] Explore error:", err)
    res.status(500).json({ error: "Failed to load explore feed" })
  }
})

// Hashtag feed (?sort=top|recent, default top)
router.get("/hashtag/:tag", requireAuth, async (req, res) => {
  try {
    const tag = req.params.tag.toLowerCase().replace(/^#/, "")
    const sort = req.query.sort === "recent" ? "recent" : "top"
    const orderLimit =
      sort === "top"
        ? `ORDER BY (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) + (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) DESC, p.created_at DESC LIMIT 60`
        : `ORDER BY p.created_at DESC LIMIT 60`
    const [posts, countRows] = await Promise.all([
      visiblePosts(req.user.id, `AND EXISTS (SELECT 1 FROM post_hashtags h WHERE h.post_id = p.id AND h.tag = $2)`, [tag], orderLimit),
      sql`SELECT COUNT(*)::int AS c FROM post_hashtags WHERE tag = ${tag}`,
    ])
    res.json({ posts, tag, postCount: countRows[0].c, sort })
  } catch (err) {
    console.error("[v0] Hashtag error:", err)
    res.status(500).json({ error: "Failed to load hashtag feed" })
  }
})

// Location feed (?sort=top|recent, default top)
router.get("/location/:name", requireAuth, async (req, res) => {
  try {
    const name = decodeURIComponent(req.params.name || "").trim()
    if (!name) return res.status(400).json({ error: "Location is required" })
    const sort = req.query.sort === "recent" ? "recent" : "top"
    const orderLimit =
      sort === "top"
        ? `ORDER BY (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) + (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) DESC, p.created_at DESC LIMIT 60`
        : `ORDER BY p.created_at DESC LIMIT 60`
    const posts = await visiblePosts(req.user.id, `AND LOWER(p.location) = LOWER($2)`, [name], orderLimit)
    // Use the canonical casing from the first post if available
    const displayName = posts.length > 0 ? posts[0].location : name
    res.json({ posts, location: displayName, postCount: posts.length, sort })
  } catch (err) {
    console.error("[v0] Location error:", err)
    res.status(500).json({ error: "Failed to load location feed" })
  }
})

// Saved posts
router.get("/saved", requireAuth, async (req, res) => {
  try {
    const posts = await visiblePosts(req.user.id, `AND EXISTS (SELECT 1 FROM saved_posts s WHERE s.post_id = p.id AND s.user_id = $1)`)
    res.json({ posts })
  } catch (err) {
    res.status(500).json({ error: "Failed to load saved posts" })
  }
})

// Own archived posts
router.get("/archived", requireAuth, async (req, res) => {
  try {
    const posts = await sql`
      SELECT p.id, p.caption, p.image_url, p.location, p.created_at, p.comments_enabled, p.is_archived, p.hide_likes, p.alt_text,
        u.id AS user_id, u.username, u.full_name, u.avatar_url,
        COALESCE((SELECT ARRAY_AGG(pi.image_url ORDER BY pi.position) FROM post_images pi WHERE pi.post_id = p.id), '{}') AS images,
        (SELECT COUNT(*)::int FROM likes l WHERE l.post_id = p.id) AS like_count,
        (SELECT COUNT(*)::int FROM comments c WHERE c.post_id = p.id) AS comment_count,
        EXISTS(SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = ${req.user.id}) AS liked_by_me,
        EXISTS(SELECT 1 FROM saved_posts s WHERE s.post_id = p.id AND s.user_id = ${req.user.id}) AS saved_by_me,
        COALESCE((SELECT ARRAY_AGG(h.tag) FROM post_hashtags h WHERE h.post_id = p.id), '{}') AS hashtags,
        COALESCE((SELECT ARRAY_AGG(tu.username) FROM post_tags pt JOIN users tu ON tu.id = pt.user_id WHERE pt.post_id = p.id), '{}') AS tagged_users
      FROM posts p JOIN users u ON u.id = p.user_id
      WHERE p.user_id = ${req.user.id} AND p.is_archived = TRUE
      ORDER BY p.created_at DESC
    `
    res.json({ posts })
  } catch (err) {
    res.status(500).json({ error: "Failed to load archive" })
  }
})

// Single post (visible to viewer, or own archived post)
router.get("/:id(\\d+)", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id)
    const rows = await sql.query(
      `${VISIBLE_SELECT.replace("WHERE p.is_archived = FALSE", "WHERE (p.is_archived = FALSE OR p.user_id = $1)")} AND p.id = $2 LIMIT 1`,
      [req.user.id, id]
    )
    if (rows.length === 0) return res.status(404).json({ error: "Post not found" })
    res.json({ post: rows[0] })
  } catch (err) {
    console.error("[v0] Single post error:", err)
    res.status(500).json({ error: "Failed to load post" })
  }
})

// ---------- CRUD ----------

const MAX_IMAGE_CHARS = 4_000_000 // ~3MB binary per processed image (base64 data URL)
const MAX_VIDEO_CHARS = 28_500_000 // ~20MB binary per video (base64 data URL)

router.post("/", requireAuth, async (req, res) => {
  try {
    const { caption, imageUrl, images, location, taggedUsers, commentsEnabled, hideLikes, altText } = req.body || {}

    // Normalize media: `images` is an array of data-URL strings (new wizard),
    // `imageUrl` is a single external URL (legacy / API clients).
    let media = []
    const videoUrls = new Set() // media the client flagged (or we detected) as video
    const markIfVideo = (item, url) => {
      const flagged = typeof item === "object" && item?.kind === "video"
      const looksVideo =
        /^data:video\//i.test(url) || /\.(mp4|mov|3gp|3g2|webm|mkv|m4v|avi|ts)(\?|$)/i.test(decodeURIComponent(url))
      if (flagged || looksVideo) videoUrls.add(url)
    }
    if (Array.isArray(images) && images.length > 0) {
      if (images.length > 10) return res.status(400).json({ error: "Maximum 10 photos per post" })
      for (const item of images) {
        const url = typeof item === "string" ? item : item?.dataUrl
        if (typeof url !== "string" || url.length === 0) continue
        markIfVideo(item, url)
        // Accept:
        // - data URLs with any image/video/audio MIME, an empty MIME
        //   (Android often produces "data:;base64,") or application/octet-stream
        // - absolute http(s) URLs (external media)
        // - our own media proxy path ("/api/media?u=..." returned by client
        //   Blob uploads for videos)
        if (
          !/^(data:((image|video|audio)\/[a-z0-9.+-]+|application\/octet-stream)?;base64,|https?:\/\/|\/api\/media\?)/i.test(
            url
          )
        ) {
          return res.status(400).json({ error: "Unsupported media format" })
        }
        // Only strictly-image data URLs get the small image cap; anything else
        // (video, audio, empty/generic MIME) may be a large video.
        const maxChars = url.startsWith("data:image/") ? MAX_IMAGE_CHARS : MAX_VIDEO_CHARS
        if (url.length > maxChars) {
          return res.status(400).json({ error: "A file is too large after processing. Try a smaller file." })
        }
        media.push(url)
      }
      media = media.slice(0, 10)
    } else if (imageUrl?.trim()) {
      media = [imageUrl.trim()]
    }

    if (!caption?.trim() && media.length === 0) {
      return res.status(400).json({ error: "Post needs a caption or media" })
    }
    if (caption && caption.length > 2200) {
      return res.status(400).json({ error: "Caption is too long (max 2200 chars)" })
    }

    // Upload base64 media to Blob storage so the DB only stores small URLs.
    // Track which final URLs are videos (index positions are preserved by Promise.all).
    const videoFlags = media.map((m) => videoUrls.has(m))
    media = await Promise.all(media.map((m) => storeMediaIfDataUrl(m, "posts")))

    // Any post containing a video is saved as a Reel so it appears in the
    // Reels tab/feed. reel_in_feed keeps it visible in the home feed too.
    const isReel = videoFlags.some(Boolean)

    const rows = await sql`
      INSERT INTO posts (user_id, caption, image_url, location, comments_enabled, hide_likes, alt_text, is_reel, reel_in_feed)
      VALUES (
        ${req.user.id}, ${caption?.trim() || ""}, ${media[0] || ""}, ${(location || "").slice(0, 120)},
        ${commentsEnabled !== false}, ${hideLikes === true}, ${(altText || "").slice(0, 500)},
        ${isReel}, ${isReel}
      )
      RETURNING id
    `
    const postId = rows[0].id
    for (let i = 0; i < media.length; i++) {
      await sql`INSERT INTO post_images (post_id, image_url, position) VALUES (${postId}, ${media[i]}, ${i})`
    }
    // Register video media as reel clips so the Reels player can play them.
    if (isReel) {
      let pos = 0
      for (let i = 0; i < media.length; i++) {
        if (!videoFlags[i]) continue
        await sql`
          INSERT INTO reel_clips (post_id, url, position, trim_start, trim_end, speed)
          VALUES (${postId}, ${media[i]}, ${pos++}, 0, 0, 1)
        `
      }
    }
    await syncHashtags(postId, caption || "")
    await syncTaggedUsers(postId, taggedUsers, req.user.id)
    res.json({ ok: true, id: postId })
  } catch (err) {
    console.error("[v0] Create post error:", err)
    res.status(500).json({ error: "Failed to create post" })
  }
})

// Edit caption / location / comment settings
router.put("/:id", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id)
    const rows = await sql`SELECT user_id, caption, location, comments_enabled FROM posts WHERE id = ${id}`
    if (rows.length === 0) return res.status(404).json({ error: "Post not found" })
    if (rows[0].user_id !== req.user.id && !req.user.is_admin) {
      return res.status(403).json({ error: "You can only edit your own posts" })
    }
    const { caption, location, taggedUsers, commentsEnabled } = req.body || {}
    if (caption && caption.length > 2200) return res.status(400).json({ error: "Caption is too long" })

    const newCaption = caption !== undefined ? caption.trim() : rows[0].caption
    await sql`
      UPDATE posts SET
        caption = ${newCaption},
        location = ${location !== undefined ? String(location).slice(0, 120) : rows[0].location},
        comments_enabled = ${commentsEnabled !== undefined ? !!commentsEnabled : rows[0].comments_enabled},
        updated_at = NOW()
      WHERE id = ${id}
    `
    if (caption !== undefined) await syncHashtags(id, newCaption)
    if (taggedUsers !== undefined) await syncTaggedUsers(id, taggedUsers, req.user.id)
    res.json({ ok: true })
  } catch (err) {
    console.error("[v0] Edit post error:", err)
    res.status(500).json({ error: "Failed to edit post" })
  }
})

// Archive / unarchive
router.put("/:id/archive", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id)
    const rows = await sql`SELECT user_id, is_archived FROM posts WHERE id = ${id}`
    if (rows.length === 0) return res.status(404).json({ error: "Post not found" })
    if (rows[0].user_id !== req.user.id) return res.status(403).json({ error: "Not your post" })
    const newState = !rows[0].is_archived
    await sql`UPDATE posts SET is_archived = ${newState} WHERE id = ${id}`
    res.json({ archived: newState })
  } catch (err) {
    res.status(500).json({ error: "Failed to archive post" })
  }
})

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

// ---------- interactions ----------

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
        const prefs = await sql`SELECT notif_prefs FROM users WHERE id = ${owner[0].user_id}`
        if (prefs[0]?.notif_prefs?.likes !== false) {
          await sql`INSERT INTO notifications (user_id, actor_id, type, post_id) VALUES (${owner[0].user_id}, ${req.user.id}, 'like', ${id})`
        }
      }
    }
    const count = await sql`SELECT COUNT(*)::int AS c FROM likes WHERE post_id = ${id}`
    res.json({ liked, likeCount: count[0].c })
  } catch (err) {
    console.error("[v0] Like error:", err)
    res.status(500).json({ error: "Failed to update like" })
  }
})

// Save / unsave (bookmark)
router.post("/:id/save", requireAuth, async (req, res) => {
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
    res.status(500).json({ error: "Failed to save post" })
  }
})

// Record a view (insights)
router.post("/:id/view", requireAuth, async (req, res) => {
  try {
    await sql`INSERT INTO post_views (post_id, viewer_id) VALUES (${Number(req.params.id)}, ${req.user.id}) ON CONFLICT DO NOTHING`
    res.json({ ok: true })
  } catch {
    res.json({ ok: true })
  }
})

// ---------- comments ----------

router.get("/:id/comments", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id)
    const comments = await sql`
      SELECT c.id, c.content, c.created_at, u.id AS user_id, u.username, u.avatar_url
      FROM comments c JOIN users u ON u.id = c.user_id
      WHERE c.post_id = ${id}
        AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = ${req.user.id} AND b.blocked_id = u.id) OR (b.blocker_id = u.id AND b.blocked_id = ${req.user.id}))
      ORDER BY c.created_at ASC
      LIMIT 200
    `
    res.json({ comments })
  } catch (err) {
    console.error("[v0] Comments error:", err)
    res.status(500).json({ error: "Failed to load comments" })
  }
})

router.post("/:id/comments", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id)
    const { content } = req.body || {}
    if (!content?.trim()) return res.status(400).json({ error: "Comment cannot be empty" })
    if (content.length > 1000) return res.status(400).json({ error: "Comment is too long" })

    const post = await sql`SELECT user_id, comments_enabled FROM posts WHERE id = ${id}`
    if (post.length === 0) return res.status(404).json({ error: "Post not found" })
    if (!post[0].comments_enabled) return res.status(403).json({ error: "Comments are turned off for this post" })

    const rows = await sql`
      INSERT INTO comments (post_id, user_id, content)
      VALUES (${id}, ${req.user.id}, ${content.trim()})
      RETURNING id, content, created_at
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
    console.error("[v0] Add comment error:", err)
    res.status(500).json({ error: "Failed to add comment" })
  }
})

router.delete("/comments/:commentId", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.commentId)
    const rows = await sql`
      SELECT c.user_id, p.user_id AS post_owner_id
      FROM comments c JOIN posts p ON p.id = c.post_id
      WHERE c.id = ${id}
    `
    if (rows.length === 0) return res.status(404).json({ error: "Comment not found" })
    const canDelete = rows[0].user_id === req.user.id || rows[0].post_owner_id === req.user.id || req.user.is_admin
    if (!canDelete) return res.status(403).json({ error: "You cannot delete this comment" })
    await sql`DELETE FROM comments WHERE id = ${id}`
    res.json({ ok: true })
  } catch (err) {
    console.error("[v0] Delete comment error:", err)
    res.status(500).json({ error: "Failed to delete comment" })
  }
})

export default router
