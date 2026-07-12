import { Router } from "express"
import bcrypt from "bcryptjs"
import { sql } from "../lib/db.js"
import { requireAuth } from "../lib/auth.js"
import { storeMediaIfDataUrl } from "../lib/media.js"

const router = Router()

// ---------- discovery ----------

router.get("/suggestions", requireAuth, async (req, res) => {
  try {
    const users = await sql`
      SELECT u.id, u.username, u.full_name, u.avatar_url,
        (SELECT COUNT(*)::int FROM follows f WHERE f.following_id = u.id) AS follower_count
      FROM users u
      WHERE u.id <> ${req.user.id}
        AND u.is_banned = FALSE AND u.is_deactivated = FALSE
        AND COALESCE(u.show_suggestions, TRUE) = TRUE
        AND NOT EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = ${req.user.id} AND f.following_id = u.id)
        AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = ${req.user.id} AND b.blocked_id = u.id) OR (b.blocker_id = u.id AND b.blocked_id = ${req.user.id}))
      ORDER BY follower_count DESC, u.created_at DESC
      LIMIT 5
    `
    res.json({ users })
  } catch (err) {
    console.error("[v0] Suggestions error:", err)
    res.status(500).json({ error: "Failed to load suggestions" })
  }
})

// Search users + hashtags
router.get("/search", requireAuth, async (req, res) => {
  try {
    const q = (req.query.q || "").toString().trim()
    if (!q) return res.json({ users: [], hashtags: [] })
    const pattern = `%${q.replace(/^[@#]/, "")}%`
    const [users, hashtags] = await Promise.all([
      sql`
        SELECT id, username, full_name, avatar_url, is_private
        FROM users
        WHERE (username ILIKE ${pattern} OR full_name ILIKE ${pattern})
          AND is_banned = FALSE AND is_deactivated = FALSE
          AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = users.id AND b.blocked_id = ${req.user.id}) OR (b.blocker_id = ${req.user.id} AND b.blocked_id = users.id))
        ORDER BY username ASC
        LIMIT 15
      `,
      sql`
        SELECT tag, COUNT(*)::int AS post_count
        FROM post_hashtags
        WHERE tag ILIKE ${pattern}
        GROUP BY tag ORDER BY post_count DESC
        LIMIT 10
      `,
    ])
    res.json({ users, hashtags })
  } catch (err) {
    console.error("[v0] Search error:", err)
    res.status(500).json({ error: "Search failed" })
  }
})

// ---------- notifications ----------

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

// ---------- own account: profile / security / privacy / prefs ----------

// Live username availability check (used by the edit-profile form as the user types)
router.get("/username-available", requireAuth, async (req, res) => {
  try {
    const u = String(req.query.u || "").trim().toLowerCase()
    if (!/^[a-zA-Z0-9_.]{3,30}$/.test(u)) {
      return res.json({ available: false, reason: "Username must be 3-30 chars (letters, numbers, _ and .)" })
    }
    if (u === req.user.username) return res.json({ available: true, own: true })
    const taken = await sql`SELECT id FROM users WHERE username = ${u} AND id <> ${req.user.id}`
    res.json({ available: taken.length === 0, reason: taken.length > 0 ? "Username not available" : undefined })
  } catch {
    res.status(500).json({ error: "Check failed" })
  }
})

