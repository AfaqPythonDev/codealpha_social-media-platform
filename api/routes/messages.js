import { Router } from "express"
import { sql } from "../lib/db.js"
import { requireAuth } from "../lib/auth.js"
import { storeMediaIfDataUrl } from "../lib/media.js"

const router = Router()

// In-memory typing state: Map<conversationId, Map<userId, lastTypingTs>>
const typingState = new Map()
const TYPING_TTL_MS = 5000

function setTyping(conversationId, userId) {
  if (!typingState.has(conversationId)) typingState.set(conversationId, new Map())
  typingState.get(conversationId).set(userId, Date.now())
}

function isSomeoneElseTyping(conversationId, userId) {
  const convo = typingState.get(conversationId)
  if (!convo) return false
  const now = Date.now()
  for (const [uid, ts] of convo) {
    if (uid !== userId && now - ts < TYPING_TTL_MS) return true
    if (now - ts >= TYPING_TTL_MS) convo.delete(uid)
  }
  return false
}

async function isParticipant(conversationId, userId) {
  const rows = await sql`SELECT id FROM conversation_participants WHERE conversation_id = ${conversationId} AND user_id = ${userId}`
  return rows.length > 0
}

// Inbox: all conversations with last message + unread count
router.get("/conversations", requireAuth, async (req, res) => {
  try {
    const conversations = await sql`
      SELECT c.id, c.is_group, c.name, cp.muted,
        (SELECT m.content FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message,
        (SELECT m.created_at FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message_at,
        (SELECT m.sender_id FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message_sender_id,
        (SELECT m.image_url IS NOT NULL FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message_has_image,
        (SELECT COUNT(*)::int FROM messages m WHERE m.conversation_id = c.id AND m.created_at > cp.last_read_at AND m.sender_id <> ${req.user.id}) AS unread_count,
        COALESCE((
          SELECT JSON_AGG(JSON_BUILD_OBJECT('id', u.id, 'username', u.username, 'full_name', u.full_name, 'avatar_url', u.avatar_url))
          FROM conversation_participants cp2 JOIN users u ON u.id = cp2.user_id
          WHERE cp2.conversation_id = c.id AND cp2.user_id <> ${req.user.id}
        ), '[]') AS participants
      FROM conversations c
      JOIN conversation_participants cp ON cp.conversation_id = c.id AND cp.user_id = ${req.user.id}
      ORDER BY last_message_at DESC NULLS LAST
      LIMIT 50
    `
    res.json({ conversations })
  } catch (err) {
    console.error("[v0] Inbox error:", err)
    res.status(500).json({ error: "Failed to load conversations" })
  }
})

// Total unread messages (for nav badge)
router.get("/unread-count", requireAuth, async (req, res) => {
  try {
    const rows = await sql`
      SELECT COUNT(*)::int AS c
      FROM messages m
      JOIN conversation_participants cp ON cp.conversation_id = m.conversation_id AND cp.user_id = ${req.user.id}
      WHERE m.created_at > cp.last_read_at AND m.sender_id <> ${req.user.id}
    `
    res.json({ count: rows[0].c })
  } catch {
    res.json({ count: 0 })
  }
})

// Start (or reuse) a direct conversation
router.post("/conversations", requireAuth, async (req, res) => {
  try {
    const { username } = req.body || {}
    const rows = await sql`SELECT id FROM users WHERE username = ${String(username || "").toLowerCase()} AND is_banned = FALSE AND is_deactivated = FALSE`
    if (rows.length === 0) return res.status(404).json({ error: "User not found" })
    const targetId = rows[0].id
    if (targetId === req.user.id) return res.status(400).json({ error: "You cannot message yourself" })

    const blocked = await sql`
      SELECT 1 FROM blocks WHERE (blocker_id = ${req.user.id} AND blocked_id = ${targetId}) OR (blocker_id = ${targetId} AND blocked_id = ${req.user.id})
    `
    if (blocked.length > 0) return res.status(403).json({ error: "You cannot message this user" })

    // Reuse existing 1-on-1 conversation
    const existing = await sql`
      SELECT c.id FROM conversations c
      JOIN conversation_participants a ON a.conversation_id = c.id AND a.user_id = ${req.user.id}
      JOIN conversation_participants b ON b.conversation_id = c.id AND b.user_id = ${targetId}
      WHERE c.is_group = FALSE
      LIMIT 1
    `
    if (existing.length > 0) return res.json({ conversationId: existing[0].id })

    const convo = await sql`INSERT INTO conversations (is_group, created_by) VALUES (FALSE, ${req.user.id}) RETURNING id`
    await sql`INSERT INTO conversation_participants (conversation_id, user_id) VALUES (${convo[0].id}, ${req.user.id}), (${convo[0].id}, ${targetId})`
    res.json({ conversationId: convo[0].id })
  } catch (err) {
    console.error("[v0] Start conversation error:", err)
    res.status(500).json({ error: "Failed to start conversation" })
  }
})

