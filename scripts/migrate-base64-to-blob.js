// One-time migration: move base64 data-URL media out of the database into
// Vercel Blob storage, replacing each with a small public URL.
// Run: node --env-file=.env.local scripts/migrate-base64-to-blob.js
import { neon } from "@neondatabase/serverless"
import { storeMediaIfDataUrl } from "../api/lib/media.js"

const sql = neon(process.env.DATABASE_URL)

async function migrate(table, idCol, urlCol, prefix) {
  const rows = await sql.query(
    `SELECT ${idCol} AS id, ${urlCol} AS url FROM ${table} WHERE ${urlCol} LIKE 'data:%'`,
  )
  console.log(`${table}.${urlCol}: ${rows.length} base64 row(s) to migrate`)
  for (const row of rows) {
    try {
      const newUrl = await storeMediaIfDataUrl(row.url, prefix)
      await sql.query(`UPDATE ${table} SET ${urlCol} = $1 WHERE ${idCol} = $2`, [newUrl, row.id])
      console.log(`  migrated ${table} id=${row.id} (${row.url.length} chars -> ${newUrl.length} chars)`)
    } catch (err) {
      console.error(`  FAILED ${table} id=${row.id}:`, err.message)
    }
  }
}

await migrate("posts", "id", "image_url", "posts")
await migrate("post_images", "id", "image_url", "posts")
await migrate("stories", "id", "image_url", "stories")
await migrate("messages", "id", "image_url", "messages")
await migrate("users", "id", "avatar_url", "avatars")
await migrate("highlights", "id", "cover_url", "stories")
await migrate("highlight_items", "id", "image_url", "stories")

console.log("Migration complete.")
