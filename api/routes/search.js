import { Router } from "express"
import { sql } from "../lib/db.js"
import { requireAuth } from "../lib/auth.js"

export const searchRouter = Router()
export const searchHistoryRouter = Router()

/* ---------- search-as-you-type ----------
   GET /api/search?q=<query>&type=top|accounts|tags|places */

async function searchAccounts(viewerId, pattern, limit) {
  return sql`
    SELECT u.id, u.username, u.full_name, u.avatar_url, u.is_private,
      EXISTS(SELECT 1 FROM follows f WHERE f.follower_id = u.id AND f.following_id = ${viewerId}) AS follows_you,
      EXISTS(SELECT 1 FROM follows f WHERE f.follower_id = ${viewerId} AND f.following_id = u.id) AS followed_by_me
    FROM users u
    WHERE (u.username ILIKE ${pattern} OR u.full_name ILIKE ${pattern})
      AND u.is_banned = FALSE AND u.is_deactivated = FALSE
      AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = u.id AND b.blocked_id = ${viewerId}) OR (b.blocker_id = ${viewerId} AND b.blocked_id = u.id))
    ORDER BY
      followed_by_me DESC, follows_you DESC,
      (u.username ILIKE ${pattern.replace(/^%/, "")}) DESC,
      (SELECT COUNT(*) FROM follows f WHERE f.following_id = u.id) DESC,
      u.username ASC
    LIMIT ${limit}
  `
}

async function searchTags(pattern, limit) {
  return sql`
    SELECT tag, COUNT(*)::int AS post_count
    FROM post_hashtags
    WHERE tag ILIKE ${pattern}
    GROUP BY tag
    ORDER BY post_count DESC, tag ASC
    LIMIT ${limit}
  `
}

async function searchPlaces(pattern, limit) {
  return sql`
    SELECT MIN(p.location) AS name, COUNT(*)::int AS post_count
    FROM posts p
    JOIN users u ON u.id = p.user_id
    WHERE p.location <> '' AND p.location ILIKE ${pattern}
      AND p.is_archived = FALSE AND u.is_banned = FALSE AND u.is_deactivated = FALSE
    GROUP BY LOWER(p.location)
    ORDER BY post_count DESC, name ASC
    LIMIT ${limit}
  `
}

searchRouter.get("/", requireAuth, async (req, res) => {
  try {
    const raw = (req.query.q || "").toString().trim()
    const type = (req.query.type || "top").toString()
    // Case-insensitive; ignore a manually typed "#" or "@" prefix
    const q = raw.replace(/^[@#]/, "")
    if (!q) return res.json({ users: [], hashtags: [], places: [] })
    const pattern = `%${q}%`

    if (type === "accounts") {
      const users = await searchAccounts(req.user.id, pattern, 20)
      return res.json({ users, hashtags: [], places: [] })
    }
    if (type === "tags") {
      const hashtags = await searchTags(pattern, 20)
      return res.json({ users: [], hashtags, places: [] })
    }
    if (type === "places") {
      const places = await searchPlaces(pattern, 20)
      return res.json({ users: [], hashtags: [], places })
    }

    // "top": blended results — accounts first, then tags, then places
    const [users, hashtags, places] = await Promise.all([
      searchAccounts(req.user.id, pattern, 8),
      searchTags(pattern, 5),
      searchPlaces(pattern, 4),
    ])
    res.json({ users, hashtags, places })
  } catch (err) {
    console.error("[v0] Search error:", err)
    res.status(500).json({ error: "Search failed" })
  }
})

/* ---------- recent search history (persisted per user) ---------- */

// GET /api/search-history — most recent first
searchHistoryRouter.get("/", requireAuth, async (req, res) => {
  try {
    const items = await sql`
      SELECT h.id, h.query_type, h.target_id, h.target_text, h.searched_at,
        u.username, u.full_name, u.avatar_url
      FROM search_history h
      LEFT JOIN users u ON u.id = h.target_id
      WHERE h.user_id = ${req.user.id}
        AND (h.query_type <> 'account' OR (u.id IS NOT NULL AND u.is_banned = FALSE AND u.is_deactivated = FALSE))
      ORDER BY h.searched_at DESC
      LIMIT 20
    `
    res.json({ items })
  } catch (err) {
    console.error("[v0] Search history error:", err)
    res.status(500).json({ error: "Failed to load search history" })
  }
})

// POST /api/search-history — record a clicked result
searchHistoryRouter.post("/", requireAuth, async (req, res) => {
  try {
    const { queryType, targetId, targetText } = req.body || {}
    if (!["account", "hashtag", "place"].includes(queryType)) {
      return res.status(400).json({ error: "Invalid queryType" })
    }
    const id = queryType === "account" ? Number(targetId) : null
    const text = queryType === "account" ? "" : String(targetText || "").trim().toLowerCase().replace(/^#/, "")
    if (queryType === "account" && !Number.isInteger(id)) return res.status(400).json({ error: "targetId required" })
    if (queryType !== "account" && !text) return res.status(400).json({ error: "targetText required" })

    // Upsert: refresh timestamp if the same entry already exists
    await sql`
      INSERT INTO search_history (user_id, query_type, target_id, target_text)
      VALUES (${req.user.id}, ${queryType}, ${id}, ${text})
      ON CONFLICT (user_id, query_type, COALESCE(target_id, 0), target_text)
      DO UPDATE SET searched_at = NOW()
    `
    // Keep only the 30 newest entries per user
    await sql`
      DELETE FROM search_history
      WHERE user_id = ${req.user.id}
        AND id NOT IN (SELECT id FROM search_history WHERE user_id = ${req.user.id} ORDER BY searched_at DESC LIMIT 30)
    `
    res.json({ ok: true })
  } catch (err) {
    console.error("[v0] Record search error:", err)
    res.status(500).json({ error: "Failed to record search" })
  }
})

// DELETE /api/search-history/:id — remove a single recent item
searchHistoryRouter.delete("/:id(\\d+)", requireAuth, async (req, res) => {
  try {
    await sql`DELETE FROM search_history WHERE id = ${Number(req.params.id)} AND user_id = ${req.user.id}`
    res.json({ ok: true })
  } catch (err) {
    res.status(500).json({ error: "Failed to remove item" })
  }
})

// DELETE /api/search-history — "Clear all"
searchHistoryRouter.delete("/", requireAuth, async (req, res) => {
  try {
    await sql`DELETE FROM search_history WHERE user_id = ${req.user.id}`
    res.json({ ok: true })
  } catch (err) {
    res.status(500).json({ error: "Failed to clear history" })
  }
})