router.put("/me", requireAuth, async (req, res) => {
  try {
    const { fullName, bio, avatarUrl, website, username, email, gender, phone, showSuggestions } = req.body || {}
    const errors = {}

    // ---- Name (required, max 50, letters/spaces/basic punctuation) ----
    let newName = req.user.full_name
    if (fullName !== undefined) {
      const n = String(fullName).trim()
      if (!n) errors.name = "Name is required"
      else if (n.length > 50) errors.name = "Name is too long (max 50 characters)"
      else if (!/^[\p{L}\p{M}0-9 .,'’\-]+$/u.test(n)) errors.name = "Name contains invalid characters"
      else newName = n
    }

    // ---- Bio (optional, max 150) ----
    let newBio = req.user.bio
    if (bio !== undefined) {
      if (String(bio).length > 150) errors.bio = "Bio must be 150 characters or less"
      else newBio = String(bio)
    }

    // ---- Website (optional, must be valid URL; auto-prepend https://) ----
    let newWebsite = req.user.website
    if (website !== undefined) {
      let w = String(website).trim()
      if (w && !/^https?:\/\//i.test(w)) w = "https://" + w
      if (w) {
        try {
          const parsed = new URL(w)
          if (!parsed.hostname.includes(".")) throw new Error("bad host")
          if (w.length > 255) throw new Error("too long")
        } catch {
          errors.website = "Enter a valid website URL"
        }
      }
      if (!errors.website) newWebsite = w
    }

    // ---- Gender (optional, fixed options) ----
    let newGender = req.user.gender
    if (gender !== undefined) {
      const allowed = ["", "male", "female", "custom", "prefer_not_to_say"]
      if (!allowed.includes(String(gender))) errors.gender = "Invalid gender option"
      else newGender = String(gender)
    }

    // ---- Phone (optional, digits with optional country code) ----
    let newPhone = req.user.phone
    if (phone !== undefined) {
      const p = String(phone).trim()
      if (p && !/^\+?[0-9][0-9 \-()]{5,24}$/.test(p)) errors.phone = "Enter a valid phone number"
      else if (p) {
        const taken = await sql`SELECT id FROM users WHERE phone = ${p} AND phone <> '' AND id <> ${req.user.id}`
        if (taken.length > 0) errors.phone = "This phone number is already in use"
        else newPhone = p
      } else newPhone = ""
    }

    // ---- Username (unique, 3-30, alphanumeric + _ .) ----
    let newUsername = req.user.username
    if (username !== undefined && username.toLowerCase() !== req.user.username) {
      if (!/^[a-zA-Z0-9_.]{3,30}$/.test(username)) {
        errors.username = "Username must be 3-30 chars (letters, numbers, _ and .)"
      } else {
        const taken = await sql`SELECT id FROM users WHERE username = ${username.toLowerCase()} AND id <> ${req.user.id}`
        if (taken.length > 0) errors.username = "Username not available"
        else newUsername = username.toLowerCase()
      }
    }

    // ---- Email (valid format, unique) ----
    let newEmail = req.user.email
    if (email !== undefined && email.toLowerCase() !== req.user.email) {
      const e = String(email).trim().toLowerCase()
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) errors.email = "Enter a valid email address"
      else {
        const taken = await sql`SELECT id FROM users WHERE email = ${e} AND id <> ${req.user.id}`
        if (taken.length > 0) errors.email = "This email is already in use"
        else newEmail = e
      }
    }

    // ---- Show account suggestions toggle ----
    let newShowSug = req.user.show_suggestions
    if (showSuggestions !== undefined) newShowSug = showSuggestions === true

    if (Object.keys(errors).length > 0) {
      return res.status(400).json({ error: Object.values(errors)[0], fieldErrors: errors })
    }

    // Upload base64 avatar to Blob storage so the DB only stores a small URL.
    let newAvatar = req.user.avatar_url
    if (avatarUrl !== undefined) {
      newAvatar = await storeMediaIfDataUrl(avatarUrl, "avatars")
    }

    const rows = await sql`
      UPDATE users SET
        username = ${newUsername},
        full_name = ${newName},
        bio = ${newBio},
        avatar_url = ${newAvatar},
        website = ${newWebsite},
        email = ${newEmail},
        gender = ${newGender},
        phone = ${newPhone},
        show_suggestions = ${newShowSug}
      WHERE id = ${req.user.id}
      RETURNING id, username, email, full_name, bio, avatar_url, website, is_admin, is_private,
        account_type, notif_prefs, gender, phone, show_suggestions
    `
    res.json({ user: rows[0] })
  } catch (err) {
    console.error("[v0] Update profile error:", err)
    res.status(500).json({ error: "Failed to update profile" })
  }
})

router.put("/me/password", requireAuth, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {}
    if (!currentPassword || !newPassword) return res.status(400).json({ error: "Both passwords are required" })
    if (newPassword.length < 6) return res.status(400).json({ error: "New password must be at least 6 characters" })
    const rows = await sql`SELECT password_hash FROM users WHERE id = ${req.user.id}`
    const valid = await bcrypt.compare(currentPassword, rows[0].password_hash)
    if (!valid) return res.status(401).json({ error: "Current password is incorrect" })
    const hash = await bcrypt.hash(newPassword, 10)
    await sql`UPDATE users SET password_hash = ${hash} WHERE id = ${req.user.id}`
    res.json({ ok: true })
  } catch (err) {
    console.error("[v0] Password change error:", err)
    res.status(500).json({ error: "Failed to change password" })
  }
})

