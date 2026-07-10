// Load local env vars (Vercel provides them automatically in production)
import fs from "node:fs"

for (const file of [".env.development.local", ".env.local", ".env"]) {
  if (fs.existsSync(file)) {
    try {
      process.loadEnvFile(file)
    } catch {}
  }
}

const { default: app } = await import("./api/index.js")

const PORT = process.env.PORT || 3000

app.listen(PORT, () => {
  console.log(`[v0] VibeGram server running on http://localhost:${PORT}`)
})
