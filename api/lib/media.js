import { put } from "@vercel/blob"

const EXT_BY_MIME = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/webm": "webm",
  // Android camera formats
  "video/3gpp": "3gp",
  "video/3gpp2": "3g2",
  "video/x-matroska": "mkv",
  "video/x-m4v": "m4v",
  "video/ogg": "ogv",
  // Android often reports an empty/generic MIME type for videos
  "application/octet-stream": "bin",
  "audio/webm": "weba",
  "audio/mp4": "m4a",
  "audio/mpeg": "mp3",
}

/**
 * If `url` is a base64 data URL, upload it to Vercel Blob and return the blob URL.
 * Otherwise (http/https path or regular file path), return it unchanged.
 * This keeps giant base64 strings OUT of the database so feed responses stay small.
 */
export async function storeMediaIfDataUrl(url, prefix = "media") {
  if (typeof url !== "string" || !url.startsWith("data:")) return url

  // MIME part is optional: Android can produce "data:;base64,..." (empty type)
  const match = url.match(/^data:([a-z]+\/[a-z0-9.+-]+)?;base64,(.+)$/i)
  if (!match) throw new Error("Invalid data URL")

  const mime = (match[1] || "application/octet-stream").toLowerCase()
  // Known MIME → extension, otherwise derive from the MIME subtype so any
  // image/video/audio format a phone produces is accepted (e.g. video/avi,
  // image/heic). Reject only non-media MIME categories.
  let ext = EXT_BY_MIME[mime]
  if (!ext) {
    if (!/^(image|video|audio)\//.test(mime)) throw new Error("Unsupported media type")
    ext = (mime.split("/")[1] || "bin").replace(/[^a-z0-9]/g, "") || "bin"
  }

  // If Blob storage is not configured, store the data URL directly in the DB
  // instead of failing the whole request.
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    console.warn("[v0] BLOB_READ_WRITE_TOKEN not set - storing media as data URL")
    return url
  }

  const buffer = Buffer.from(match[2], "base64")
  const name = `${prefix}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`

  try {
    // The connected Blob store is PRIVATE - "public" access is rejected.
    const blob = await put(name, buffer, {
      access: "private",
      contentType: mime,
    })
    // Private blob URLs 403 in <img>/<video> tags; serve via our media proxy.
    return "/api/media?u=" + encodeURIComponent(blob.url)
  } catch (err) {
    // Blob upload failed (bad token, network, etc.) - fall back to the data URL
    // so the user's post/story still goes through.
    console.error("[v0] Blob upload failed, falling back to data URL:", err.message)
    return url
  }
}
