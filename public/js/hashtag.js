/* ============ Hashtag results page ============ */

;(async () => {
  const user = await requireSession()
  if (!user) return
  renderNavbar(user)

  const tag = decodeURIComponent(window.location.pathname.split("/").pop() || "").replace(/^#/, "")
  document.getElementById("hashtag-title").textContent = "#" + tag
  document.title = `#${tag} \u00b7 VibeGram`

  const grid = document.getElementById("hashtag-grid")
  const countEl = document.getElementById("hashtag-count")
  let sort = "top"

  async function load() {
    grid.innerHTML = '<div class="spinner"></div>'
    try {
      const { posts, postCount } = await api(`/api/posts/hashtag/${encodeURIComponent(tag)}?sort=${sort}`)
      countEl.textContent = formatPostCount(postCount) + (postCount === 1 ? " post" : " posts")
      renderPostGrid(
        grid,
        posts,
        `<div class="card empty-state" style="grid-column:1/-1"><h3>No posts with #${escapeHtml(tag)}</h3><p>Be the first to use this hashtag.</p></div>`,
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
