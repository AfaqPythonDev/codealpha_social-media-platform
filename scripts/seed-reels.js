/* Seed script: real video reels from random users with real captions,
 * plus likes and random comments on every post/reel.
 * Videos are real footage stored in the project's private Blob store and
 * served through the /api/media proxy (same pattern as user uploads).
 *
 * Run: DATABASE_URL=... node scripts/seed-reels.js
 */
import { neon } from "@neondatabase/serverless"

const sql = neon(process.env.DATABASE_URL)

const proxy = (blobUrl) => "/api/media?u=" + encodeURIComponent(blobUrl)

/* Royalty-free audio URLs from various creative commons sources */
const AUDIO_URLS = {
  upbeat: "https://www.hochmuth.com/uploads/1/3/6/1/13611351/kevin_macleod_-_happy_alley.mp3", // Energy
  journey: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3", // Journey/driving
  calm: "https://www.hochmuth.com/uploads/1/3/6/1/13611351/kevin_macleod_-_ukulele.mp3", // Peaceful
  epic: "https://www.hochmuth.com/uploads/1/3/6/1/13611351/kevin_macleod_-_achievements.mp3", // Sports/drama
}

/* Reels: username -> real video + caption matching the actual footage */
const REELS = [
  {
    username: "usman_tariq",
    video: proxy(
      "https://fs1qcurendwp9bae.private.blob.vercel-storage.com/reels/street-football-tricks-j2cSMlqQqW8gsYP6Tz92MRFLwl4bRU.mp4",
    ),
    caption:
      "These guys took street football to a whole new level. Watch till the end! #StreetFootball #Skills #Freestyle",
    location: "Lahore",
    hoursAgo: 4,
    audioUrl: AUDIO_URLS.upbeat,
    audioTitle: "Happy Alley",
    audioArtist: "Kevin MacLeod",
  },
  {
    username: "ali_hassan",
    video: proxy(
      "https://fs1qcurendwp9bae.private.blob.vercel-storage.com/reels/messi-ronaldo-figures-LGzB3Ijf0pUJHglFVqapqeqlfJGR8C.mp4",
    ),
    caption: "Messi vs Ronaldo, settled once and for all on my desk. Who wins this one? #Messi #Ronaldo #Football",
    location: "Islamabad",
    hoursAgo: 9,
    audioUrl: AUDIO_URLS.epic,
    audioTitle: "Achievements",
    audioArtist: "Kevin MacLeod",
  },
  {
    username: "bilal_ahmed",
    video: proxy(
      "https://fs1qcurendwp9bae.private.blob.vercel-storage.com/reels/mountain-roadtrip-d41JsSlDLKzVvKfD8HsOS5jgs2ym7A.mp4",
    ),
    caption:
      "POV: driving straight into the mountains. Best therapy that money can't buy. #RoadTrip #MountainsAreCalling #Travel",
    location: "Karakoram Highway",
    hoursAgo: 14,
    audioUrl: AUDIO_URLS.journey,
    audioTitle: "SoundHelix Journey",
    audioArtist: "Original Audio",
  },
  {
    username: "mahnoor_shaikh",
    video: proxy(
      "https://fs1qcurendwp9bae.private.blob.vercel-storage.com/reels/dubai-metro-29MSVwj051RMfUxxrcFHVZlF3sf2k0.mp4",
    ),
    caption: "Front seat of the metro with the whole skyline ahead. The city moves different from up here. #Dubai #Travel #CityLife",
    location: "Dubai, UAE",
    hoursAgo: 20,
    audioUrl: AUDIO_URLS.upbeat,
    audioTitle: "Urban Energy",
    audioArtist: "Kevin MacLeod",
  },
  {
    username: "ahmed_raza",
    video: proxy(
      "https://fs1qcurendwp9bae.private.blob.vercel-storage.com/reels/sunset-sea-sit-YTZLETFF1YS8pCWUVq9kljQGBTPmNF.mp4",
    ),
    caption: "Left the camera rolling and just sat there. Sea, sunset, silence. #Sunset #SeaView #Peace",
    location: "Gwadar, Balochistan",
    hoursAgo: 27,
    audioUrl: AUDIO_URLS.calm,
    audioTitle: "Peaceful Moment",
    audioArtist: "Kevin MacLeod",
  },
  {
    username: "fatima_noor",
    video: proxy(
      "https://fs1qcurendwp9bae.private.blob.vercel-storage.com/reels/ocean-waves-rocks-pk4dSCATt8BEIqeHnHMCISm4Ky5Tbc.mp4",
    ),
    caption: "Sound on for this one. Waves crashing on the rocks never gets old. #Ocean #Waves #SoundOn",
    location: "Coastal Highway, Balochistan",
    hoursAgo: 33,
    audioUrl: AUDIO_URLS.calm,
    audioTitle: "Ocean Waves",
    audioArtist: "Original Audio",
  },
  {
    username: "ayesha_khan",
    video: proxy(
      "https://fs1qcurendwp9bae.private.blob.vercel-storage.com/reels/team-celebration-ZgQyNoRCO4rO0ZCMLMUjdC18i8SIni.mp4",
    ),
    caption: "When the whole team finally ships the project. We earned this moment! #TeamWork #OfficeLife #Win",
    location: "Lahore",
    hoursAgo: 41,
    audioUrl: AUDIO_URLS.upbeat,
    audioTitle: "Victory!",
    audioArtist: "Kevin MacLeod",
  },
  {
    username: "zainab_iqbal",
    video: proxy(
      "https://fs1qcurendwp9bae.private.blob.vercel-storage.com/reels/wheat-fields-9qTHeAUpSaGmri6b0O7XFm1lNOUoWa.mp4",
    ),
    caption: "Wheat season back in the village. Punjab in one golden frame. #Punjab #WheatFields #GoldenHour",
    location: "Punjab",
    hoursAgo: 50,
    audioUrl: AUDIO_URLS.calm,
    audioTitle: "Golden Hour",
    audioArtist: "Original Audio",
  },
]