router.put("/me/privacy", requireAuth, async (req, res) => {
  try {
    const isPrivate = !!req.body?.isPrivate
    await sql`UPDATE users SET is_private = ${isPrivate} WHERE id = ${req.user.id}`
    // Going public auto-accepts pending requests
    if (!isPrivate) {
      const pending = await sql`SELECT requester_id FROM follow_requests WHERE target_id = ${req.user.id}`
      for (const p of pending) {
        await sql`INSERT INTO follows (follower_id, following_id) VALUES (${p.requester_id}, ${req.user.id}) ON CONFLICT DO NOTHING`
      }
      await sql`DELETE FROM follow_requests WHERE target_id = ${req.user.id}`
    }
    res.json({ isPrivate })
  } catch (err) {
    res.status(500).json({ error: "Failed to update privacy" })
  }
})

router.put("/me/account-type", requireAuth, async (req, res) => {
  try {
    const type = String(req.body?.accountType || "")
    if (!["personal", "creator", "business"].includes(type)) {
      return res.status(400).json({ error: "Invalid account type" })
    }
    await sql`UPDATE users SET account_type = ${type} WHERE id = ${req.user.id}`
    res.json({ accountType: type })
  } catch (err) {
    res.status(500).json({ error: "Failed to update account type" })
  }
})

router.put("/me/notification-prefs", requireAuth, async (req, res) => {
  try {
    const { likes, comments, follows, messages } = req.body || {}
    const prefs = {
      likes: likes !== false,
      comments: comments !== false,
      follows: follows !== false,
      messages: messages !== false,
    }
    await sql`UPDATE users SET notif_prefs = ${JSON.stringify(prefs)} WHERE id = ${req.user.id}`
    res.json({ prefs })
  } catch (err) {
    res.status(500).json({ error: "Failed to update preferences" })
  }
})

// Full data export
router.get("/me/export", requireAuth, async (req, res) => {
  try {
    const [profile, posts, comments, likes, followers, following, saved, messages] = await Promise.all([
      sql`SELECT id, username, email, full_name, bio, website, avatar_url, is_private, account_type, created_at FROM users WHERE id = ${req.user.id}`,
      sql`SELECT id, caption, image_url, location, is_archived, created_at FROM posts WHERE user_id = ${req.user.id} ORDER BY created_at`,
      sql`SELECT id, post_id, content, created_at FROM comments WHERE user_id = ${req.user.id} ORDER BY created_at`,
      sql`SELECT post_id, created_at FROM likes WHERE user_id = ${req.user.id} ORDER BY created_at`,
      sql`SELECT u.username, f.created_at FROM follows f JOIN users u ON u.id = f.follower_id WHERE f.following_id = ${req.user.id}`,
      sql`SELECT u.username, f.created_at FROM follows f JOIN users u ON u.id = f.following_id WHERE f.follower_id = ${req.user.id}`,
      sql`SELECT post_id, created_at FROM saved_posts WHERE user_id = ${req.user.id}`,
      sql`SELECT conversation_id, content, created_at FROM messages WHERE sender_id = ${req.user.id} ORDER BY created_at`,
    ])
    res.setHeader("Content-Disposition", `attachment; filename="vibegram-data-${req.user.username}.json"`)
    res.json({
      exported_at: new Date().toISOString(),
      profile: profile[0],
      posts,
      comments,
      likes,
      followers,
      following,
      saved_posts: saved,
      messages_sent: messages,
    })
  } catch (err) {
    console.error("[v0] Export error:", err)
    res.status(500).json({ error: "Failed to export data" })
  }
})

