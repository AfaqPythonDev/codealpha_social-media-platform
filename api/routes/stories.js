import { Router } from "express"
import { sql } from "../lib/db.js"
import { requireAuth } from "../lib/auth.js"
import { storeMediaIfDataUrl } from "../lib/media.js"

const router = Router()

// Story tray: users with active stories (self first, then followed users)
router.get("/", requireAuth, async (req, res) => {
  try {
    const tray = await sql`
      SELECT u.id AS user_id, u.username, u.avatar_url,
        COUNT(s.id)::int AS story_count,
        BOOL_AND(EXISTS(SELECT 1 FROM story_views sv WHERE sv.story_id = s.id AND sv.viewer_id = ${req.user.id})) AS all_seen,
        MAX(s.created_at) AS latest_at
      FROM stories s
      JOIN users u ON u.id = s.user_id
      WHERE s.expires_at > NOW()
        AND u.is_banned = FALSE AND u.is_deactivated = FALSE
        AND (
          u.id = ${req.user.id}
          OR (
            EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = ${req.user.id} AND f.following_id = u.id)
            AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = ${req.user.id} AND b.blocked_id = u.id) OR (b.blocker_id = u.id AND b.blocked_id = ${req.user.id}))
            AND NOT EXISTS (SELECT 1 FROM mutes m WHERE m.muter_id = ${req.user.id} AND m.muted_id = u.id)
            AND (s.close_friends_only = FALSE OR EXISTS (SELECT 1 FROM close_friends cf WHERE cf.user_id = u.id AND cf.friend_id = ${req.user.id}))
          )
        )
      GROUP BY u.id, u.username, u.avatar_url
      ORDER BY (u.id = ${req.user.id}) DESC, all_seen ASC, latest_at DESC
      LIMIT 30
    `
    res.json({ tray })
  } catch (err) {
    console.error("[v0] Story tray error:", err)
    res.status(500).json({ error: "Failed to load stories" })
  }
})

// A user's active stories
router.get("/user/:username", requireAuth, async (req, res) => {
  try {
    const username = req.params.username.toLowerCase()
    const stories = await sql`
      SELECT s.id, s.image_url, s.text_overlay, s.bg_color, s.close_friends_only, s.created_at,
        u.id AS user_id, u.username, u.avatar_url,
        (SELECT COUNT(*)::int FROM story_views sv WHERE sv.story_id = s.id) AS view_count,
        EXISTS(SELECT 1 FROM story_views sv WHERE sv.story_id = s.id AND sv.viewer_id = ${req.user.id}) AS seen_by_me
      FROM stories s
      JOIN users u ON u.id = s.user_id
      WHERE u.username = ${username} AND s.expires_at > NOW()
        AND (
          u.id = ${req.user.id}
          OR (s.close_friends_only = FALSE OR EXISTS (SELECT 1 FROM close_friends cf WHERE cf.user_id = u.id AND cf.friend_id = ${req.user.id}))
        )
      ORDER BY s.created_at ASC
    `
    res.json({ stories })
  } catch (err) {
    console.error("[v0] User stories error:", err)
    res.status(500).json({ error: "Failed to load stories" })
  }
})

