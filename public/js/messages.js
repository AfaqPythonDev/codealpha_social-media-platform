/* ============ Direct messages page (Instagram-style layout, polling) ============ */

let activeConvoId = null
let activeConvo = null
let activeMessages = []
let lastMessageId = 0
let pollTimer = null
let peerReadAt = null
let peerTyping = false
let pendingImage = null // data URL of attachment waiting to be sent

/* ---------- helpers ---------- */

function convoTitle(c) {
  if (c.is_group) return c.name || "Group chat"
  const p = (c.participants || [])[0]
  return p ? p.username : "Conversation"
}

function convoAvatar(c, size = "md") {
  if (c.is_group) {
    const parts = (c.participants || []).slice(0, 2)
    if (parts.length >= 2) {
      return `<div class="avatar-stack">${avatarHtml(parts[0], "sm")}${avatarHtml(parts[1], "sm")}</div>`
    }
    return `<div class="avatar avatar-${size} group-avatar">G</div>`
  }
  const p = (c.participants || [])[0]
  return p ? avatarHtml(p, size) : `<div class="avatar avatar-${size}">?</div>`
}

function shortTime(dateStr) {
  const seconds = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000)
  if (seconds < 60) return "now"
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return minutes + "m"
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return hours + "h"
  const days = Math.floor(hours / 24)
  if (days < 7) return days + "d"
  return Math.floor(days / 7) + "w"
}

function threadTimestamp(dateStr) {
  const d = new Date(dateStr)
  const now = new Date()
  const time = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
  const sameDay = d.toDateString() === now.toDateString()
  if (sameDay) return "Today " + time
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday " + time
  return d.toLocaleDateString([], { month: "short", day: "numeric" }) + " " + time
}

/* ---------- inbox (left column) ---------- */

async function loadInbox() {
  const list = document.getElementById("inbox-list")
  try {
    const { conversations } = await api("/api/messages/conversations")
    if (conversations.length === 0) {
      list.innerHTML = '<p class="inbox-empty">No conversations yet.<br/>Tap the pencil to start a new chat!</p>'
      return
    }
    list.innerHTML = conversations
      .map((c) => {
        const unread = c.unread_count > 0
        const youSent = c.last_message_sender_id === currentUser.id
        const previewText = c.last_message || (c.last_message_has_image ? "Sent a photo" : "")
        const preview = previewText
          ? (youSent ? "You: " : "") + previewText
          : "Start the conversation"
        return `
      <button class="inbox-row ${c.id === activeConvoId ? "active" : ""}" data-id="${c.id}">
        ${convoAvatar(c, "md")}
        <div class="inbox-info">
          <span class="inbox-name ${unread ? "unread" : ""}">${escapeHtml(convoTitle(c))}</span>
          <span class="inbox-preview ${unread ? "unread" : ""}">${escapeHtml(preview.slice(0, 48))}</span>
        </div>
        <div class="inbox-meta">
          ${c.last_message_at ? `<span class="inbox-time">${shortTime(c.last_message_at)}</span>` : ""}
          ${unread ? '<span class="inbox-dot" aria-label="Unread messages"></span>' : ""}
        </div>
        <span class="inbox-more" data-id="${c.id}" data-group="${c.is_group ? 1 : 0}" role="button" tabindex="0" aria-label="Conversation options" title="Options">···</span>
      </button>`
      })
      .join("")
    list.querySelectorAll(".inbox-row").forEach((row) => {
      row.addEventListener("click", (e) => {
        if (e.target.closest(".inbox-more")) return
        openConversation(Number(row.dataset.id))
      })
    })
    list.querySelectorAll(".inbox-more").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation()
        const id = Number(btn.dataset.id)
        const isGroup = btn.dataset.group === "1"
        confirmDeleteConversation(id, isGroup)
      })
    })
  } catch (err) {
    list.innerHTML = `<p class="inbox-empty">${escapeHtml(err.message)}</p>`
  }
}

/* ---------- message thread (grouped bubbles + time dividers) ---------- */

const GROUP_GAP_MS = 5 * 60 * 1000 // messages within 5 min from same sender are grouped
const DIVIDER_GAP_MS = 30 * 60 * 1000 // time divider when gap exceeds 30 min

