import { neon } from "@neondatabase/serverless"

const sql = neon(process.env.DATABASE_URL)

const updates = [
  { title: "Happy Alley", url: "https://www.hochmuth.com/uploads/1/3/6/1/13611351/kevin_macleod_-_happy_alley.mp3" },
  { title: "Achievements", url: "https://www.hochmuth.com/uploads/1/3/6/1/13611351/kevin_macleod_-_achievements.mp3" },
  { title: "SoundHelix Journey", url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3" },
  { title: "Urban Energy", url: "https://www.hochmuth.com/uploads/1/3/6/1/13611351/kevin_macleod_-_happy_alley.mp3" },
  { title: "Peaceful Moment", url: "https://www.hochmuth.com/uploads/1/3/6/1/13611351/kevin_macleod_-_ukulele.mp3" },
  { title: "Ocean Waves", url: "https://www.hochmuth.com/uploads/1/3/6/1/13611351/kevin_macleod_-_ukulele.mp3" },
  { title: "Victory!", url: "https://www.hochmuth.com/uploads/1/3/6/1/13611351/kevin_macleod_-_happy_alley.mp3" },
  { title: "Golden Hour", url: "https://www.hochmuth.com/uploads/1/3/6/1/13611351/kevin_macleod_-_ukulele.mp3" },
]

async function main() {
  for (const { title, url } of updates) {
    await sql`UPDATE audio_tracks SET audio_url = ${url} WHERE title = ${title}`
    console.log("[v0] Updated:", title)
  }
  console.log("[v0] All audio URLs updated")
}

main().catch((err) => {
  console.error("[v0] Update failed:", err)
  process.exit(1)
})
