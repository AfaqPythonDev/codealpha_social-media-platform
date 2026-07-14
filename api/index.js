import express from "express"
import compression from "compression"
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
import { searchRouter, searchHistoryRouter } from "./routes/search.js"
import { reelsRouter, audioRouter } from "./routes/reels.js"
import uploadRoutes from "./routes/upload.js"
import mediaRoutes from "./routes/media.js"
import commentsRoutes from "./routes/comments.js"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const publicDir = path.join(__dirname, "..", "public")

const app = express()

app.use(compression())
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
app.use("/api/search", searchRouter)
app.use("/api/search-history", searchHistoryRouter)
app.use("/api/reels", reelsRouter)
app.use("/api/upload", uploadRoutes)
app.use("/api/media", mediaRoutes)
app.use("/api/comments", commentsRoutes)
app.use("/api/audio", audioRouter)

// Static frontend with long-lived caching for assets
app.use(
  express.static(publicDir, {
    setHeaders: (res, filePath) => {
      if (/\.(webp|png|jpe?g|gif|svg|ico|woff2?|mp4)$/i.test(filePath)) {
        // Images and fonts: cache for 30 days
        res.setHeader("Cache-Control", "public, max-age=2592000, immutable")
      } else if (/\.(js|css)$/i.test(filePath)) {
        // JS/CSS: cache for 1 hour, revalidate in background
        res.setHeader("Cache-Control", "public, max-age=3600, stale-while-revalidate=86400")
      } else {
        // HTML: always revalidate
        res.setHeader("Cache-Control", "no-cache")
      }
    },
  }),
)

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
app.get("/location/:name", page("location.html"))
app.get("/reels", page("reels.html"))
app.get("/reels/:reelId", page("reels.html"))
app.get("/audio/:audioId", page("audio.html"))

// Instagram-style short profile URLs (/username) — must come after all named routes.
// Only match plausible usernames so asset/unknown paths still 404 properly.
app.get("/:username", (req, res, next) => {
  if (!/^[a-zA-Z0-9_.]{3,30}$/.test(req.params.username)) return next()
  res.sendFile(path.join(publicDir, "profile.html"))
})

// 404 fallback
app.use((req, res) => {
  if (req.path.startsWith("/api/")) {
    return res.status(404).json({ error: "Not found" })
  }
  res.status(404).sendFile(path.join(publicDir, "index.html"))
})

export default app
