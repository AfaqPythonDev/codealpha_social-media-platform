/* ============ Direct messages page (near-realtime via polling) ============ */

let activeConvoId = null
let lastMessageId = 0
let pollTimer = null

function convoTitle(c) {
  if (c.is_group) return c.name || "Group chat"
  const p = (c.participants || [])[0]
  return p ? p.username : "Conversation"
}

function convoAvatar(c) {
  if (c.is_group) return '<div class="avatar avatar-sm group-avatar">G</div>'
  const p = (c.participants || [])[0]
  return p ? avatarHtml(p, "sm") : '<div class="avatar avatar-sm">?</div>'
}

async function loadInbox() {
  const list = document.getElementById("inbox-list")
  try {
    const { conversations } = await api("/api/messages/conversations")
    if (conversations.length === 0) {
      list.innerHTML = '<p class="inbox-empty">No conversations yet. Start a new chat!</p>'
      return
    }
    list.innerHTML = conversations
      .map(
        (c) => `
      <button class="inbox-row ${c.id === activeConvoId ? "active" : ""}" data-id="${c.id}">
        ${convoAvatar(c)}
        <div class="inbox-info">
          <span class="inbox-name">${escapeHtml(convoTitle(c))}</span>
          <span class="inbox-preview">${escapeHtml((c.last_message || "").slice(0, 40))}</span>
        </div>
        ${c.unread_count > 0 ? `<span class="inbox-unread">${c.unread_count > 9 ? "9+" : c.unread_count}</span>` : ""}
      </button>`
      )
      .join("")
    list.querySelectorAll(".inbox-row").forEach((row) => {
      row.addEventListener("click", () => openConversation(Number(row.dataset.id)))
    })
  } catch (err) {
    list.innerHTML = `<p class="inbox-empty">${escapeHtml(err.message)}</p>`
  }
}

function renderMessages(messages, append = false) {
  const box = document.getElementById("chat-messages")
  const html = messages
    .map((m) => {
      const mine = m.sender_id === currentUser.id
      let extra = ""
      if (m.shared_post_id && m.shared_post_image) {
        extra = `<a class="shared-post" href="/profile/${escapeHtml(m.shared_post_username || "")}">
          <img src="${escapeHtml(m.shared_post_image)}" alt="Shared post" loading="lazy" />
          <span>${escapeHtml((m.shared_post_caption || "View post").slice(0, 60))}</span>
        </a>`
      }
      return `
      <div class="chat-msg ${mine ? "mine" : "theirs"}">
        ${!mine ? avatarHtml({ username: m.sender_username, avatar_url: m.sender_avatar }, "sm") : ""}
        <div class="chat-bubble">
          ${!mine ? `<span class="chat-sender">${escapeHtml(m.sender_username)}</span>` : ""}
          ${m.content ? `<span>${escapeHtml(m.content)}</span>` : ""}
          ${extra}
          <span class="chat-time">${timeAgo(m.created_at)}</span>
        </div>
      </div>`
    })
    .join("")
  if (append) box.insertAdjacentHTML("beforeend", html)
  else box.innerHTML = html
  box.scrollTop = box.scrollHeight
}

async function openConversation(id) {
  activeConvoId = id
  lastMessageId = 0
  clearInterval(pollTimer)

  document.getElementById("chat-empty").classList.add("hidden")
  document.getElementById("chat-active").classList.remove("hidden")
  document.getElementById("chat-messages").innerHTML = '<div class="spinner" style="margin:40px auto"></div>'
  document.querySelectorAll(".inbox-row").forEach((r) => r.classList.toggle("active", Number(r.dataset.id) === id))

  try {
    const { conversation, messages } = await api(`/api/messages/conversations/${id}`)
    document.getElementById("chat-header").innerHTML = `
      ${convoAvatar(conversation)}
      <span class="chat-title">${escapeHtml(convoTitle(conversation))}</span>
      ${conversation.is_group ? `<span class="chat-sub">${(conversation.participants || []).length + 1} members</span>` : ""}
    `
    renderMessages(messages)
    if (messages.length) lastMessageId = messages[messages.length - 1].id
    refreshMsgBadge()

    pollTimer = setInterval(async () => {
      if (!activeConvoId) return
      try {
        const res = await api(`/api/messages/conversations/${activeConvoId}?after=${lastMessageId}`)
        if (res.messages.length) {
          renderMessages(res.messages, true)
          lastMessageId = res.messages[res.messages.length - 1].id
          loadInbox()
        }
      } catch {}
    }, 4000)
  } catch (err) {
    toast(err.message, true)
  }
}

