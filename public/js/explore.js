/* ============ Explore page ============ */

async function loadExplore() {
  const grid = document.getElementById("explore-grid")
  try {
    const { posts } = await api("/api/posts/explore")
    if (posts.length === 0) {
      grid.innerHTML = '<div class="card empty-state"><h3>Nothing to explore yet</h3><p>Check back when more people share posts.</p></div>'
      return
    }
    grid.innerHTML = posts
      .map(
        (p, i) => `
      <button class="explore-tile anim-fade-up" style="animation-delay:${Math.min(i * 0.04, 0.5)}s" data-idx="${i}" aria-label="Post by ${escapeHtml(p.username)}">
        ${
          p.image_url
            ? `<img src="${escapeHtml(p.image_url)}" alt="Post by ${escapeHtml(p.username)}" loading="lazy" onerror="this.closest('.explore-tile').classList.add('text-tile');this.remove()" />`
            : ""
        }
        <span class="tile-caption">${escapeHtml((p.caption || "").slice(0, 80))}</span>
        <span class="tile-overlay">
          <span>&hearts; ${p.like_count}</span>
          <span>&#128172; ${p.comment_count}</span>
        </span>
      </button>`
      )
      .join("")
    // Tiles without an image get the text-tile style
    grid.querySelectorAll(".explore-tile").forEach((tile) => {
      if (!tile.querySelector("img")) tile.classList.add("text-tile")
      tile.addEventListener("click", () => openPostDetail(posts[Number(tile.dataset.idx)]))
    })
  } catch (err) {
    grid.innerHTML = `<div class="card empty-state"><h3>Could not load explore</h3><p>${escapeHtml(err.message)}</p></div>`
  }
}

/* Open a single post as a full card in a lightbox */
function openPostDetail(post) {
  const backdrop = document.createElement("div")
  backdrop.className = "modal-backdrop"
  backdrop.id = "modal-backdrop"
  backdrop.innerHTML = `<div class="post-detail-wrap">${postCardHtml(post)}</div>`
  document.body.appendChild(backdrop)
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) closeModal()
  })
  const card = backdrop.querySelector(".post-card")
  card.style.animationDelay = "0s"
  wirePostCard(card, { onRemoved: () => closeModal() })
}

;(async () => {
  const user = await requireSession()
  if (!user) return
  renderNavbar(user)
  loadExplore()
})()
