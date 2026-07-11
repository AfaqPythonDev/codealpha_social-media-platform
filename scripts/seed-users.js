/* Seed script: Pakistani users with avatars, posts (pictures + videos), stories, follows, likes, comments.
   Also removes any posts made by the admin account. */
import { neon } from "@neondatabase/serverless"
import bcrypt from "bcryptjs"

const sql = neon(process.env.DATABASE_URL)

const PASSWORD = "Vibe@1234"

const USERS = [
  {
    username: "ahmed_raza",
    email: "ahmed.raza@vibegram.app",
    full_name: "Ahmed Raza",
    bio: "Lahore | Foodie & street photographer. Chai > everything.",
    avatar_url: "/images/seed/avatar-ahmed.png",
  },
  {
    username: "fatima_noor",
    email: "fatima.noor@vibegram.app",
    full_name: "Fatima Noor",
    bio: "Karachi girl. Art, faith & sunsets by the sea.",
    avatar_url: "/images/seed/avatar-fatima.png",
  },
  {
    username: "ali_hassan",
    email: "ali.hassan@vibegram.app",
    full_name: "Ali Hassan",
    bio: "Software engineer in Islamabad. Weekend hiker, full-time dreamer.",
    avatar_url: "/images/seed/avatar-ali.png",
  },
  {
    username: "ayesha_khan",
    email: "ayesha.khan@vibegram.app",
    full_name: "Ayesha Khan",
    bio: "Fashion & culture. Multan born, Lahore based.",
    avatar_url: "/images/seed/avatar-ayesha.png",
  },
  {
    username: "usman_tariq",
    email: "usman.tariq@vibegram.app",
    full_name: "Usman Tariq",
    bio: "Cricket is life. Tape ball legend of my mohallah.",
    avatar_url: "/images/seed/avatar-usman.png",
  },
  {
    username: "zainab_iqbal",
    email: "zainab.iqbal@vibegram.app",
    full_name: "Zainab Iqbal",
    bio: "Home chef sharing desi recipes from my kitchen in Rawalpindi.",
    avatar_url: "/images/seed/avatar-zainab.png",
  },
  {
    username: "bilal_ahmed",
    email: "bilal.ahmed@vibegram.app",
    full_name: "Bilal Ahmed",
    bio: "Mountains are calling. Gilgit-Baltistan explorer.",
    avatar_url: "/images/seed/avatar-bilal.png",
  },
  {
    username: "mahnoor_shaikh",
    email: "mahnoor.shaikh@vibegram.app",
    full_name: "Mahnoor Shaikh",
    bio: "Capturing Pakistan one frame at a time. DM for collabs.",
    avatar_url: "/images/seed/avatar-mahnoor.png",
  },
]

/* Posts: mostly pictures, a couple of videos (public sample MP4s) */
const POSTS = [
  {
    username: "bilal_ahmed",
    image_url: "/images/seed/post-hunza.png",
    caption: "Hunza in autumn is pure magic. The Karakoram never disappoints. #Hunza #Pakistan #MountainsAreCalling",
    location: "Hunza Valley, Gilgit-Baltistan",
    daysAgo: 6,
  },
  {
    username: "ahmed_raza",
    image_url: "/images/seed/post-badshahi.png",
    caption: "Golden hour at Badshahi Masjid. 350 years of history glowing in the sunset. #Lahore #BadshahiMosque",
    location: "Badshahi Mosque, Lahore",
    daysAgo: 5,
  },
  {
    username: "zainab_iqbal",
    image_url: "/images/seed/post-biryani.png",
    caption: "Sunday special: my nani's Karachi-style biryani recipe. Full recipe in comments! #Biryani #DesiFood #PakistaniFood",
    location: "Rawalpindi",
    daysAgo: 5,
  },
  {
    username: "mahnoor_shaikh",
    image_url: "/images/seed/post-truckart.png",
    caption: "Truck art is Pakistan's moving museum. Every truck tells a story. #TruckArt #PakistaniCulture",
    location: "Karakoram Highway",
    daysAgo: 4,
  },
  {
    username: "ali_hassan",
    image_url: "/images/seed/post-faisal.png",
    caption: "Evening walk ended at Faisal Masjid. This view never gets old. #Islamabad #FaisalMosque",
    location: "Faisal Mosque, Islamabad",
    daysAgo: 4,
  },
  {
    username: "ahmed_raza",
    image_url: "/images/seed/post-chai.png",
    caption: "Doodh patti at the dhaba with old friends. Some things money can't buy. #Chai #DhabaLife",
    location: "Lahore",
    daysAgo: 3,
  },
  {
    username: "fatima_noor",
    image_url: "/images/seed/post-clifton.png",
    caption: "Karachi sunsets hit different. Alhamdulillah for moments like these. #Karachi #CliftonBeach #SeaView",
    location: "Clifton Beach, Karachi",
    daysAgo: 3,
  },
  {
    username: "bilal_ahmed",
    image_url: "/images/seed/post-k2.png",
    caption: "K2 at sunrise. The Savage Mountain, 8611m of pure awe. Bucket list moment. #K2 #Karakoram #Baltoro",
    location: "Concordia, Gilgit-Baltistan",
    daysAgo: 2,
  },
  {
    username: "ayesha_khan",
    image_url: "/images/seed/post-bazaar.png",
    caption: "Bangle hunting in Anarkali. The colors, the chaos, the charm. #Lahore #AnarkaliBazaar #Desi",
    location: "Anarkali Bazaar, Lahore",
    daysAgo: 2,
  },
  {
    username: "usman_tariq",
    image_url: "/images/seed/post-cricket.png",
    caption: "Gali cricket at golden hour. This is where legends are made. #StreetCricket #TapeBall #Cricket",
    location: "Model Town, Lahore",
    daysAgo: 1,
  },
  {
    username: "mahnoor_shaikh",
    image_url: "https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4",
    caption: "A little cinematic cut from my latest travel shoot. Sound on! #TravelFilm #Cinematography",
    location: "Northern Pakistan",
    daysAgo: 1,
  },
  {
    username: "usman_tariq",
    image_url: "https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyrides.mp4",
    caption: "Weekend highlights reel. What a match it was! #Cricket #Highlights",
    location: "Lahore",
    daysAgo: 0,
  },
]