function renderThread() {
  const box = document.getElementById("chat-messages")
  let html = ""
  let prev = null
  for (const m of activeMessages) {
    const mine = m.sender_id === currentUser.id
    const ts = new Date(m.created_at).getTime()
    const prevTs = prev ? new Date(prev.created_at).getTime() : 0
    const needsDivider = !prev || ts - prevTs > DIVIDER_GAP_MS
    const sameGroup = prev && !needsDivider && prev.sender_id === m.sender_id && ts - prevTs < GROUP_GAP_MS

    if (needsDivider) {
      html += `<div class="chat-divider">${escapeHtml(threadTimestamp(m.created_at))}</div>`
    }

    let extra = ""
    if (m.shared_post_id && m.shared_post_image) {
      extra = `<a class="shared-post" href="/profile/${escapeHtml(m.shared_post_username || "")}">
        <img src="${escapeHtml(m.shared_post_image)}" alt="Shared post" loading="lazy" />
        <span>${escapeHtml((m.shared_post_caption || "View post").slice(0, 60))}</span>
      </a>`
    }
    if (m.image_url) {
      extra += `<img class="chat-img" src="${escapeHtml(m.image_url)}" alt="Photo attachment" loading="lazy" data-full="1" />`
    }

    html += `
    <div class="chat-msg ${mine ? "mine" : "theirs"} ${sameGroup ? "grouped" : "first-of-group"}">
      ${!mine ? `<div class="chat-msg-avatar">${sameGroup ? "" : avatarHtml({ username: m.sender_username, avatar_url: m.sender_avatar }, "sm")}</div>` : ""}
      <div class="chat-bubble ${m.image_url && !m.content ? "media-only" : ""}">
        ${!mine && !sameGroup && activeConvo?.is_group ? `<span class="chat-sender">${escapeHtml(m.sender_username)}</span>` : ""}
        ${m.content ? `<span>${escapeHtml(m.content)}</span>` : ""}
        ${extra}
      </div>
    </div>`
    prev = m
  }

  // "Seen" receipt under my last message (1-on-1 only)
  if (!activeConvo?.is_group && peerReadAt && activeMessages.length) {
    const lastMine = [...activeMessages].reverse().find((m) => m.sender_id === currentUser.id)
    if (lastMine && lastMine === activeMessages[activeMessages.length - 1] && new Date(peerReadAt) >= new Date(lastMine.created_at)) {
      html += `<span class="chat-seen">Seen</span>`
    }
  }

  // Typing indicator (animated three dots)
  if (peerTyping) {
    html += `
    <div class="chat-msg theirs typing-msg">
      <div class="chat-msg-avatar"></div>
      <div class="chat-bubble typing-bubble" aria-label="Typing...">
        <span class="typing-dot"></span><span class="typing-dot"></span><span class="typing-dot"></span>
      </div>
    </div>`
  }

  box.innerHTML = html
  box.querySelectorAll(".chat-img").forEach((img) =>
    img.addEventListener("click", () => {
      const overlay = document.createElement("div")
      overlay.className = "img-lightbox"
      overlay.innerHTML = `<img src="${img.src}" alt="Photo attachment full size" />`
      overlay.addEventListener("click", () => overlay.remove())
      document.body.appendChild(overlay)
    })
  )
  box.scrollTop = box.scrollHeight
}

/* ---------- open conversation ---------- */

