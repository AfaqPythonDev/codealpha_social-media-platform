import { Router } from "express"
import { get } from "@vercel/blob"

const router = Router()

/**
 * Streaming proxy for PRIVATE Vercel Blob media.
 * The connected Blob store is private, so blob URLs return 403 when used
 * directly in <img>/<video> tags. Media URLs stored in the DB point here
 * instead (/api/media?u=<blob url>), and this route streams the file using
 * the server's BLOB_READ_WRITE_TOKEN. Range requests are forwarded so video
 * seeking works.
 */
router.get("/", async (req, res) => {
  try {
    const u = req.query.u
    if (typeof u !== "string" || !u) {
      return res.status(400).json({ error: "Missing media URL" })
    }

    let parsed
    try {
      parsed = new URL(u)
    } catch {
      return res.status(400).json({ error: "Invalid media URL" })
    }
    // Only proxy Vercel Blob storage URLs - never arbitrary hosts (SSRF guard).
    if (parsed.protocol !== "https:" || !parsed.hostname.endsWith(".blob.vercel-storage.com")) {
      return res.status(400).json({ error: "Invalid media host" })
    }

    const passHeaders = {}
    if (req.headers.range) passHeaders.range = req.headers.range

    const result = await get(u, { access: "private", headers: passHeaders })
    if (!result) return res.status(404).json({ error: "Media not found" })

    const { stream, headers } = result
    const copy = ["content-type", "content-length", "content-range", "accept-ranges", "etag", "last-modified"]
    for (const h of copy) {
      const v = headers?.get?.(h)
      if (v) res.setHeader(h, v)
    }
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable")
    res.status(req.headers.range && headers?.get?.("content-range") ? 206 : 200)

    const { Readable } = await import("node:stream")
    Readable.fromWeb(stream).pipe(res)
  } catch (err) {
    console.error("[v0] Media proxy error:", err.message)
    if (!res.headersSent) res.status(500).json({ error: "Failed to load media" })
  }
})

export default router
