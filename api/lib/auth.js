import jwt from "jsonwebtoken"
import { sql } from "./db.js"

const JWT_SECRET = process.env.JWT_SECRET || process.env.STACK_SECRET_SERVER_KEY || "dev-secret-change-me"

export function signToken(user) {
  return jwt.sign({ id: user.id, username: user.username, isAdmin: user.is_admin }, JWT_SECRET, {
    expiresIn: "7d",
  })
}

export async function requireAuth(req, res, next) {
  try {
    const token = req.cookies?.token
    if (!token) return res.status(401).json({ error: "Not authenticated" })
    const payload = jwt.verify(token, JWT_SECRET)
    const rows = await sql`SELECT id, username, email, full_name, bio, website, avatar_url, is_admin, is_banned, is_private, account_type, notif_prefs, gender, phone, show_suggestions FROM users WHERE id = ${payload.id}`
    if (rows.length === 0) return res.status(401).json({ error: "User not found" })
    if (rows[0].is_banned) return res.status(403).json({ error: "Your account has been banned" })
    req.user = rows[0]
    next()
  } catch {
    return res.status(401).json({ error: "Invalid session" })
  }
}

export function requireAdmin(req, res, next) {
  if (!req.user?.is_admin) return res.status(403).json({ error: "Admin access required" })
  next()
}
