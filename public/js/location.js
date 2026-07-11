/* ============ Location results page ============ */

;(async () => {
  const user = await requireSession()
  if (!user) return
  renderNavbar(user)

  const name = decodeURIComponent(window.location.pathname.split("/").pop() || "")
  document.getElementById("location-title").textContent = name
  document.title = `${name} \u00b7 VibeGram`

  const grid = document.getElementById("location-grid")
  const countEl = document.getElementById("location-count")
  let sort = "top"

  async function load() {
    grid.innerHTML = '<div class="spinner"></div>'
    try {
      const { posts, location, postCount } = await api(`/api/posts/location/${encodeURIComponent(name)}?sort=${sort}`)
      document.getElementById("location-title").textContent = location
      countEl.textContent = formatPostCount(postCount) + (postCount === 1 ? " post" : " posts")
      renderPostGrid(
        grid,
        posts,
        `<div class="card empty-state" style="grid-column:1/-1"><h3>No posts from ${escapeHtml(name)}</h3><p>Be the first to share a post from this place.</p></div>`,
      )
    } catch (err) {
      grid.innerHTML = `<div class="card empty-state" style="grid-column:1/-1"><h3>Could not load posts</h3><p>${escapeHtml(err.message)}</p></div>`
    }
  }

  document.querySelectorAll(".result-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      if (tab.dataset.sort === sort) return
      sort = tab.dataset.sort
      document.querySelectorAll(".result-tab").forEach((t) => {
        t.classList.toggle("active", t === tab)
        t.setAttribute("aria-selected", String(t === tab))
      })
      load()
    })
  })

  load()
})()
