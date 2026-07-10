/* ============ Stories bar + fullscreen viewer ============ */

async function renderStoriesBar(container) {
  try {
    const { tray } = await api("/api/stories")
    const mine = (tray || []).find((t) => t.user_id === currentUser.id)
    const others = (tray || []).filter((t) => t.user_id !== currentUser.id)
    const items = []

    items.push(`
      <button class="story-bubble" data-story-user="me" aria-label="Your story">
        <span class="story-ring ${mine ? "story-ring-active" : "story-ring-empty"}">
          ${avatarHtml(currentUser, "story")}
          <span class="story-add">+</span>
        </span>
        <span class="story-name">Your story</span>
      </button>
    `)

    for (const t of others) {
      items.push(`
        <button class="story-bubble" data-story-user="${escapeHtml(t.username)}" aria-label="${escapeHtml(t.username)}'s story">
          <span class="story-ring ${t.all_seen ? "story-ring-seen" : "story-ring-active"}">
            ${avatarHtml(t, "story")}
          </span>
          <span class="story-name">${escapeHtml(t.username)}</span>
        </button>
      `)
    }

    container.innerHTML = `
      <div class="stories-tray card anim-fade-up">
        <div class="stories-bar">${items.join("")}</div>
        <button class="story-arrow prev hidden" aria-label="Scroll stories left">&#8249;</button>
        <button class="story-arrow next hidden" aria-label="Scroll stories right">&#8250;</button>
      </div>`

    /* hover scroll arrows (desktop) */
    const bar = container.querySelector(".stories-bar")
    const prevArrow = container.querySelector(".story-arrow.prev")
    const nextArrow = container.querySelector(".story-arrow.next")
    const updateArrows = () => {
      prevArrow.classList.toggle("hidden", bar.scrollLeft <= 4)
      nextArrow.classList.toggle("hidden", bar.scrollLeft + bar.clientWidth >= bar.scrollWidth - 4)
    }
    prevArrow.addEventListener("click", () => bar.scrollBy({ left: -240, behavior: "smooth" }))
    nextArrow.addEventListener("click", () => bar.scrollBy({ left: 240, behavior: "smooth" }))
    bar.addEventListener("scroll", updateArrows, { passive: true })
    updateArrows()

    container.querySelectorAll("[data-story-user]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const u = btn.dataset.storyUser
        if (u === "me") {
          if (mine) openStoryViewer(currentUser.username)
          else openCreateStoryModal(container)
        } else {
          openStoryViewer(u)
        }
      })
    })

    // Long-press or right side: allow adding a new story even if you have one
    const myBubble = container.querySelector('[data-story-user="me"]')
    if (mine && myBubble) {
      myBubble.addEventListener("contextmenu", (e) => {
        e.preventDefault()
        openCreateStoryModal(container)
      })
    }
  } catch {
    container.innerHTML = ""
  }
}

function openCreateStoryModal(barContainer) {
  const modal = openModal(
    "New story",
    `
    <div class="field">
      <label for="st-image">Image URL (optional)</label>
      <input type="url" class="input" id="st-image" placeholder="https://example.com/photo.jpg" />
    </div>
    <div class="field">
      <label for="st-text">Text (optional)</label>
      <textarea class="input" id="st-text" maxlength="500" placeholder="Say something..."></textarea>
    </div>
    <div class="field">
      <label for="st-bg">Background</label>
      <select class="input" id="st-bg">
        <option value="#16213e">Midnight</option>
        <option value="#e11d48">Rose</option>
        <option value="#0f766e">Teal</option>
        <option value="#7c2d12">Ember</option>
        <option value="#111827">Charcoal</option>
      </select>
    </div>
    <label class="check-row"><input type="checkbox" id="st-cf" /> Share to Close Friends only</label>
    <button class="btn btn-primary btn-full" id="st-submit">Share story</button>`
  )
  modal.querySelector("#st-submit").addEventListener("click", async () => {
    const imageUrl = modal.querySelector("#st-image").value.trim()
    const textContent = modal.querySelector("#st-text").value.trim()
    if (!imageUrl && !textContent) return toast("Add an image or some text", true)
    try {
      await api("/api/stories", {
        method: "POST",
        body: JSON.stringify({
          imageUrl: imageUrl || null,
          textOverlay: textContent || null,
          bgColor: modal.querySelector("#st-bg").value,
          closeFriendsOnly: modal.querySelector("#st-cf").checked,
        }),
      })
      closeModal()
      toast("Story shared!")
      if (barContainer) renderStoriesBar(barContainer)
    } catch (err) {
      toast(err.message, true)
    }
  })
}