// Create story
router.post("/", requireAuth, async (req, res) => {
  try {
    const { imageUrl, mediaUrl, textOverlay, bgColor, closeFriendsOnly, audience, overlays } = req.body || {}
    let media = (mediaUrl || imageUrl || "").trim()
    if (!media && !textOverlay?.trim()) {
      return res.status(400).json({ error: "Story needs an image or text" })
    }
    if (media.length > 8_000_000) return res.status(400).json({ error: "Image is too large" })
    if (textOverlay && textOverlay.length > 500) return res.status(400).json({ error: "Text is too long" })

    // Validate overlays metadata (array of plain objects, bounded size)
    let overlaysJson = "[]"
    if (overlays !== undefined) {
      if (!Array.isArray(overlays) || overlays.length > 50) {
        return res.status(400).json({ error: "Invalid overlays" })
      }
      overlaysJson = JSON.stringify(overlays)
      if (overlaysJson.length > 100_000) return res.status(400).json({ error: "Overlays too large" })
    }

    // Upload base64 media to Blob storage so the DB only stores a small URL.
    media = await storeMediaIfDataUrl(media, "stories")

    const cf = audience === "closeFriends" || !!closeFriendsOnly
    const rows = await sql`
      INSERT INTO stories (user_id, image_url, text_overlay, bg_color, close_friends_only, overlays)
      VALUES (${req.user.id}, ${media}, ${textOverlay?.trim() || ""}, ${(bgColor || "").slice(0, 30)}, ${cf}, ${overlaysJson}::jsonb)
      RETURNING id
    `
    res.json({ ok: true, id: rows[0].id })
  } catch (err) {
    console.error("[v0] Create story error:", err)
    res.status(500).json({ error: "Failed to post story" })
  }
})

// Mark story viewed
router.post("/:id/view", requireAuth, async (req, res) => {
  try {
    await sql`INSERT INTO story_views (story_id, viewer_id) VALUES (${Number(req.params.id)}, ${req.user.id}) ON CONFLICT DO NOTHING`
    res.json({ ok: true })
  } catch {
    res.json({ ok: true })
  }
})

// Story viewers (own stories only)
router.get("/:id/viewers", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id)
    const owner = await sql`SELECT user_id FROM stories WHERE id = ${id}`
    if (owner.length === 0) return res.status(404).json({ error: "Story not found" })
    if (owner[0].user_id !== req.user.id) return res.status(403).json({ error: "Not your story" })
    const viewers = await sql`
      SELECT u.id, u.username, u.full_name, u.avatar_url, sv.created_at
      FROM story_views sv JOIN users u ON u.id = sv.viewer_id
      WHERE sv.story_id = ${id} ORDER BY sv.created_at DESC
    `
    res.json({ viewers })
  } catch (err) {
    res.status(500).json({ error: "Failed to load viewers" })
  }
})

// Reply to a story (sends a DM to the story owner)
router.post("/:id/reply", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id)
    const { text } = req.body || {}
    if (!text?.trim()) return res.status(400).json({ error: "Reply cannot be empty" })
    if (text.length > 500) return res.status(400).json({ error: "Reply is too long" })

    const rows = await sql`SELECT user_id FROM stories WHERE id = ${id} AND expires_at > NOW()`
    if (rows.length === 0) return res.status(404).json({ error: "Story not found or expired" })
    const targetId = rows[0].user_id
    if (targetId === req.user.id) return res.status(400).json({ error: "You cannot reply to your own story" })

    const blocked = await sql`
      SELECT 1 FROM blocks WHERE (blocker_id = ${req.user.id} AND blocked_id = ${targetId}) OR (blocker_id = ${targetId} AND blocked_id = ${req.user.id})
    `
    if (blocked.length > 0) return res.status(403).json({ error: "You cannot message this user" })

    // Reuse or create 1-on-1 conversation
    let convoId
    const existing = await sql`
      SELECT c.id FROM conversations c
      JOIN conversation_participants a ON a.conversation_id = c.id AND a.user_id = ${req.user.id}
      JOIN conversation_participants b ON b.conversation_id = c.id AND b.user_id = ${targetId}
      WHERE c.is_group = FALSE LIMIT 1
    `
    if (existing.length > 0) {
      convoId = existing[0].id
    } else {
      const convo = await sql`INSERT INTO conversations (is_group, created_by) VALUES (FALSE, ${req.user.id}) RETURNING id`
      convoId = convo[0].id
      await sql`INSERT INTO conversation_participants (conversation_id, user_id) VALUES (${convoId}, ${req.user.id}), (${convoId}, ${targetId})`
    }
    await sql`
      INSERT INTO messages (conversation_id, sender_id, content, story_reply_id)
      VALUES (${convoId}, ${req.user.id}, ${"Replied to your story: " + text.trim()}, ${id})
    `
    const prefs = await sql`SELECT notif_prefs FROM users WHERE id = ${targetId}`
    if (prefs[0]?.notif_prefs?.messages !== false) {
      await sql`INSERT INTO notifications (user_id, actor_id, type) VALUES (${targetId}, ${req.user.id}, 'message')`
    }
    res.json({ ok: true, conversationId: convoId })
  } catch (err) {
    console.error("[v0] Story reply error:", err)
    res.status(500).json({ error: "Failed to send reply" })
  }
})