// Deactivate (soft) or permanently delete account
router.delete("/me", requireAuth, async (req, res) => {
  try {
    const { password, permanent } = req.body || {}
    if (!password) return res.status(400).json({ error: "Password is required" })
    const rows = await sql`SELECT password_hash FROM users WHERE id = ${req.user.id}`
    const valid = await bcrypt.compare(password, rows[0].password_hash)
    if (!valid) return res.status(401).json({ error: "Incorrect password" })

    if (permanent) {
      await sql`DELETE FROM users WHERE id = ${req.user.id}`
    } else {
      await sql`UPDATE users SET is_deactivated = TRUE WHERE id = ${req.user.id}`
    }
    res.clearCookie("token", { path: "/" })
    res.json({ ok: true })
  } catch (err) {
    console.error("[v0] Account deletion error:", err)
    res.status(500).json({ error: "Failed to process request" })
  }
})

// ---------- follow requests (private accounts) ----------

router.get("/me/follow-requests", requireAuth, async (req, res) => {
  try {
    const requests = await sql`
      SELECT r.id, r.created_at, u.id AS user_id, u.username, u.full_name, u.avatar_url
      FROM follow_requests r JOIN users u ON u.id = r.requester_id
      WHERE r.target_id = ${req.user.id}
      ORDER BY r.created_at DESC
    `
    res.json({ requests })
  } catch (err) {
    res.status(500).json({ error: "Failed to load requests" })
  }
})

router.post("/me/follow-requests/:id/accept", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id)
    const rows = await sql`SELECT requester_id FROM follow_requests WHERE id = ${id} AND target_id = ${req.user.id}`
    if (rows.length === 0) return res.status(404).json({ error: "Request not found" })
    await sql`INSERT INTO follows (follower_id, following_id) VALUES (${rows[0].requester_id}, ${req.user.id}) ON CONFLICT DO NOTHING`
    await sql`DELETE FROM follow_requests WHERE id = ${id}`
    await sql`INSERT INTO notifications (user_id, actor_id, type) VALUES (${rows[0].requester_id}, ${req.user.id}, 'follow_accept')`
    res.json({ ok: true })
  } catch (err) {
    res.status(500).json({ error: "Failed to accept request" })
  }
})

router.post("/me/follow-requests/:id/decline", requireAuth, async (req, res) => {
  try {
    await sql`DELETE FROM follow_requests WHERE id = ${Number(req.params.id)} AND target_id = ${req.user.id}`
    res.json({ ok: true })
  } catch (err) {
    res.status(500).json({ error: "Failed to decline request" })
  }
})

// ---------- close friends ----------

router.get("/me/close-friends", requireAuth, async (req, res) => {
  try {
    const users = await sql`
      SELECT u.id, u.username, u.full_name, u.avatar_url
      FROM close_friends cf JOIN users u ON u.id = cf.friend_id
      WHERE cf.user_id = ${req.user.id}
      ORDER BY u.username
    `
    res.json({ users })
  } catch (err) {
    res.status(500).json({ error: "Failed to load close friends" })
  }
})

// ---------- blocked / muted lists ----------

router.get("/me/blocked", requireAuth, async (req, res) => {
  try {
    const users = await sql`
      SELECT u.id, u.username, u.full_name, u.avatar_url
      FROM blocks b JOIN users u ON u.id = b.blocked_id
      WHERE b.blocker_id = ${req.user.id} ORDER BY b.created_at DESC
    `
    res.json({ users })
  } catch (err) {
    res.status(500).json({ error: "Failed to load blocked users" })
  }
})

router.get("/me/muted", requireAuth, async (req, res) => {
  try {
    const users = await sql`
      SELECT u.id, u.username, u.full_name, u.avatar_url
      FROM mutes m JOIN users u ON u.id = m.muted_id
      WHERE m.muter_id = ${req.user.id} ORDER BY m.created_at DESC
    `
    res.json({ users })
  } catch (err) {
    res.status(500).json({ error: "Failed to load muted users" })
  }
})

