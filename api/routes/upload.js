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
        // Wildcards accept ANY image/video/audio MIME a phone camera produces
        // (Android varies wildly: 3gpp, webm, matroska, avi, hevc, ...).
        // application/octet-stream covers files with an empty/unknown MIME.
        allowedContentTypes: ["image/*", "video/*", "audio/*", "application/octet-stream"],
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
