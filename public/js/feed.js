/* ============ Home feed page (uses shared post-card.js) ============ */

async function loadFeed() {
  const feedEl = document.getElementById("feed")
  try {
    const { posts } = await api("/api/posts")
    if (posts.length === 0) {
      feedEl.innerHTML = `
        <div class="card empty-state anim-fade-up">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>
          <h3>No posts yet</h3>
          <p>Be the first to share a moment! Click the + button above.</p>
        </div>`
      return
    }
    feedEl.innerHTML = posts.map((p) => postCardHtml(p)).join("")
    feedEl.querySelectorAll(".post-card").forEach((el, i) => {
      el.style.animationDelay = Math.min(i * 0.08, 0.5) + "s"
      wirePostCard(el)
    })
  } catch (err) {
    feedEl.innerHTML = `<div class="card empty-state"><h3>Could not load feed</h3><p>${escapeHtml(err.message)}</p></div>`
  }
}

/* Right column: suggestions panel */
async function loadSidebar() {
  const sidebar = document.getElementById("sidebar")
  if (!sidebar) return
  sidebar.innerHTML = `
    <div class="rs-self">
      <a href="/profile/${escapeHtml(currentUser.username)}">${avatarHtml(currentUser, "md")}</a>
      <div class="info">
        <a href="/profile/${escapeHtml(currentUser.username)}" class="username truncate">${escapeHtml(currentUser.username)}</a>
        <div class="name truncate">${escapeHtml(currentUser.full_name || "")}</div>
      </div>
      <button class="rs-switch" id="rs-switch">Switch</button>
    </div>
    <div class="rs-header">
      <span class="title">Suggested for you</span>
      <a href="/explore" class="see-all">See All</a>
    </div>
    <div id="suggestions"><div class="spinner" style="margin:20px auto"></div></div>
    <div class="rs-footer">
      <div class="links">
        <a href="/explore">About</a> &middot; <a href="/explore">Help</a> &middot; <a href="/explore">Press</a> &middot; <a href="/explore">API</a> &middot; <a href="/explore">Jobs</a> &middot; <a href="/settings#privacy">Privacy</a> &middot; <a href="/explore">Terms</a> &middot; <a href="/explore">Locations</a> &middot; <a href="/explore">Language</a>
      </div>
      <div class="copyright">&copy; 2026 VibeGram</div>
    </div>`

  document.getElementById("rs-switch").addEventListener("click", logout)

  try {
    const { users } = await api("/api/users/suggestions")
    const el = document.getElementById("suggestions")
    if (users.length === 0) {
      el.innerHTML = '<p style="font-size:13px;color:var(--muted)">No suggestions right now.</p>'
      return
    }
    el.innerHTML = users
      .map(
        (u) => `
      <div class="suggestion-row" data-username="${escapeHtml(u.username)}">
        <a href="/profile/${escapeHtml(u.username)}">${avatarHtml(u, "sm")}</a>
        <div class="info">
          <a class="username truncate" href="/profile/${escapeHtml(u.username)}">${escapeHtml(u.username)}</a>
          <span class="meta">${u.follower_count > 0 ? `${u.follower_count} ${u.follower_count === 1 ? "follower" : "followers"}` : "New to VibeGram"}</span>
        </div>
        <button class="follow-link">Follow</button>
      </div>`
      )
      .join("")
    el.querySelectorAll(".suggestion-row").forEach((row) => {
      const btn = row.querySelector(".follow-link")
      btn.addEventListener("click", async () => {
        try {
          const data = await api(`/api/users/${row.dataset.username}/follow`, { method: "POST" })
          if (data.requested) {
            btn.textContent = "Requested"
          } else {
            btn.textContent = data.following ? "Following" : "Follow"
            btn.classList.toggle("following", data.following)
          }
        } catch (err) {
          toast(err.message, true)
        }
      })
    })
  } catch {}
}

/* Init */
;(async () => {
  const user = await requireSession()
  if (!user) return
  renderNavbar(user)
  const storiesEl = document.getElementById("stories")
  if (storiesEl) renderStoriesBar(storiesEl)
  loadFeed()
  loadSidebar()
})()
