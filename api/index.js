import express from "express"
import cookieParser from "cookie-parser"
import path from "path"
import { fileURLToPath } from "url"

import authRoutes from "./routes/auth.js"
import postsRoutes from "./routes/posts.js"
import usersRoutes from "./routes/users.js"
import adminRoutes from "./routes/admin.js"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const publicDir = path.join(__dirname, "..", "public")

const app = express()

app.use(express.json({ limit: "1mb" }))
app.use(cookieParser())

// API routes
app.use("/api/auth", authRoutes)
app.use("/api/posts", postsRoutes)
app.use("/api/users", usersRoutes)
app.use("/api/admin", adminRoutes)

// Static frontend
app.use(express.static(publicDir))

// Page routes (clean URLs)
const page = (name) => (req, res) => res.sendFile(path.join(publicDir, name))
app.get("/", page("index.html"))
app.get("/login", page("login.html"))
app.get("/signup", page("signup.html"))
app.get("/profile/:username", page("profile.html"))
app.get("/admin", page("admin.html"))

// 404 fallback
app.use((req, res) => {
  if (req.path.startsWith("/api/")) {
    return res.status(404).json({ error: "Not found" })
  }
  res.status(404).sendFile(path.join(publicDir, "index.html"))
})

export default app