function openNewDmModal() {
  const modal = openModal(
    "New chat",
    `
    <div class="field">
      <label for="dm-user">Username</label>
      <input type="text" class="input" id="dm-user" placeholder="Search username..." autocomplete="off" />
      <div id="dm-suggestions" class="share-suggestions"></div>
    </div>
    <button class="btn btn-primary btn-full" id="dm-start">Start chat</button>`
  )
  const input = modal.querySelector("#dm-user")
  const sugEl = modal.querySelector("#dm-suggestions")
  let timer
  input.addEventListener("input", () => {
    clearTimeout(timer)
    const q = input.value.trim()
    if (!q) { sugEl.innerHTML = ""; return }
    timer = setTimeout(async () => {
      try {
        const { users } = await api("/api/users/search?q=" + encodeURIComponent(q))
        sugEl.innerHTML = users.slice(0, 5).map((u) => `<button class="share-sug" data-u="${escapeHtml(u.username)}">${avatarHtml(u, "sm")} <span>${escapeHtml(u.username)}</span></button>`).join("")
        sugEl.querySelectorAll(".share-sug").forEach((b) => b.addEventListener("click", () => { input.value = b.dataset.u; sugEl.innerHTML = "" }))
      } catch {}
    }, 250)
  })
  modal.querySelector("#dm-start").addEventListener("click", async () => {
    const username = input.value.trim().replace(/^@/, "")
    if (!username) return toast("Enter a username", true)
    try {
      const { conversationId } = await api("/api/messages/conversations", { method: "POST", body: JSON.stringify({ username }) })
      closeModal()
      await loadInbox()
      openConversation(conversationId)
    } catch (err) {
      toast(err.message, true)
    }
  })
}

function openNewGroupModal() {
  const modal = openModal(
    "New group chat",
    `
    <div class="field">
      <label for="grp-name">Group name</label>
      <input type="text" class="input" id="grp-name" placeholder="Weekend crew" maxlength="80" />
    </div>
    <div class="field">
      <label for="grp-users">Members (comma-separated usernames, min 2)</label>
      <input type="text" class="input" id="grp-users" placeholder="alice, bob" />
    </div>
    <button class="btn btn-primary btn-full" id="grp-create">Create group</button>`
  )
  modal.querySelector("#grp-create").addEventListener("click", async () => {
    const name = modal.querySelector("#grp-name").value.trim()
    const usernames = modal.querySelector("#grp-users").value.split(",").map((s) => s.trim().replace(/^@/, "")).filter(Boolean)
    if (!name) return toast("Group needs a name", true)
    if (usernames.length < 2) return toast("Add at least 2 members", true)
    try {
      const { conversationId } = await api("/api/messages/conversations/group", { method: "POST", body: JSON.stringify({ name, usernames }) })
      closeModal()
      await loadInbox()
      openConversation(conversationId)
    } catch (err) {
      toast(err.message, true)
    }
  })
}

;(async () => {
  const user = await requireSession()
  if (!user) return
  renderNavbar(user)
  await loadInbox()

  document.getElementById("new-dm-btn").addEventListener("click", openNewDmModal)
  document.getElementById("new-group-btn").addEventListener("click", openNewGroupModal)

  document.getElementById("chat-form").addEventListener("submit", async (e) => {
    e.preventDefault()
    if (!activeConvoId) return
    const input = document.getElementById("chat-input")
    const content = input.value.trim()
    if (!content) return
    input.value = ""
    try {
      const { message } = await api(`/api/messages/conversations/${activeConvoId}`, { method: "POST", body: JSON.stringify({ content }) })
      renderMessages([message], true)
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
      const { conversationId } = await api("/api/messages/conversations", { method: "POST", body: JSON.stringify({ username: to }) })
      await loadInbox()
      openConversation(conversationId)
    } catch (err) {
      toast(err.message, true)
    }
  }
})()
