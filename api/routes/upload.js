import { Router } from "express"
import { handleUpload } from "@vercel/blob/client"
import { requireAuth } from "../lib/auth.js"

const router = Router()

/**
 * Client-upload token endpoint for Vercel Blob.
 * Large media (videos, reels) is uploaded directly from the browser to Blob
 * storage, bypassing the 4.5MB serverless request body limit. The browser
 * calls this route to get a scoped, short-lived upload token, then PUTs the
 * file straight to Blob and sends only the resulting URL to our API.
 */
router.post("/", requireAuth, async (req, res) => {
  try {
    const jsonResponse = await handleUpload({
      body: req.body,
      request: req,
      onBeforeGenerateToken: async () => ({
        allowedContentTypes: [
          "image/jpeg",
          "image/png",
          "image/webp",
          "image/gif",
          "video/mp4",
          "video/quicktime",
          "video/webm",
          // Android camera formats
          "video/3gpp",
          "video/3gpp2",
          "video/x-matroska",
          "video/x-m4v",
          "video/ogg",
          // Android often reports an empty MIME type, which upload clients
          // normalize to application/octet-stream
          "application/octet-stream",
          "audio/webm",
          "audio/mp4",
          "audio/mpeg",
        ],
        maximumSizeInBytes: 100 * 1024 * 1024, // 100MB
        addRandomSuffix: true,
      }),
      // Called by Vercel Blob after the upload finishes (production only).
      // Nothing to do here: the client sends the final URL to our API itself.
      onUploadCompleted: async () => {},
    })
    res.json(jsonResponse)
  } catch (err) {
    console.error("[v0] Blob client-upload token error:", err.message)
    res.status(400).json({ error: err.message || "Upload authorization failed" })
  }
})

export default router