async function openConversation(id) {
  activeConvoId = id
  lastMessageId = 0
  activeMessages = []
  peerReadAt = null
  peerTyping = false
  if (window.__clearChatAttachment) window.__clearChatAttachment()
  clearInterval(pollTimer)
  closeDrawer()

  document.querySelector(".messages-layout").classList.add("chat-open")
  document.getElementById("chat-empty").classList.add("hidden")
  document.getElementById("chat-active").classList.remove("hidden")
  document.getElementById("chat-messages").innerHTML = '<div class="spinner" style="margin:40px auto"></div>'
  document.querySelectorAll(".inbox-row").forEach((r) => r.classList.toggle("active", Number(r.dataset.id) === id))

  try {
    const { conversation, messages, peerReadAt: readAt, typing } = await api(`/api/messages/conversations/${id}`)
    activeConvo = conversation
    peerReadAt = readAt
    peerTyping = !!typing
    const peer = (conversation.participants || [])[0]
    const statusText = conversation.is_group
      ? `${(conversation.participants || []).length + 1} members`
      : "Active recently"
    document.getElementById("chat-header").innerHTML = `
      ${convoAvatar(conversation, "sm")}
      <div class="chat-peer-info">
        ${
          conversation.is_group || !peer
            ? `<span class="chat-title">${escapeHtml(convoTitle(conversation))}</span>`
            : `<a class="chat-title" href="/profile/${escapeHtml(peer.username)}">${escapeHtml(peer.username)}</a>`
        }
        <span class="chat-sub">${escapeHtml(statusText)}</span>
      </div>
    `
    activeMessages = messages
    renderThread()
    if (messages.length) lastMessageId = messages[messages.length - 1].id
    refreshMsgBadge()
    loadInbox()
    document.getElementById("chat-input").focus()

    pollTimer = setInterval(async () => {
      if (!activeConvoId) return
      try {
        const res = await api(`/api/messages/conversations/${activeConvoId}?after=${lastMessageId}`)
        const changed =
          res.messages.length > 0 ||
          res.peerReadAt !== peerReadAt ||
          !!res.typing !== peerTyping
        peerReadAt = res.peerReadAt
        peerTyping = !!res.typing
        if (res.messages.length) {
          activeMessages = activeMessages.concat(res.messages)
          lastMessageId = res.messages[res.messages.length - 1].id
          loadInbox()
        }
        if (changed) renderThread()
      } catch {}
    }, 3000)
  } catch (err) {
    toast(err.message, true)
  }
}

function backToInbox() {
  activeConvoId = null
  activeConvo = null
  clearInterval(pollTimer)
  closeDrawer()
  document.querySelector(".messages-layout").classList.remove("chat-open")
  document.getElementById("chat-active").classList.add("hidden")
  document.getElementById("chat-empty").classList.remove("hidden")
  document.querySelectorAll(".inbox-row").forEach((r) => r.classList.remove("active"))
}

/* ---------- delete / leave conversation ---------- */

function confirmDeleteConversation(id, isGroup) {
  const label = isGroup ? "Leave chat" : "Delete chat"
  const desc = isGroup
    ? "You will leave this group and no longer receive its messages."
    : "This permanently deletes the conversation for everyone."
  const modal = openModal(
    label,
    `
    <p style="color:var(--muted);font-size:14px;margin-bottom:16px">${desc}</p>
    <button class="btn btn-danger btn-full" id="confirm-del-btn">${label}</button>
    <button class="btn btn-ghost btn-full" id="cancel-del-btn" style="margin-top:8px">Cancel</button>`
  )
  modal.querySelector("#cancel-del-btn").addEventListener("click", closeModal)
  modal.querySelector("#confirm-del-btn").addEventListener("click", async () => {
    try {
      await api(`/api/messages/conversations/${id}`, { method: "DELETE" })
      closeModal()
      if (activeConvoId === id) backToInbox()
      loadInbox()
      toast(isGroup ? "You left the chat" : "Chat deleted")
    } catch (err) {
      toast(err.message, true)
    }
  })
}

/* ---------- details drawer ---------- */