/* Per-reel comments (index matches REELS order) */
const REEL_COMMENTS = [
  [
    { username: "ali_hassan", content: "That last trick was insane, watched it three times!" },
    { username: "ahmed_raza", content: "Gali talent > academy talent. Prove me wrong." },
    { username: "bilal_ahmed", content: "How do they even balance like that??" },
  ],
  [
    { username: "usman_tariq", content: "Messi all day bro, no debate." },
    { username: "mahnoor_shaikh", content: "The detail on these figures is crazy!" },
  ],
  [
    { username: "mahnoor_shaikh", content: "This road is on my bucket list. Which section is this?" },
    { username: "fatima_noor", content: "The mountain at the end, SubhanAllah!" },
    { username: "ali_hassan", content: "Adding this to my summer plan right now." },
  ],
  [
    { username: "ayesha_khan", content: "The skyline view from the front seat is unreal!" },
    { username: "zainab_iqbal", content: "Dubai metro is so clean mashAllah." },
  ],
  [
    { username: "fatima_noor", content: "This is the kind of peace I need right now." },
    { username: "bilal_ahmed", content: "Gwadar sunsets are so underrated." },
  ],
  [
    { username: "ahmed_raza", content: "Played this on loop while working. Instant calm." },
    { username: "mahnoor_shaikh", content: "Nature's white noise. Beautiful shot!" },
    { username: "usman_tariq", content: "Coastal highway trip when??" },
  ],
  [
    { username: "ali_hassan", content: "Ship it energy! Congrats to the whole team." },
    { username: "fatima_noor", content: "This is the best feeling ever, congrats!" },
  ],
  [
    { username: "ahmed_raza", content: "Punjab da jatt spirit! This is home." },
    { username: "ayesha_khan", content: "The golden tones in this are gorgeous." },
    { username: "bilal_ahmed", content: "Nothing beats village views in wheat season." },
  ],
]

/* Generic comments sprinkled randomly on existing posts that need more activity */
const GENERIC_COMMENTS = [
  "This is such a great shot!",
  "Love this! Keep them coming.",
  "Wow, saved this one.",
  "The vibes in this post are unmatched.",
  "MashaAllah, beautiful!",
  "Okay this is going on my feed favorites.",
  "Who else stopped scrolling for this?",
  "Absolutely stunning capture.",
  "This deserves way more likes.",
  "Can't get over how good this looks.",
]

function pickRandom(arr, n) {
  return [...arr].sort(() => Math.random() - 0.5).slice(0, n)
}

