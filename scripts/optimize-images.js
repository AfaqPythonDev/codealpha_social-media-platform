// One-time script: converts the huge seed PNGs into small WebP files.
// Avatars are resized to 320px, posts/stories to 1080px max width.
// Run with: node scripts/optimize-images.js
import fs from "node:fs"
import path from "node:path"
import sharp from "sharp"

const seedDir = path.resolve("public/images/seed")
const files = fs.readdirSync(seedDir).filter((f) => f.endsWith(".png"))

for (const file of files) {
  const src = path.join(seedDir, file)
  const dest = path.join(seedDir, file.replace(/\.png$/, ".webp"))
  const isAvatar = file.startsWith("avatar-")
  const width = isAvatar ? 320 : 1080

  const before = fs.statSync(src).size
  await sharp(src)
    .resize({ width, withoutEnlargement: true })
    .webp({ quality: isAvatar ? 78 : 80 })
    .toFile(dest)
  const after = fs.statSync(dest).size

  console.log(
    `${file} -> ${path.basename(dest)}  ${(before / 1024 / 1024).toFixed(2)}MB -> ${(after / 1024).toFixed(0)}KB`,
  )
}

console.log("\nDone. Old .png files can now be deleted.")
