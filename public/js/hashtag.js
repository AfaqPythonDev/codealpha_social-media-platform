/* ============ Hashtag feed page ============ */

;(async () => {
  const user = await requireSession()
  if (!user) return
  renderNavbar(user)

  const tag = decodeURIComponent(window.location.pathname.split("/").pop() || "")
  document.getElementById("hashtag-title").textContent = "#" + tag
  document.title = `#${tag} \u00b7 VibeGram`

  const feedEl = document.getElementById("hashtag-feed")
  try {
    const { posts } = await api(`/api/posts/hashtag/${encodeURIComponent(tag)}`)
    if (posts.length === 0) {
      feedEl.innerHTML = `<div class="card empty-state"><h3>No posts with #${escapeHtml(tag)}</h3><p>Be the first to use this hashtag.</p></div>`
      return
    }
    feedEl.innerHTML = posts.map((p) => postCardHtml(p)).join("")
    feedEl.querySelectorAll(".post-card").forEach((el, i) => {
      el.style.animationDelay = Math.min(i * 0.08, 0.5) + "s"
      wirePostCard(el)
    })
  } catch (err) {
    feedEl.innerHTML = `<div class="card empty-state"><h3>Could not load posts</h3><p>${escapeHtml(err.message)}</p></div>`
  }
})()