// Create group chat
router.post("/conversations/group", requireAuth, async (req, res) => {
  try {
    const { name, usernames } = req.body || {}
    if (!name?.trim()) return res.status(400).json({ error: "Group needs a name" })
    if (!Array.isArray(usernames) || usernames.length < 2) {
      return res.status(400).json({ error: "Add at least 2 other people" })
    }
    const members = []
    for (const raw of usernames.slice(0, 20)) {
      const rows = await sql`SELECT id FROM users WHERE username = ${String(raw).toLowerCase()} AND is_banned = FALSE AND is_deactivated = FALSE`
      if (rows.length > 0 && rows[0].id !== req.user.id) members.push(rows[0].id)
    }
    if (members.length < 2) return res.status(400).json({ error: "Could not find enough valid users" })

    const convo = await sql`INSERT INTO conversations (is_group, name, created_by) VALUES (TRUE, ${name.trim().slice(0, 80)}, ${req.user.id}) RETURNING id`
    await sql`INSERT INTO conversation_participants (conversation_id, user_id) VALUES (${convo[0].id}, ${req.user.id})`
    for (const m of members) {
      await sql`INSERT INTO conversation_participants (conversation_id, user_id) VALUES (${convo[0].id}, ${m}) ON CONFLICT DO NOTHING`
    }
    res.json({ conversationId: convo[0].id })
  } catch (err) {
    console.error("[v0] Group chat error:", err)
    res.status(500).json({ error: "Failed to create group" })
  }
})

// Messages in a conversation (marks as read). Supports ?after=<id> for polling.
router.get("/conversations/:id", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id)
    if (!(await isParticipant(id, req.user.id))) return res.status(403).json({ error: "Not your conversation" })
    const after = Number(req.query.after) || 0

    const [convo, messages, peerRead, myPart] = await Promise.all([
      sql`
        SELECT c.id, c.is_group, c.name,
          COALESCE((
            SELECT JSON_AGG(JSON_BUILD_OBJECT('id', u.id, 'username', u.username, 'full_name', u.full_name, 'avatar_url', u.avatar_url))
            FROM conversation_participants cp JOIN users u ON u.id = cp.user_id
            WHERE cp.conversation_id = c.id AND cp.user_id <> ${req.user.id}
          ), '[]') AS participants
        FROM conversations c WHERE c.id = ${id}
      `,
      sql`
        SELECT m.id, m.content, m.image_url, m.audio_url, m.audio_duration, m.shared_post_id, m.story_reply_id, m.created_at,
          u.id AS sender_id, u.username AS sender_username, u.avatar_url AS sender_avatar,
          p.image_url AS shared_post_image, p.caption AS shared_post_caption, pu.username AS shared_post_username,
          s.image_url AS story_image, s.bg_color AS story_bg, s.text_overlay AS story_text, su.username AS story_username
        FROM messages m
        JOIN users u ON u.id = m.sender_id
        LEFT JOIN posts p ON p.id = m.shared_post_id
        LEFT JOIN users pu ON pu.id = p.user_id
        LEFT JOIN stories s ON s.id = m.story_reply_id
        LEFT JOIN users su ON su.id = s.user_id
        WHERE m.conversation_id = ${id} AND m.id > ${after}
        ORDER BY m.created_at ASC
        LIMIT 100
      `,
      sql`
        SELECT MIN(last_read_at) AS peer_read_at
        FROM conversation_participants
        WHERE conversation_id = ${id} AND user_id <> ${req.user.id}
      `,
      sql`
        SELECT muted FROM conversation_participants
        WHERE conversation_id = ${id} AND user_id = ${req.user.id}
      `,
    ])
    await sql`UPDATE conversation_participants SET last_read_at = NOW() WHERE conversation_id = ${id} AND user_id = ${req.user.id}`
    res.json({
      conversation: convo[0],
      messages,
      peerReadAt: peerRead[0]?.peer_read_at || null,
      typing: isSomeoneElseTyping(id, req.user.id),
    })
  } catch (err) {
    console.error("[v0] Messages error:", err)
    res.status(500).json({ error: "Failed to load messages" })
  }
})

