import { Router } from "express"
import bcrypt from "bcryptjs"
import { sql } from "../lib/db.js"
import { signToken, requireAuth } from "../lib/auth.js"

const router = Router()

const COOKIE_OPTS = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  maxAge: 7 * 24 * 60 * 60 * 1000,
  path: "/",
}

router.post("/signup", async (req, res) => {
  try {
    const { username, email, password, fullName } = req.body || {}

    if (!username || !email || !password) {
      return res.status(400).json({ error: "Username, email and password are required" })
    }
    if (!/^[a-zA-Z0-9_.]{3,30}$/.test(username)) {
      return res.status(400).json({ error: "Username must be 3-30 chars (letters, numbers, _ and .)" })
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: "Please enter a valid email" })
    }
    if (password.length < 6) {
      return res.status(400).json({ error: "Password must be at least 6 characters" })
    }

    const existing = await sql`SELECT id FROM users WHERE username = ${username.toLowerCase()} OR email = ${email.toLowerCase()}`
    if (existing.length > 0) {
      return res.status(409).json({ error: "Username or email already taken" })
    }

    const hash = await bcrypt.hash(password, 10)
    const rows = await sql`
      INSERT INTO users (username, email, password_hash, full_name)
      VALUES (${username.toLowerCase()}, ${email.toLowerCase()}, ${hash}, ${fullName || ""})
      RETURNING id, username, email, full_name, bio, avatar_url, is_admin
    `
    const user = rows[0]
    res.cookie("token", signToken(user), COOKIE_OPTS)
    res.json({ user })
  } catch (err) {
    console.error("[v0] Signup error:", err)
    res.status(500).json({ error: "Something went wrong, please try again" })
  }
})

router.post("/login", async (req, res) => {
  try {
    const { identifier, password } = req.body || {}
    if (!identifier || !password) {
      return res.status(400).json({ error: "Email/username and password are required" })
    }

    const rows = await sql`
      SELECT id, username, email, password_hash, full_name, bio, avatar_url, is_admin, is_banned, is_deactivated
      FROM users
      WHERE username = ${identifier.toLowerCase()} OR email = ${identifier.toLowerCase()}
    `
    if (rows.length === 0) return res.status(401).json({ error: "Invalid credentials" })

    const user = rows[0]
    if (user.is_banned) return res.status(403).json({ error: "Your account has been banned" })

    const valid = await bcrypt.compare(password, user.password_hash)
    if (!valid) return res.status(401).json({ error: "Invalid credentials" })

    // Logging in reactivates a deactivated account
    if (user.is_deactivated) {
      await sql`UPDATE users SET is_deactivated = FALSE WHERE id = ${user.id}`
    }
    delete user.is_deactivated

    delete user.password_hash
    res.cookie("token", signToken(user), COOKIE_OPTS)
    res.json({ user })
  } catch (err) {
    console.error("[v0] Login error:", err)
    res.status(500).json({ error: "Something went wrong, please try again" })
  }
})

router.post("/logout", (req, res) => {
  res.clearCookie("token", { path: "/" })
  res.json({ ok: true })
})

router.get("/me", requireAuth, (req, res) => {
  res.json({ user: req.user })
})

export default router