async function main() {
  const users = await sql`SELECT id, username FROM users WHERE is_admin = FALSE AND is_banned = FALSE`
  const idByUsername = Object.fromEntries(users.map((u) => [u.username, u.id]))
  const allIds = users.map((u) => u.id)

  console.log("[v0] Creating reels...")
  const reelPostIds = []
  for (const r of REELS) {
    const userId = idByUsername[r.username]
    if (!userId) {
      console.warn("[v0] Skipping reel, user not found:", r.username)
      reelPostIds.push(null)
      continue
    }

    const existing = await sql`SELECT id FROM posts WHERE user_id = ${userId} AND image_url = ${r.video}`
    if (existing.length > 0) {
      reelPostIds.push(existing[0].id)
      console.log("[v0] Reel already exists for", r.username, "- post", existing[0].id)
      continue
    }

    const createdAt = new Date(Date.now() - r.hoursAgo * 60 * 60 * 1000).toISOString()
    const track = await sql`
      INSERT INTO audio_tracks (title, artist_name, owner_user_id, audio_url)
      VALUES (${r.audioTitle || "Original Audio"}, ${r.audioArtist || r.username}, ${userId}, ${r.audioUrl || null})
      RETURNING id
    `
    const rows = await sql`
      INSERT INTO posts (user_id, caption, image_url, location, is_reel, audio_id, reel_in_feed, created_at)
      VALUES (${userId}, ${r.caption}, ${r.video}, ${r.location}, TRUE, ${track[0].id}, TRUE, ${createdAt})
      RETURNING id
    `
    const postId = rows[0].id
    reelPostIds.push(postId)

    await sql`
      INSERT INTO reel_clips (post_id, url, position, trim_start, trim_end, speed)
      VALUES (${postId}, ${r.video}, 0, 0, 0, 1)
    `

    const tags = [...r.caption.matchAll(/#([\p{L}\p{N}_]{1,79})/gu)].map((m) => m[1].toLowerCase())
    for (const tag of tags) {
      await sql`INSERT INTO post_hashtags (post_id, tag) VALUES (${postId}, ${tag}) ON CONFLICT DO NOTHING`
    }
    console.log("[v0] Created reel", postId, "by", r.username)
  }

  console.log("[v0] Adding comments to reels...")
  for (let i = 0; i < REELS.length; i++) {
    const postId = reelPostIds[i]
    if (!postId) continue
    for (const c of REEL_COMMENTS[i] || []) {
      const userId = idByUsername[c.username]
      if (!userId) continue
      const existing = await sql`
        SELECT id FROM comments WHERE post_id = ${postId} AND user_id = ${userId} AND content = ${c.content}
      `
      if (existing.length === 0) {
        await sql`INSERT INTO comments (post_id, user_id, content) VALUES (${postId}, ${userId}, ${c.content})`
      }
    }
  }

  console.log("[v0] Adding likes to every post...")
  const allPosts = await sql`SELECT id, user_id FROM posts`
  for (const post of allPosts) {
    const likers = pickRandom(
      allIds.filter((id) => id !== post.user_id),
      4 + Math.floor(Math.random() * 4), // 4-7 likers
    )
    for (const likerId of likers) {
      await sql`
        INSERT INTO likes (post_id, user_id) VALUES (${post.id}, ${likerId})
        ON CONFLICT (post_id, user_id) DO NOTHING
      `
    }
  }

  console.log("[v0] Adding random comments to posts with little activity...")
  for (const post of allPosts) {
    const count = await sql`SELECT COUNT(*)::int AS c FROM comments WHERE post_id = ${post.id}`
    if (count[0].c >= 2) continue
    const commenters = pickRandom(
      allIds.filter((id) => id !== post.user_id),
      2 - count[0].c,
    )
    for (const commenterId of commenters) {
      const content = GENERIC_COMMENTS[Math.floor(Math.random() * GENERIC_COMMENTS.length)]
      const existing = await sql`
        SELECT id FROM comments WHERE post_id = ${post.id} AND user_id = ${commenterId} AND content = ${content}
      `
      if (existing.length === 0) {
        await sql`INSERT INTO comments (post_id, user_id, content) VALUES (${post.id}, ${commenterId}, ${content})`
      }
    }
  }

  const summary = await sql`
    SELECT
      (SELECT count(*)::int FROM posts WHERE is_reel = TRUE) AS reels,
      (SELECT count(*)::int FROM posts) AS posts,
      (SELECT count(*)::int FROM likes) AS likes,
      (SELECT count(*)::int FROM comments) AS comments
  `
  console.log("[v0] Seed complete:", JSON.stringify(summary[0]))
}

main().catch((err) => {
  console.error("[v0] Reels seed failed:", err)
  process.exit(1)
})