// Delete own story
router.delete("/:id", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id)
    const rows = await sql`SELECT user_id FROM stories WHERE id = ${id}`
    if (rows.length === 0) return res.status(404).json({ error: "Story not found" })
    if (rows[0].user_id !== req.user.id && !req.user.is_admin) return res.status(403).json({ error: "Not your story" })
    await sql`DELETE FROM stories WHERE id = ${id}`
    res.json({ ok: true })
  } catch (err) {
    res.status(500).json({ error: "Failed to delete story" })
  }
})

// ---------- highlights ----------

router.get("/highlights/:username", requireAuth, async (req, res) => {
  try {
    const username = req.params.username.toLowerCase()
    const highlights = await sql`
      SELECT h.id, h.title, h.cover_url,
        COALESCE(JSON_AGG(JSON_BUILD_OBJECT('id', i.id, 'image_url', i.image_url, 'text_overlay', i.text_overlay, 'bg_color', i.bg_color) ORDER BY i.created_at) FILTER (WHERE i.id IS NOT NULL), '[]') AS items
      FROM highlights h
      JOIN users u ON u.id = h.user_id
      LEFT JOIN highlight_items i ON i.highlight_id = h.id
      WHERE u.username = ${username}
      GROUP BY h.id, h.title, h.cover_url
      ORDER BY h.created_at DESC
    `
    res.json({ highlights })
  } catch (err) {
    res.status(500).json({ error: "Failed to load highlights" })
  }
})

// Create highlight from a story
router.post("/highlights", requireAuth, async (req, res) => {
  try {
    const { title, storyId, highlightId } = req.body || {}
    const sid = Number(storyId)
    const story = await sql`SELECT user_id, image_url, text_overlay, bg_color FROM stories WHERE id = ${sid}`
    if (story.length === 0) return res.status(404).json({ error: "Story not found" })
    if (story[0].user_id !== req.user.id) return res.status(403).json({ error: "Not your story" })

    let hid = Number(highlightId)
    if (!hid) {
      if (!title?.trim()) return res.status(400).json({ error: "Highlight needs a title" })
      const h = await sql`
        INSERT INTO highlights (user_id, title, cover_url)
        VALUES (${req.user.id}, ${title.trim().slice(0, 50)}, ${story[0].image_url})
        RETURNING id
      `
      hid = h[0].id
    } else {
      const own = await sql`SELECT id FROM highlights WHERE id = ${hid} AND user_id = ${req.user.id}`
      if (own.length === 0) return res.status(404).json({ error: "Highlight not found" })
    }
    await sql`
      INSERT INTO highlight_items (highlight_id, image_url, text_overlay, bg_color)
      VALUES (${hid}, ${story[0].image_url}, ${story[0].text_overlay}, ${story[0].bg_color})
    `
    res.json({ ok: true, highlightId: hid })
  } catch (err) {
    console.error("[v0] Highlight error:", err)
    res.status(500).json({ error: "Failed to save highlight" })
  }
})

// Delete highlight
router.delete("/highlights/:id", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id)
    const rows = await sql`SELECT user_id FROM highlights WHERE id = ${id}`
    if (rows.length === 0) return res.status(404).json({ error: "Highlight not found" })
    if (rows[0].user_id !== req.user.id) return res.status(403).json({ error: "Not your highlight" })
    await sql`DELETE FROM highlights WHERE id = ${id}`
    res.json({ ok: true })
  } catch (err) {
    res.status(500).json({ error: "Failed to delete highlight" })
  }
})

export default router