const STORIES = [
  { username: "ayesha_khan", image_url: "/images/seed/story-mehndi.png", text_overlay: "Shadi season is here!" },
  { username: "bilal_ahmed", image_url: "/images/seed/story-naran.png", text_overlay: "Saif ul Malook" },
  { username: "zainab_iqbal", image_url: "/images/seed/story-food.png", text_overlay: "Peshawar street food tour" },
  { username: "fatima_noor", image_url: "", text_overlay: "JummahMubarak everyone!", bg_color: "#1a5c4a" },
  { username: "ahmed_raza", image_url: "", text_overlay: "Chai break. Who's joining?", bg_color: "#7c4a1e" },
]

const COMMENTS = [
  { post: 0, username: "mahnoor_shaikh", content: "This is stunning! Adding Hunza to my list right now." },
  { post: 0, username: "ali_hassan", content: "MashaAllah what a view! Which month is this?" },
  { post: 1, username: "fatima_noor", content: "SubhanAllah, the architecture is breathtaking." },
  { post: 2, username: "ahmed_raza", content: "Recipe please! This looks better than Student Biryani." },
  { post: 2, username: "ayesha_khan", content: "Inviting myself over next Sunday." },
  { post: 3, username: "bilal_ahmed", content: "Saw so many of these on the KKH. True art!" },
  { post: 4, username: "usman_tariq", content: "Best spot in Islamabad hands down." },
  { post: 6, username: "zainab_iqbal", content: "Karachi ka samundar, nothing like it." },
  { post: 7, username: "mahnoor_shaikh", content: "Goosebumps! K2 is on another level." },
  { post: 7, username: "ahmed_raza", content: "Legend! How was the trek to Concordia?" },
  { post: 8, username: "fatima_noor", content: "Those bangles are gorgeous, get the green ones!" },
  { post: 9, username: "ali_hassan", content: "Tape ball cricket supremacy!" },
  { post: 10, username: "usman_tariq", content: "Bro this edit is clean! Which camera?" },
  { post: 11, username: "mahnoor_shaikh", content: "What a match, that last over though!" },
]