function openDrawer() {
  if (!activeConvo) return
  const body = document.getElementById("chat-drawer-body")
  const peer = (activeConvo.participants || [])[0]
  const sharedMedia = activeMessages
    .filter((m) => (m.shared_post_id && m.shared_post_image) || m.image_url)
    .map((m) => ({
      src: m.image_url || m.shared_post_image,
      href: m.image_url ? null : `/profile/${m.shared_post_username || ""}`,
    }))

  let profileSection = ""
  if (!activeConvo.is_group && peer) {
    profileSection = `
      <div class="drawer-profile">
        ${avatarHtml(peer, "lg")}
        <span class="drawer-username">${escapeHtml(peer.username)}</span>
        <a class="btn btn-ghost btn-sm" href="/profile/${escapeHtml(peer.username)}">View Profile</a>
      </div>`
  } else {
    profileSection = `
      <div class="drawer-profile">
        ${convoAvatar(activeConvo, "lg")}
        <span class="drawer-username">${escapeHtml(convoTitle(activeConvo))}</span>
      </div>`
  }

  let membersSection = ""
  if (activeConvo.is_group) {
    membersSection = `
      <div class="drawer-section">
        <h4>Members</h4>
        ${(activeConvo.participants || [])
          .map(
            (p) => `
          <a class="drawer-member" href="/profile/${escapeHtml(p.username)}">
            ${avatarHtml(p, "sm")}
            <div class="drawer-member-info">
              <span class="drawer-member-name">${escapeHtml(p.username)}</span>
              <span class="drawer-member-sub">${escapeHtml(p.full_name || "")}</span>
            </div>
          </a>`
          )
          .join("")}
        <div class="drawer-member">
          ${avatarHtml(currentUser, "sm")}
          <div class="drawer-member-info">
            <span class="drawer-member-name">${escapeHtml(currentUser.username)} (you)</span>
          </div>
        </div>
      </div>`
  }

  const mediaSection = `
    <div class="drawer-section">
      <h4>Shared Media</h4>
      ${
        sharedMedia.length === 0
          ? '<p class="drawer-empty">No shared media yet.</p>'
          : `<div class="drawer-media-grid">${sharedMedia
              .map((m) =>
                m.href
                  ? `<a href="${escapeHtml(m.href)}"><img src="${escapeHtml(m.src)}" alt="Shared media" loading="lazy" /></a>`
                  : `<img src="${escapeHtml(m.src)}" alt="Shared media" loading="lazy" />`
              )
              .join("")}</div>`
      }
    </div>`

  const actionsSection = `
    <div class="drawer-section drawer-actions">
      <button class="drawer-action danger" id="drawer-delete-btn">${activeConvo.is_group ? "Leave Chat" : "Delete Chat"}</button>
      <button class="drawer-action danger" id="drawer-report-btn">Report</button>
    </div>`

  body.innerHTML = profileSection + membersSection + mediaSection + actionsSection
  body.querySelector("#drawer-delete-btn").addEventListener("click", () => {
    closeDrawer()
    confirmDeleteConversation(activeConvo.id, activeConvo.is_group)
  })
  body.querySelector("#drawer-report-btn").addEventListener("click", () => {
    toast("Report submitted. Our team will review this conversation.")
    closeDrawer()
  })
  document.getElementById("chat-drawer").classList.remove("hidden")
}

function closeDrawer() {
  document.getElementById("chat-drawer").classList.add("hidden")
}

/* ---------- new message overlay (chips + multi-select) ---------- */