// ---------- public profile ----------

router.get("/:username", requireAuth, async (req, res) => {
  try {
    const username = req.params.username.toLowerCase()
    const rows = await sql`
      SELECT u.id, u.username, u.full_name, u.bio, u.website, u.avatar_url, u.is_admin, u.is_private, u.account_type, u.created_at,
        (SELECT COUNT(*)::int FROM posts p WHERE p.user_id = u.id AND p.is_archived = FALSE) AS post_count,
        (SELECT COUNT(*)::int FROM follows f WHERE f.following_id = u.id) AS follower_count,
        (SELECT COUNT(*)::int FROM follows f WHERE f.follower_id = u.id) AS following_count,
        EXISTS(SELECT 1 FROM follows f WHERE f.follower_id = ${req.user.id} AND f.following_id = u.id) AS followed_by_me,
        EXISTS(SELECT 1 FROM follow_requests r WHERE r.requester_id = ${req.user.id} AND r.target_id = u.id) AS requested_by_me,
        EXISTS(SELECT 1 FROM blocks b WHERE b.blocker_id = ${req.user.id} AND b.blocked_id = u.id) AS blocked_by_me,
        EXISTS(SELECT 1 FROM mutes m WHERE m.muter_id = ${req.user.id} AND m.muted_id = u.id) AS muted_by_me,
        EXISTS(SELECT 1 FROM close_friends cf WHERE cf.user_id = ${req.user.id} AND cf.friend_id = u.id) AS close_friend
      FROM users u
      WHERE u.username = ${username} AND u.is_banned = FALSE AND u.is_deactivated = FALSE
    `
    if (rows.length === 0) return res.status(404).json({ error: "User not found" })
    const profile = rows[0]

    // Blocked by them? Hide entirely.
    const blockedByThem = await sql`SELECT 1 FROM blocks WHERE blocker_id = ${profile.id} AND blocked_id = ${req.user.id}`
    if (blockedByThem.length > 0) return res.status(404).json({ error: "User not found" })

    const isOwn = profile.id === req.user.id
    const canSeePosts = isOwn || !profile.is_private || profile.followed_by_me

    let posts = []
    let highlights = []
    if (canSeePosts) {
      ;[posts, highlights] = await Promise.all([
        sql`
          SELECT p.id, p.caption, p.image_url, p.location, p.created_at,
            (SELECT COUNT(*)::int FROM likes l WHERE l.post_id = p.id) AS like_count,
            (SELECT COUNT(*)::int FROM comments c WHERE c.post_id = p.id) AS comment_count,
            (SELECT COUNT(*)::int FROM post_images pi WHERE pi.post_id = p.id) AS image_count,
            (SELECT COUNT(*)::int FROM post_views v WHERE v.post_id = p.id) AS view_count,
            (p.image_url ILIKE '%.mp4' OR p.image_url ILIKE '%.webm' OR p.image_url ILIKE '%.mov') AS is_video
          FROM posts p
          WHERE p.user_id = ${profile.id} AND p.is_archived = FALSE
          ORDER BY p.created_at DESC
        `,
        sql`
          SELECT h.id, h.title, h.cover_url,
            (SELECT COUNT(*)::int FROM highlight_items i WHERE i.highlight_id = h.id) AS item_count
          FROM highlights h WHERE h.user_id = ${profile.id}
          ORDER BY h.created_at DESC
        `,
      ])
    }
    res.json({ profile, posts, highlights, locked: !canSeePosts })
  } catch (err) {
    console.error("[v0] Profile error:", err)
    res.status(500).json({ error: "Failed to load profile" })
  }
})

// ---------- follow / block / mute / close friend toggles ----------

