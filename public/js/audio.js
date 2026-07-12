/* ============ Audio Page: all Reels using one sound ============ */

const AUDIO_ICONS = {
  note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><polygon points="6 3 20 12 6 21 6 3"/></svg>',
}

;(async () => {
  const user = await requireSession()
  if (!user) return
  renderNavbar(user)

  const main = document.getElementById("audio-page")
  const match = window.location.pathname.match(/^\/audio\/(\d+)/)
  const audioId = match ? Number(match[1]) : 0

  if (!audioId) {
    main.innerHTML = '<div class="reel-unavailable" style="margin:80px auto;max-width:360px;text-align:center"><h3>Audio not found</h3><p>This sound may have been removed.</p></div>'
    return
  }

  let data
  try {
    data = await api(`/api/audio/${audioId}/reels`)
  } catch (err) {
    main.innerHTML = `<div class="reel-unavailable" style="margin:80px auto;max-width:360px;text-align:center"><h3>${err.status === 404 ? "Audio not found" : "Something went wrong"}</h3><p>${escapeHtml(err.message)}</p></div>`
    return
  }

  const { audio, reels } = data
  document.title = `${audio.title} \u2022 VibeGram`

  main.innerHTML = `
    <div class="audio-head">
      <div class="audio-cover" ${audio.cover_url ? `style="background-image:url('${escapeHtml(audio.cover_url)}');background-size:cover"` : ""}>${audio.cover_url ? "" : AUDIO_ICONS.note}</div>
      <div class="audio-head-info">
        <h1>${escapeHtml(audio.title)}</h1>
        <div class="sub">
          ${audio.owner_username ? `<a class="username" href="/profile/${escapeHtml(audio.owner_username)}">${escapeHtml(audio.artist_name || audio.owner_username)}</a>` : escapeHtml(audio.artist_name || "Unknown artist")}
          &middot; ${reels.length} ${reels.length === 1 ? "reel" : "reels"}
        </div>
        <button class="btn btn-primary btn-sm" id="use-audio-btn">Use this audio</button>
      </div>
    </div>
    ${reels.length === 0
      ? '<p style="color:var(--muted);text-align:center;margin-top:32px">No Reels use this audio yet. Be the first!</p>'
      : `<div class="audio-reel-grid">
        ${reels.map((r) => `
          <a class="audio-reel-tile" href="/reels/${r.id}" aria-label="Reel by ${escapeHtml(r.username)}">
            ${r.cover_url
              ? `<img src="${escapeHtml(r.cover_url)}" alt="Reel by ${escapeHtml(r.username)}" loading="lazy" />`
              : `<video src="${escapeHtml(r.image_url)}" muted playsinline preload="metadata"></video>`}
            <span class="tile-meta">${AUDIO_ICONS.play}${formatPostCount(r.view_count)}</span>
          </a>`).join("")}
      </div>`}
  `

  // "Use this audio" -> open the Reel creator with this track pre-attached
  document.getElementById("use-audio-btn").addEventListener("click", () => {
    const params = new URLSearchParams({
      create: "1",
      audio: String(audio.id),
      audioTitle: audio.title,
      audioArtist: audio.artist_name || "",
    })
    window.location.href = `/reels?${params}`
  })
})()