function openNewMessageModal() {
  const modal = openModal(
    "New message",
    `
    <div class="nm-to-row">
      <span class="nm-to-label">To:</span>
      <div class="nm-chips" id="nm-chips"></div>
      <input type="text" class="nm-input" id="nm-input" placeholder="Search..." autocomplete="off" />
    </div>
    <div class="field hidden" id="nm-group-name-field">
      <label for="nm-group-name">Group name</label>
      <input type="text" class="input" id="nm-group-name" placeholder="Name your group" maxlength="80" />
    </div>
    <div class="nm-results" id="nm-results"><p class="drawer-empty">Search for people to message.</p></div>
    <button class="btn btn-primary btn-full" id="nm-chat-btn" disabled>Chat</button>`
  )

  const input = modal.querySelector("#nm-input")
  const chipsEl = modal.querySelector("#nm-chips")
  const resultsEl = modal.querySelector("#nm-results")
  const chatBtn = modal.querySelector("#nm-chat-btn")
  const groupField = modal.querySelector("#nm-group-name-field")
  const selected = [] // { username, full_name, avatar_url }

  function renderChips() {
    chipsEl.innerHTML = selected
      .map(
        (u, i) =>
          `<span class="nm-chip">${escapeHtml(u.username)}<button type="button" data-i="${i}" aria-label="Remove ${escapeHtml(u.username)}">&times;</button></span>`
      )
      .join("")
    chipsEl.querySelectorAll("button").forEach((b) =>
      b.addEventListener("click", () => {
        selected.splice(Number(b.dataset.i), 1)
        renderChips()
      })
    )
    chatBtn.disabled = selected.length === 0
    groupField.classList.toggle("hidden", selected.length < 2)
  }

  let timer
  input.addEventListener("input", () => {
    clearTimeout(timer)
    const q = input.value.trim()
    if (!q) {
      resultsEl.innerHTML = '<p class="drawer-empty">Search for people to message.</p>'
      return
    }
    timer = setTimeout(async () => {
      try {
        const { users } = await api("/api/users/search?q=" + encodeURIComponent(q))
        const filtered = users.filter(
          (u) => u.username !== currentUser.username && !selected.some((s) => s.username === u.username)
        )
        if (filtered.length === 0) {
          resultsEl.innerHTML = '<p class="drawer-empty">No users found.</p>'
          return
        }
        resultsEl.innerHTML = filtered
          .slice(0, 8)
          .map(
            (u, i) => `
          <button type="button" class="nm-result" data-i="${i}">
            ${avatarHtml(u, "sm")}
            <div class="drawer-member-info">
              <span class="drawer-member-name">${escapeHtml(u.username)}</span>
              <span class="drawer-member-sub">${escapeHtml(u.full_name || "")}</span>
            </div>
          </button>`
          )
          .join("")
        resultsEl.querySelectorAll(".nm-result").forEach((btn) =>
          btn.addEventListener("click", () => {
            selected.push(filtered[Number(btn.dataset.i)])
            input.value = ""
            resultsEl.innerHTML = '<p class="drawer-empty">Search for people to message.</p>'
            renderChips()
            input.focus()
          })
        )
      } catch {}
    }, 250)
  })

  chatBtn.addEventListener("click", async () => {
    if (selected.length === 0) return
    try {
      let conversationId
      if (selected.length === 1) {
        const res = await api("/api/messages/conversations", {
          method: "POST",
          body: JSON.stringify({ username: selected[0].username }),
        })
        conversationId = res.conversationId
      } else {
        const name =
          modal.querySelector("#nm-group-name").value.trim() ||
          selected.map((u) => u.username).slice(0, 3).join(", ")
        const res = await api("/api/messages/conversations/group", {
          method: "POST",
          body: JSON.stringify({ name, usernames: selected.map((u) => u.username) }),
        })
        conversationId = res.conversationId
      }
      closeModal()
      await loadInbox()
      openConversation(conversationId)
    } catch (err) {
      toast(err.message, true)
    }
  })

  setTimeout(() => input.focus(), 60)
}

/* ---------- input bar state + emoji picker ---------- */

const EMOJIS = ["😀", "😂", "😍", "🥰", "😎", "🤔", "😢", "😡", "👍", "👏", "🙏", "🔥", "❤️", "💯", "🎉", "✨", "😅", "🤩", "😴", "😊"]