router.post("/:username/follow", requireAuth, async (req, res) => {
  try {
    const username = req.params.username.toLowerCase()
    const rows = await sql`SELECT id, is_private, notif_prefs FROM users WHERE username = ${username} AND is_banned = FALSE`
    if (rows.length === 0) return res.status(404).json({ error: "User not found" })
    const target = rows[0]
    if (target.id === req.user.id) return res.status(400).json({ error: "You cannot follow yourself" })

    const existing = await sql`SELECT id FROM follows WHERE follower_id = ${req.user.id} AND following_id = ${target.id}`
    if (existing.length > 0) {
      await sql`DELETE FROM follows WHERE follower_id = ${req.user.id} AND following_id = ${target.id}`
      const count = await sql`SELECT COUNT(*)::int AS c FROM follows WHERE following_id = ${target.id}`
      return res.json({ following: false, requested: false, followerCount: count[0].c })
    }

    // Pending request? Cancel it.
    const pending = await sql`SELECT id FROM follow_requests WHERE requester_id = ${req.user.id} AND target_id = ${target.id}`
    if (pending.length > 0) {
      await sql`DELETE FROM follow_requests WHERE requester_id = ${req.user.id} AND target_id = ${target.id}`
      const count = await sql`SELECT COUNT(*)::int AS c FROM follows WHERE following_id = ${target.id}`
      return res.json({ following: false, requested: false, followerCount: count[0].c })
    }

    if (target.is_private) {
      await sql`INSERT INTO follow_requests (requester_id, target_id) VALUES (${req.user.id}, ${target.id}) ON CONFLICT DO NOTHING`
      if (target.notif_prefs?.follows !== false) {
        await sql`INSERT INTO notifications (user_id, actor_id, type) VALUES (${target.id}, ${req.user.id}, 'follow_request')`
      }
      const count = await sql`SELECT COUNT(*)::int AS c FROM follows WHERE following_id = ${target.id}`
      return res.json({ following: false, requested: true, followerCount: count[0].c })
    }

    await sql`INSERT INTO follows (follower_id, following_id) VALUES (${req.user.id}, ${target.id}) ON CONFLICT DO NOTHING`
    if (target.notif_prefs?.follows !== false) {
      await sql`INSERT INTO notifications (user_id, actor_id, type) VALUES (${target.id}, ${req.user.id}, 'follow')`
    }
    const count = await sql`SELECT COUNT(*)::int AS c FROM follows WHERE following_id = ${target.id}`
    res.json({ following: true, requested: false, followerCount: count[0].c })
  } catch (err) {
    console.error("[v0] Follow error:", err)
    res.status(500).json({ error: "Failed to update follow" })
  }
})

router.post("/:username/block", requireAuth, async (req, res) => {
  try {
    const username = req.params.username.toLowerCase()
    const rows = await sql`SELECT id FROM users WHERE username = ${username}`
    if (rows.length === 0) return res.status(404).json({ error: "User not found" })
    const targetId = rows[0].id
    if (targetId === req.user.id) return res.status(400).json({ error: "You cannot block yourself" })

    const existing = await sql`SELECT id FROM blocks WHERE blocker_id = ${req.user.id} AND blocked_id = ${targetId}`
    let blocked
    if (existing.length > 0) {
      await sql`DELETE FROM blocks WHERE blocker_id = ${req.user.id} AND blocked_id = ${targetId}`
      blocked = false
    } else {
      await sql`INSERT INTO blocks (blocker_id, blocked_id) VALUES (${req.user.id}, ${targetId}) ON CONFLICT DO NOTHING`
      // Blocking removes follow relationships both ways
      await sql`DELETE FROM follows WHERE (follower_id = ${req.user.id} AND following_id = ${targetId}) OR (follower_id = ${targetId} AND following_id = ${req.user.id})`
      await sql`DELETE FROM follow_requests WHERE (requester_id = ${req.user.id} AND target_id = ${targetId}) OR (requester_id = ${targetId} AND target_id = ${req.user.id})`
      blocked = true
    }
    res.json({ blocked })
  } catch (err) {
    console.error("[v0] Block error:", err)
    res.status(500).json({ error: "Failed to update block" })
  }
})