async function openStoryViewer(username) {
  let stories
  try {
    const res = await api(`/api/stories/user/${encodeURIComponent(username)}`)
    stories = res.stories
  } catch (err) {
    return toast(err.message, true)
  }
  if (!stories || !stories.length) return toast("No active stories", true)

  let idx = 0
  let timer = null

  const overlay = document.createElement("div")
  overlay.className = "story-viewer"
  overlay.setAttribute("role", "dialog")
  overlay.setAttribute("aria-modal", "true")
  overlay.setAttribute("aria-label", `${username}'s story`)
  document.body.appendChild(overlay)

  function destroy() {
    clearTimeout(timer)
    overlay.remove()
    document.removeEventListener("keydown", onKey)
  }
  function onKey(e) {
    if (e.key === "Escape") destroy()
    if (e.key === "ArrowRight") next()
    if (e.key === "ArrowLeft") prev()
  }
  document.addEventListener("keydown", onKey)

  function next() {
    if (idx < stories.length - 1) {
      idx++
      render()
    } else destroy()
  }
  function prev() {
    if (idx > 0) {
      idx--
      render()
    }
  }

  function render() {
    clearTimeout(timer)
    const s = stories[idx]
    api(`/api/stories/${s.id}/view`, { method: "POST" }).catch(() => {})

    const isMine = s.user_id === currentUser.id
    overlay.innerHTML = `
      <div class="story-frame" style="background:${escapeHtml(s.bg_color || "#16213e")}">
        <div class="story-progress">${stories.map((_, i) => `<span class="${i < idx ? "done" : i === idx ? "active" : ""}"></span>`).join("")}</div>
        <div class="story-top">
          ${avatarHtml(s, "sm")}
          <span class="story-top-name">${escapeHtml(s.username)}</span>
          <span class="story-top-time">${timeAgo(s.created_at)}</span>
          ${s.close_friends_only ? '<span class="cf-badge">Close friends</span>' : ""}
          <button class="story-close" aria-label="Close">&times;</button>
        </div>
        ${s.image_url ? `<img class="story-img" src="${escapeHtml(s.image_url)}" alt="Story by ${escapeHtml(s.username)}" />` : ""}
        ${s.text_overlay ? `<p class="story-text">${escapeHtml(s.text_overlay)}</p>` : ""}
        <button class="story-nav story-nav-left" aria-label="Previous story"></button>
        <button class="story-nav story-nav-right" aria-label="Next story"></button>
        <div class="story-bottom">
          ${
            isMine
              ? `<span class="story-views">${s.view_count || 0} ${Number(s.view_count) === 1 ? "view" : "views"}</span>
                 <button class="btn btn-ghost btn-sm story-delete">Delete</button>`
              : `<form class="story-reply-form"><input type="text" class="comment-input" placeholder="Reply to ${escapeHtml(s.username)}..." maxlength="500" /><button type="submit" class="comment-post-btn active">Send</button></form>`
          }
        </div>
      </div>
    `
    overlay.querySelector(".story-close").addEventListener("click", destroy)
    overlay.querySelector(".story-nav-left").addEventListener("click", prev)
    overlay.querySelector(".story-nav-right").addEventListener("click", next)

    const delBtn = overlay.querySelector(".story-delete")
    if (delBtn)
      delBtn.addEventListener("click", async () => {
        if (!confirm("Delete this story?")) return
        try {
          await api(`/api/stories/${s.id}`, { method: "DELETE" })
          toast("Story deleted")
          destroy()
        } catch (err) {
          toast(err.message, true)
        }
      })

    const replyForm = overlay.querySelector(".story-reply-form")
    if (replyForm)
      replyForm.addEventListener("submit", async (e) => {
        e.preventDefault()
        const input = replyForm.querySelector("input")
        const text = input.value.trim()
        if (!text) return
        try {
          await api(`/api/stories/${s.id}/reply`, { method: "POST", body: JSON.stringify({ text }) })
          input.value = ""
          toast("Reply sent")
        } catch (err) {
          toast(err.message, true)
        }
      })

    timer = setTimeout(next, 6000)
  }

  render()
}
