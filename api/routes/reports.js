import { Router } from "express"
import { sql } from "../lib/db.js"
import { requireAuth } from "../lib/auth.js"

const router = Router()

// Report content (post, comment, or user)
router.post("/", requireAuth, async (req, res) => {
  try {
    const { targetType, targetId, reason } = req.body || {}
    if (!["post", "comment", "user"].includes(targetType)) {
      return res.status(400).json({ error: "Invalid report type" })
    }
    const id = Number(targetId)
    if (!id) return res.status(400).json({ error: "Invalid target" })
    if (!reason?.trim()) return res.status(400).json({ error: "Please provide a reason" })
    if (reason.length > 500) return res.status(400).json({ error: "Reason is too long" })

    // Verify target exists
    let exists = []
    if (targetType === "post") exists = await sql`SELECT id FROM posts WHERE id = ${id}`
    if (targetType === "comment") exists = await sql`SELECT id FROM comments WHERE id = ${id}`
    if (targetType === "user") exists = await sql`SELECT id FROM users WHERE id = ${id}`
    if (exists.length === 0) return res.status(404).json({ error: "Content not found" })

    await sql`
      INSERT INTO reports (reporter_id, target_type, target_id, reason)
      VALUES (${req.user.id}, ${targetType}, ${id}, ${reason.trim()})
    `
    res.json({ ok: true })
  } catch (err) {
    console.error("[v0] Report error:", err)
    res.status(500).json({ error: "Failed to submit report" })
  }
})

export default router