router.post("/:username/mute", requireAuth, async (req, res) => {
  try {
    const username = req.params.username.toLowerCase()
    const rows = await sql`SELECT id FROM users WHERE username = ${username}`
    if (rows.length === 0) return res.status(404).json({ error: "User not found" })
    const targetId = rows[0].id
    if (targetId === req.user.id) return res.status(400).json({ error: "You cannot mute yourself" })

    const existing = await sql`SELECT id FROM mutes WHERE muter_id = ${req.user.id} AND muted_id = ${targetId}`
    let muted
    if (existing.length > 0) {
      await sql`DELETE FROM mutes WHERE muter_id = ${req.user.id} AND muted_id = ${targetId}`
      muted = false
    } else {
      await sql`INSERT INTO mutes (muter_id, muted_id) VALUES (${req.user.id}, ${targetId}) ON CONFLICT DO NOTHING`
      muted = true
    }
    res.json({ muted })
  } catch (err) {
    res.status(500).json({ error: "Failed to update mute" })
  }
})

router.post("/:username/close-friend", requireAuth, async (req, res) => {
  try {
    const username = req.params.username.toLowerCase()
    const rows = await sql`SELECT id FROM users WHERE username = ${username}`
    if (rows.length === 0) return res.status(404).json({ error: "User not found" })
    const targetId = rows[0].id
    if (targetId === req.user.id) return res.status(400).json({ error: "Invalid action" })

    const existing = await sql`SELECT id FROM close_friends WHERE user_id = ${req.user.id} AND friend_id = ${targetId}`
    let closeFriend
    if (existing.length > 0) {
      await sql`DELETE FROM close_friends WHERE user_id = ${req.user.id} AND friend_id = ${targetId}`
      closeFriend = false
    } else {
      await sql`INSERT INTO close_friends (user_id, friend_id) VALUES (${req.user.id}, ${targetId}) ON CONFLICT DO NOTHING`
      closeFriend = true
    }
    res.json({ closeFriend })
  } catch (err) {
    res.status(500).json({ error: "Failed to update close friends" })
  }
})

// ---------- profile tab grids (reels / tagged) ----------

// Resolve a profile target and verify the viewer may see its content.
// Returns { target } or { error: { status, message } }.
async function resolveVisibleTarget(viewerId, rawUsername) {
  const username = String(rawUsername || "").toLowerCase()
  const rows = await sql`
    SELECT id, is_private FROM users
    WHERE username = ${username} AND is_banned = FALSE AND is_deactivated = FALSE
  `
  if (rows.length === 0) return { error: { status: 404, message: "User not found" } }
  const target = rows[0]
  const blocked = await sql`
    SELECT 1 FROM blocks
    WHERE (blocker_id = ${target.id} AND blocked_id = ${viewerId})
       OR (blocker_id = ${viewerId} AND blocked_id = ${target.id})
  `
  if (blocked.length > 0) return { error: { status: 404, message: "User not found" } }
  if (target.id !== viewerId && target.is_private) {
    const follows = await sql`SELECT 1 FROM follows WHERE follower_id = ${viewerId} AND following_id = ${target.id}`
    if (follows.length === 0) return { error: { status: 403, message: "This account is private" } }
  }
  return { target }
}

// Reels tab: this user's video posts
router.get("/:username/reels", requireAuth, async (req, res) => {
  try {
    const { target, error } = await resolveVisibleTarget(req.user.id, req.params.username)
    if (error) return res.status(error.status).json({ error: error.message })
    const posts = await sql`
      SELECT p.id, p.caption, p.image_url, p.location, p.created_at,
        (SELECT COUNT(*)::int FROM likes l WHERE l.post_id = p.id) AS like_count,
        (SELECT COUNT(*)::int FROM comments c WHERE c.post_id = p.id) AS comment_count,
        (SELECT COUNT(*)::int FROM post_views v WHERE v.post_id = p.id) AS view_count,
        0 AS image_count,
        TRUE AS is_video
      FROM posts p
      WHERE p.user_id = ${target.id} AND p.is_archived = FALSE
        AND (p.image_url ILIKE '%.mp4' OR p.image_url ILIKE '%.webm' OR p.image_url ILIKE '%.mov')
      ORDER BY p.created_at DESC
    `
    res.json({ posts })
  } catch (err) {
    console.error("[v0] Reels tab error:", err)
    res.status(500).json({ error: "Failed to load reels" })
  }
})