// Send message (text, shared post, or story reply)
router.post("/conversations/:id", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id)
    if (!(await isParticipant(id, req.user.id))) return res.status(403).json({ error: "Not your conversation" })
    const { content, sharedPostId, storyReplyId, imageUrl } = req.body || {}
    if (!content?.trim() && !sharedPostId && !imageUrl) return res.status(400).json({ error: "Message cannot be empty" })
    if (content && content.length > 2000) return res.status(400).json({ error: "Message is too long" })
    let storedImageUrl = null
    if (imageUrl) {
      if (typeof imageUrl !== "string" || imageUrl.length > 4_000_000 || !/^data:image\/(jpeg|png|webp|gif);base64,/.test(imageUrl)) {
        return res.status(400).json({ error: "Invalid image" })
      }
      // Upload to Blob storage so the DB only stores a small URL.
      storedImageUrl = await storeMediaIfDataUrl(imageUrl, "messages")
    }

    const rows = await sql`
      INSERT INTO messages (conversation_id, sender_id, content, image_url, shared_post_id, story_reply_id)
      VALUES (${id}, ${req.user.id}, ${content?.trim() || ""}, ${storedImageUrl}, ${Number(sharedPostId) || null}, ${Number(storyReplyId) || null})
      RETURNING id, content, image_url, shared_post_id, story_reply_id, created_at
    `
    typingState.get(id)?.delete(req.user.id)
    await sql`UPDATE conversation_participants SET last_read_at = NOW() WHERE conversation_id = ${id} AND user_id = ${req.user.id}`

    // Notify other participants (respecting prefs)
    const others = await sql`
      SELECT u.id, u.notif_prefs FROM conversation_participants cp
      JOIN users u ON u.id = cp.user_id
      WHERE cp.conversation_id = ${id} AND cp.user_id <> ${req.user.id}
    `
    for (const o of others) {
      if (o.notif_prefs?.messages !== false) {
        await sql`INSERT INTO notifications (user_id, actor_id, type) VALUES (${o.id}, ${req.user.id}, 'message')`
      }
    }
    res.json({
      message: { ...rows[0], sender_id: req.user.id, sender_username: req.user.username, sender_avatar: req.user.avatar_url },
    })
  } catch (err) {
    console.error("[v0] Send message error:", err)
    res.status(500).json({ error: "Failed to send message" })
  }
})

// Share a post to a user via DM
router.post("/share", requireAuth, async (req, res) => {
  try {
    const { username, postId } = req.body || {}
    const rows = await sql`SELECT id FROM users WHERE username = ${String(username || "").toLowerCase()}`
    if (rows.length === 0) return res.status(404).json({ error: "User not found" })
    const targetId = rows[0].id
    if (targetId === req.user.id) return res.status(400).json({ error: "You cannot share to yourself" })

    const post = await sql`SELECT id FROM posts WHERE id = ${Number(postId)}`
    if (post.length === 0) return res.status(404).json({ error: "Post not found" })

    // Reuse or create conversation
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
    await sql`INSERT INTO messages (conversation_id, sender_id, content, shared_post_id) VALUES (${convoId}, ${req.user.id}, 'Shared a post', ${Number(postId)})`
    res.json({ ok: true, conversationId: convoId })
  } catch (err) {
    console.error("[v0] Share error:", err)
    res.status(500).json({ error: "Failed to share post" })
  }
})

// Typing ping (in-memory; polled via GET /conversations/:id)
router.post("/conversations/:id/typing", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id)
    if (!(await isParticipant(id, req.user.id))) return res.status(403).json({ error: "Not your conversation" })
    setTyping(id, req.user.id)
    res.json({ ok: true })
  } catch {
    res.json({ ok: true })
  }
})

// Delete (1-on-1) or leave (group) a conversation
router.delete("/conversations/:id", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id)
    if (!(await isParticipant(id, req.user.id))) return res.status(403).json({ error: "Not your conversation" })
    const convo = await sql`SELECT is_group FROM conversations WHERE id = ${id}`
    if (convo.length === 0) return res.status(404).json({ error: "Conversation not found" })

    if (convo[0].is_group) {
      // Leave the group; delete it entirely if nobody is left
      await sql`DELETE FROM conversation_participants WHERE conversation_id = ${id} AND user_id = ${req.user.id}`
      const remaining = await sql`SELECT COUNT(*)::int AS c FROM conversation_participants WHERE conversation_id = ${id}`
      if (remaining[0].c === 0) {
        await sql`DELETE FROM messages WHERE conversation_id = ${id}`
        await sql`DELETE FROM conversations WHERE id = ${id}`
      }
    } else {
      await sql`DELETE FROM messages WHERE conversation_id = ${id}`
      await sql`DELETE FROM conversation_participants WHERE conversation_id = ${id}`
      await sql`DELETE FROM conversations WHERE id = ${id}`
    }
    typingState.delete(id)
    res.json({ ok: true })
  } catch (err) {
    console.error("[v0] Delete conversation error:", err)
    res.status(500).json({ error: "Failed to delete conversation" })
  }
})

export default router
