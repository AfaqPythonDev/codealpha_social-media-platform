/* ============ Shared post grid (hashtag + location result pages) ============ */

function renderPostGrid(grid, posts, emptyHtml) {
  if (posts.length === 0) {
    grid.innerHTML = emptyHtml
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
  grid.querySelectorAll(".explore-tile").forEach((tile) => {
    if (!tile.querySelector("img")) tile.classList.add("text-tile")
    tile.addEventListener("click", () => openGridPostDetail(posts[Number(tile.dataset.idx)]))
  })
}

/* Open a single post in the two-column detail modal (media + comments) */
function openGridPostDetail(post) {
  openPostDetailModal(post.id)
}
