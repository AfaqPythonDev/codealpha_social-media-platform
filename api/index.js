import express from "express"
import cookieParser from "cookie-parser"
import path from "path"
import { fileURLToPath } from "url"

import authRoutes from "./routes/auth.js"
import postsRoutes from "./routes/posts.js"
import usersRoutes from "./routes/users.js"
import adminRoutes from "./routes/admin.js"
import storiesRoutes from "./routes/stories.js"
import messagesRoutes from "./routes/messages.js"
import reportsRoutes from "./routes/reports.js"
import insightsRoutes from "./routes/insights.js"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const publicDir = path.join(__dirname, "..", "public")

const app = express()

app.use(express.json({ limit: "60mb" }))
app.use(cookieParser())

// API routes
app.use("/api/auth", authRoutes)
app.use("/api/posts", postsRoutes)
app.use("/api/users", usersRoutes)
app.use("/api/admin", adminRoutes)
app.use("/api/stories", storiesRoutes)
app.use("/api/messages", messagesRoutes)
app.use("/api/reports", reportsRoutes)
app.use("/api/insights", insightsRoutes)

// Static frontend
app.use(express.static(publicDir))

// Page routes (clean URLs)
const page = (name) => (req, res) => res.sendFile(path.join(publicDir, name))
app.get("/", page("index.html"))
app.get("/login", page("login.html"))
app.get("/signup", page("signup.html"))
app.get("/profile/:username", page("profile.html"))
app.get("/admin", page("admin.html"))
app.get("/explore", page("explore.html"))
app.get("/messages", page("messages.html"))
app.get("/settings", page("settings.html"))
app.get("/insights", page("insights.html"))
app.get("/hashtag/:tag", page("hashtag.html"))

// 404 fallback
app.use((req, res) => {
  if (req.path.startsWith("/api/")) {
    return res.status(404).json({ error: "Not found" })
  }
  res.status(404).sendFile(path.join(publicDir, "index.html"))
})

export default app
