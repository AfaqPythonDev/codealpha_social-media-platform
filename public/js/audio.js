/* ============ Audio page: all Reels using this sound ============ */

const AUDIO_NOTE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>'
const AUDIO_PLAY_ICON = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>'

;(async () => {
  const user = await requireSession()
  if (!user) return
  renderNavbar(user)

  const main = document.getElementById("audio-page")
  const match = window.location.pathname.match(/^\/audio\/(\d+)/)
  const audioId = match ? Number(match[1]) : 0

  if (!audioId) {
    main.innerHTML = '<div class="empty-state"><h3>Audio not found</h3><p>This audio page does not exist.</p></div>'
    return
  }

  try {
    const { audio, reels } = await api(`/api/audio/${audioId}/reels`)
    document.title = `${audio.title} \u2022 VibeGram`
    main.innerHTML = `
      <div class="audio-head">
        <div class="audio-cover" ${audio.cover_url ? `style="background-image:url('${escapeHtml(audio.cover_url)}')"` : ""}>${audio.cover_url ? "" : AUDIO_NOTE_ICON}</div>
        <div class="audio-head-info">
          <h1>${escapeHtml(audio.title)}</h1>
          <div class="sub">${escapeHtml(audio.artist_name || audio.owner_username || "")} &middot; ${reels.length} ${reels.length === 1 ? "reel" : "reels"}</div>
          <button class="btn btn-primary btn-sm" id="use-audio-btn">Use this audio</button>
        </div>
      </div>
      ${
        reels.length === 0
          ? '<div class="empty-state"><h3>No Reels yet</h3><p>Be the first to use this audio.</p></div>'
          : `<div class="audio-reel-grid">${reels
              .map(
                (r) => `
        <a class="audio-reel-tile" href="/reels/${r.id}" aria-label="Reel by ${escapeHtml(r.username)}">
          ${
            r.cover_url
              ? `<img src="${escapeHtml(r.cover_url)}" alt="Reel by ${escapeHtml(r.username)}" loading="lazy" />`
              : `<video src="${escapeHtml(r.image_url)}" muted playsinline preload="metadata"></video>`
          }
          <span class="tile-meta">${AUDIO_PLAY_ICON}${formatPostCount(r.view_count || 0)}</span>
        </a>`,
              )
              .join("")}</div>`
      }`

    document.getElementById("use-audio-btn").addEventListener("click", () => {
      openReelCreator({ trackId: audio.id, title: audio.title, artist: audio.artist_name || audio.owner_username || "" })
    })
  } catch (err) {
    main.innerHTML = `<div class="empty-state"><h3>Audio not found</h3><p>${escapeHtml(err.message)}</p></div>`
  }
})()