// Tagged tab: posts (by others) in which this user is tagged
router.get("/:username/tagged", requireAuth, async (req, res) => {
  try {
    const { target, error } = await resolveVisibleTarget(req.user.id, req.params.username)
    if (error) return res.status(error.status).json({ error: error.message })
    // Each tagged post must itself be visible to the viewer (author privacy + blocks)
    const posts = await sql`
      SELECT p.id, p.caption, p.image_url, p.location, p.created_at,
        (SELECT COUNT(*)::int FROM likes l WHERE l.post_id = p.id) AS like_count,
        (SELECT COUNT(*)::int FROM comments c WHERE c.post_id = p.id) AS comment_count,
        (SELECT COUNT(*)::int FROM post_images pi WHERE pi.post_id = p.id) AS image_count,
        (SELECT COUNT(*)::int FROM post_views v WHERE v.post_id = p.id) AS view_count,
        (p.image_url ILIKE '%.mp4' OR p.image_url ILIKE '%.webm' OR p.image_url ILIKE '%.mov') AS is_video
      FROM post_tags pt
      JOIN posts p ON p.id = pt.post_id
      JOIN users author ON author.id = p.user_id
      WHERE pt.user_id = ${target.id}
        AND p.is_archived = FALSE
        AND author.is_banned = FALSE AND author.is_deactivated = FALSE
        AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = ${req.user.id} AND b.blocked_id = author.id) OR (b.blocker_id = author.id AND b.blocked_id = ${req.user.id}))
        AND (author.is_private = FALSE OR author.id = ${req.user.id} OR EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = ${req.user.id} AND f.following_id = author.id))
      ORDER BY p.created_at DESC
    `
    res.json({ posts })
  } catch (err) {
    console.error("[v0] Tagged tab error:", err)
    res.status(500).json({ error: "Failed to load tagged posts" })
  }
})

// Remove one of MY followers (own profile only)
router.delete("/me/followers/:username", requireAuth, async (req, res) => {
  try {
    const username = String(req.params.username || "").toLowerCase()
    const rows = await sql`SELECT id FROM users WHERE username = ${username}`
    if (rows.length === 0) return res.status(404).json({ error: "User not found" })
    await sql`DELETE FROM follows WHERE follower_id = ${rows[0].id} AND following_id = ${req.user.id}`
    const count = await sql`SELECT COUNT(*)::int AS c FROM follows WHERE following_id = ${req.user.id}`
    res.json({ ok: true, followerCount: count[0].c })
  } catch (err) {
    console.error("[v0] Remove follower error:", err)
    res.status(500).json({ error: "Failed to remove follower" })
  }
})

// ---------- followers / following ----------

router.get("/:username/followers", requireAuth, async (req, res) => {
  try {
    const username = req.params.username.toLowerCase()
    const { error } = await resolveVisibleTarget(req.user.id, username)
    if (error) return res.status(error.status).json({ error: error.message })
    const users = await sql`
      SELECT u.id, u.username, u.full_name, u.avatar_url,
        EXISTS(SELECT 1 FROM follows f2 WHERE f2.follower_id = ${req.user.id} AND f2.following_id = u.id) AS followed_by_me
      FROM follows f
      JOIN users target ON target.username = ${username}
      JOIN users u ON u.id = f.follower_id
      WHERE f.following_id = target.id AND u.is_banned = FALSE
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
    const { error } = await resolveVisibleTarget(req.user.id, username)
    if (error) return res.status(error.status).json({ error: error.message })
    const users = await sql`
      SELECT u.id, u.username, u.full_name, u.avatar_url,
        EXISTS(SELECT 1 FROM follows f2 WHERE f2.follower_id = ${req.user.id} AND f2.following_id = u.id) AS followed_by_me
      FROM follows f
      JOIN users source ON source.username = ${username}
      JOIN users u ON u.id = f.following_id
      WHERE f.follower_id = source.id AND u.is_banned = FALSE
      ORDER BY f.created_at DESC LIMIT 100
    `
    res.json({ users })
  } catch (err) {
    res.status(500).json({ error: "Failed to load following" })
  }
})

export default router