async function main() {
  console.log("[v0] Seeding users...")
  const passwordHash = await bcrypt.hash(PASSWORD, 10)
  const idByUsername = {}

  for (const u of USERS) {
    const rows = await sql`
      INSERT INTO users (username, email, password_hash, full_name, bio, avatar_url)
      VALUES (${u.username}, ${u.email}, ${passwordHash}, ${u.full_name}, ${u.bio}, ${u.avatar_url})
      ON CONFLICT (username) DO UPDATE SET
        full_name = EXCLUDED.full_name,
        bio = EXCLUDED.bio,
        avatar_url = EXCLUDED.avatar_url
      RETURNING id
    `
    idByUsername[u.username] = rows[0].id
  }
  console.log("[v0] Seeded", USERS.length, "users")

  console.log("[v0] Removing admin posts...")
  const removed = await sql`
    DELETE FROM posts WHERE user_id IN (SELECT id FROM users WHERE is_admin = TRUE) RETURNING id
  `
  await sql`
    DELETE FROM stories WHERE user_id IN (SELECT id FROM users WHERE is_admin = TRUE)
  `
  console.log("[v0] Removed", removed.length, "admin posts")

  console.log("[v0] Creating follows (everyone follows each other)...")
  const ids = Object.values(idByUsername)
  for (const a of ids) {
    for (const b of ids) {
      if (a === b) continue
      await sql`
        INSERT INTO follows (follower_id, following_id)
        VALUES (${a}, ${b})
        ON CONFLICT (follower_id, following_id) DO NOTHING
      `
    }
  }

  console.log("[v0] Creating posts...")
  const postIds = []
  for (const p of POSTS) {
    const userId = idByUsername[p.username]
    const createdAt = new Date(Date.now() - p.daysAgo * 24 * 60 * 60 * 1000 - Math.floor(Math.random() * 6) * 60 * 60 * 1000)
    const existing = await sql`
      SELECT id FROM posts WHERE user_id = ${userId} AND image_url = ${p.image_url}
    `
    let postId
    if (existing.length > 0) {
      postId = existing[0].id
    } else {
      const rows = await sql`
        INSERT INTO posts (user_id, caption, image_url, location, created_at)
        VALUES (${userId}, ${p.caption}, ${p.image_url}, ${p.location}, ${createdAt.toISOString()})
        RETURNING id
      `
      postId = rows[0].id
      await sql`
        INSERT INTO post_images (post_id, image_url, position)
        VALUES (${postId}, ${p.image_url}, 0)
      `
      // Hashtags from caption
      const tags = [...p.caption.matchAll(/#([\p{L}\p{N}_]{1,79})/gu)].map((m) => m[1].toLowerCase())
      for (const tag of tags) {
        await sql`
          INSERT INTO post_hashtags (post_id, tag) VALUES (${postId}, ${tag})
          ON CONFLICT (post_id, tag) DO NOTHING
        `
      }
    }
    postIds.push(postId)
  }
  console.log("[v0] Created", postIds.length, "posts")

  console.log("[v0] Adding likes...")
  for (let i = 0; i < postIds.length; i++) {
    const authorId = idByUsername[POSTS[i].username]
    // 4-7 random likers per post (excluding author)
    const likers = ids.filter((id) => id !== authorId).sort(() => Math.random() - 0.5).slice(0, 4 + Math.floor(Math.random() * 4))
    for (const likerId of likers) {
      await sql`
        INSERT INTO likes (post_id, user_id) VALUES (${postIds[i]}, ${likerId})
        ON CONFLICT (post_id, user_id) DO NOTHING
      `
    }
  }

  console.log("[v0] Adding comments...")
  for (const c of COMMENTS) {
    const postId = postIds[c.post]
    const userId = idByUsername[c.username]
    const existing = await sql`
      SELECT id FROM comments WHERE post_id = ${postId} AND user_id = ${userId} AND content = ${c.content}
    `
    if (existing.length === 0) {
      await sql`
        INSERT INTO comments (post_id, user_id, content) VALUES (${postId}, ${userId}, ${c.content})
      `
    }
  }

  console.log("[v0] Creating stories...")
  for (const s of STORIES) {
    const userId = idByUsername[s.username]
    const existing = await sql`
      SELECT id FROM stories WHERE user_id = ${userId} AND text_overlay = ${s.text_overlay} AND expires_at > NOW()
    `
    if (existing.length === 0) {
      await sql`
        INSERT INTO stories (user_id, image_url, text_overlay, bg_color, created_at, expires_at)
        VALUES (${userId}, ${s.image_url}, ${s.text_overlay}, ${s.bg_color || ""}, NOW() - INTERVAL '2 hours', NOW() + INTERVAL '22 hours')
      `
    }
  }

  const summary = await sql`
    SELECT
      (SELECT count(*)::int FROM users WHERE is_admin = FALSE) AS users,
      (SELECT count(*)::int FROM posts) AS posts,
      (SELECT count(*)::int FROM follows) AS follows,
      (SELECT count(*)::int FROM likes) AS likes,
      (SELECT count(*)::int FROM comments) AS comments,
      (SELECT count(*)::int FROM stories) AS stories
  `
  console.log("[v0] Seed complete:", JSON.stringify(summary[0]))
  console.log("[v0] All seeded users can log in with password:", PASSWORD)
}

main().catch((err) => {
  console.error("[v0] Seed failed:", err)
  process.exit(1)
})