function setupInputBar() {
  const input = document.getElementById("chat-input")
  const icons = document.getElementById("chat-input-icons")
  const sendBtn = document.getElementById("chat-send")
  const emojiBtn = document.getElementById("chat-emoji-btn")
  const popover = document.getElementById("emoji-popover")

  function syncState() {
    const typing = input.value.trim().length > 0 || !!pendingImage
    icons.classList.toggle("hidden", typing)
    sendBtn.classList.toggle("hidden", !typing)
  }
  input.addEventListener("input", syncState)
  syncState()

  // Typing pings (throttled to one every 2.5s while typing)
  let lastPing = 0
  input.addEventListener("input", () => {
    if (!activeConvoId || !input.value.trim()) return
    const now = Date.now()
    if (now - lastPing > 2500) {
      lastPing = now
      api(`/api/messages/conversations/${activeConvoId}/typing`, { method: "POST" }).catch(() => {})
    }
  })

  // Photo attachment picker with preview
  const fileInput = document.createElement("input")
  fileInput.type = "file"
  fileInput.accept = "image/jpeg,image/png,image/webp,image/gif"
  fileInput.style.display = "none"
  document.body.appendChild(fileInput)

  function clearAttachment() {
    pendingImage = null
    fileInput.value = ""
    document.getElementById("chat-attach-preview")?.remove()
    syncState()
  }

  fileInput.addEventListener("change", () => {
    const file = fileInput.files?.[0]
    if (!file) return
    if (file.size > 3 * 1024 * 1024) {
      toast("Image must be under 3MB", true)
      fileInput.value = ""
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      pendingImage = reader.result
      document.getElementById("chat-attach-preview")?.remove()
      const bar = document.getElementById("chat-form")
      const preview = document.createElement("div")
      preview.className = "chat-attach-preview"
      preview.id = "chat-attach-preview"
      preview.innerHTML = `<img src="${pendingImage}" alt="Attachment preview" /><button type="button" aria-label="Remove attachment">&times;</button>`
      preview.querySelector("button").addEventListener("click", clearAttachment)
      bar.prepend(preview)
      syncState()
      input.focus()
    }
    reader.readAsDataURL(file)
  })

  window.__clearChatAttachment = clearAttachment

  popover.innerHTML = EMOJIS.map((e) => `<button type="button" class="emoji-opt">${e}</button>`).join("")
  popover.querySelectorAll(".emoji-opt").forEach((b) =>
    b.addEventListener("click", () => {
      input.value += b.textContent
      popover.classList.add("hidden")
      input.focus()
      syncState()
    })
  )
  emojiBtn.addEventListener("click", (e) => {
    e.stopPropagation()
    popover.classList.toggle("hidden")
  })
  document.addEventListener("click", (e) => {
    if (!popover.classList.contains("hidden") && !popover.contains(e.target) && e.target !== emojiBtn) {
      popover.classList.add("hidden")
    }
  })

  document.getElementById("chat-mic-btn").addEventListener("click", () => toast("Voice notes are not available yet"))
  document.getElementById("chat-gallery-btn").addEventListener("click", () => fileInput.click())
}

/* ---------- init ---------- */

;(async () => {
  const user = await requireSession()
  if (!user) return
  renderNavbar(user)

  document.getElementById("inbox-username-text").textContent = user.username
  await loadInbox()

  document.getElementById("new-msg-btn").addEventListener("click", openNewMessageModal)
  document.getElementById("empty-new-msg-btn").addEventListener("click", openNewMessageModal)
  document.getElementById("chat-back").addEventListener("click", backToInbox)
  document.getElementById("chat-info-btn").addEventListener("click", () => {
    const drawer = document.getElementById("chat-drawer")
    drawer.classList.contains("hidden") ? openDrawer() : closeDrawer()
  })
  document.getElementById("drawer-close-btn").addEventListener("click", closeDrawer)
  document.getElementById("chat-call-btn").addEventListener("click", () => toast("Voice calls are not available yet"))
  document.getElementById("chat-video-btn").addEventListener("click", () => toast("Video calls are not available yet"))

  setupInputBar()

  document.getElementById("chat-form").addEventListener("submit", async (e) => {
    e.preventDefault()
    if (!activeConvoId) return
    const input = document.getElementById("chat-input")
    const content = input.value.trim()
    const imageUrl = pendingImage
    if (!content && !imageUrl) return
    input.value = ""
    if (window.__clearChatAttachment) window.__clearChatAttachment()
    input.dispatchEvent(new Event("input"))
    try {
      const { message } = await api(`/api/messages/conversations/${activeConvoId}`, {
        method: "POST",
        body: JSON.stringify({ content, imageUrl: imageUrl || undefined }),
      })
      activeMessages.push(message)
      renderThread()
      lastMessageId = message.id
      loadInbox()
    } catch (err) {
      toast(err.message, true)
    }
  })

  // Support /messages?to=username deep link (from profile "Message" button)
  const params = new URLSearchParams(window.location.search)
  const to = params.get("to")
  if (to) {
    try {
      const { conversationId } = await api("/api/messages/conversations", {
        method: "POST",
        body: JSON.stringify({ username: to }),
      })
      await loadInbox()
      openConversation(conversationId)
    } catch (err) {
      toast(err.message, true)
    }
  }
})()
