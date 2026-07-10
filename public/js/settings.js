/* ============ Settings page ============ */

const content = () => document.getElementById("settings-content")

function userRow(u, actionsHtml = "") {
  return `
    <div class="suggestion-row" data-username="${escapeHtml(u.username)}">
      <a href="/profile/${escapeHtml(u.username)}">${avatarHtml(u, "sm")}</a>
      <div class="info">
        <a class="username truncate" href="/profile/${escapeHtml(u.username)}">${escapeHtml(u.username)}</a>
        <span class="meta truncate">${escapeHtml(u.full_name || "")}</span>
      </div>
      ${actionsHtml}
    </div>`
}

/* ---------- tabs ---------- */

const tabs = {
  async profile() {
    const u = currentUser
    const COUNTRY_CODES = [
      ["+1", "US/CA"], ["+44", "UK"], ["+91", "IN"], ["+92", "PK"], ["+61", "AU"],
      ["+49", "DE"], ["+33", "FR"], ["+81", "JP"], ["+86", "CN"], ["+971", "AE"],
      ["+966", "SA"], ["+880", "BD"], ["+234", "NG"], ["+27", "ZA"], ["+55", "BR"],
    ]
    // Split saved phone into country code + number
    let savedCode = "+1", savedNumber = u.phone || ""
    if (savedNumber.startsWith("+")) {
      const match = COUNTRY_CODES.map(([c]) => c).sort((a, b) => b.length - a.length).find((c) => savedNumber.startsWith(c))
      if (match) { savedCode = match; savedNumber = savedNumber.slice(match.length).trim() }
    }

    content().innerHTML = `
      <h2 class="settings-title">Edit profile</h2>
      <form id="profile-form" class="settings-form" novalidate>

        <!-- Profile photo -->
        <div class="ep-photo-row">
          <span id="ep-avatar-preview">${avatarHtml(u, "lg")}</span>
          <div>
            <strong>${escapeHtml(u.username)}</strong><br/>
            <button type="button" class="ep-change-photo" id="ep-change-photo">Change profile photo</button>
          </div>
          <input type="file" id="ep-photo-file" accept="image/jpeg,image/png,image/webp" class="hidden" />
        </div>

        <!-- Website -->
        <div class="field"><label for="s-website">Website</label>
          <input class="input" id="s-website" value="${escapeHtml(u.website || "")}" placeholder="Website" maxlength="255" />
          <p class="field-error hidden" data-for="website"></p></div>

        <!-- Bio -->
        <div class="field"><label for="s-bio">Bio</label>
          <div class="ep-bio-wrap">
            <textarea class="input" id="s-bio" rows="3" maxlength="150">${escapeHtml(u.bio || "")}</textarea>
            <span class="ep-bio-count" id="ep-bio-count"></span>
          </div>
          <p class="field-error hidden" data-for="bio"></p></div>

        <!-- Gender -->
        <div class="field"><label for="s-gender">Gender</label>
          <select class="input" id="s-gender">
            <option value="">Select...</option>
            <option value="male">Male</option>
            <option value="female">Female</option>
            <option value="custom">Custom</option>
            <option value="prefer_not_to_say">Prefer not to say</option>
          </select>
          <p class="toggle-desc" style="margin-top:4px">This won&apos;t be part of your public profile.</p></div>

        <h3 class="settings-subtitle" style="border-top:1px solid var(--border);padding-top:16px">Personal information</h3>

        <!-- Name -->
        <div class="field"><label for="s-name">Name</label>
          <input class="input" id="s-name" value="${escapeHtml(u.full_name || "")}" maxlength="50" required />
          <p class="toggle-desc" style="margin-top:4px">Help people discover your account by using the name you&apos;re known by.</p>
          <p class="field-error hidden" data-for="name"></p></div>

        <!-- Username -->
        <div class="field"><label for="s-username">Username</label>
          <div class="ep-username-wrap">
            <input class="input" id="s-username" value="${escapeHtml(u.username)}" maxlength="30" autocomplete="off" />
            <span class="ep-avail" id="ep-avail"></span>
          </div>
          <p class="field-error hidden" data-for="username"></p></div>

        <!-- Email -->
        <div class="field"><label for="s-email">Email address</label>
          <input class="input" id="s-email" type="email" value="${escapeHtml(u.email || "")}" maxlength="255" />
          <p class="field-error hidden" data-for="email"></p></div>

        <!-- Phone -->
        <div class="field"><label for="s-phone">Phone number</label>
          <div class="ep-phone-row">
            <select class="input ep-code" id="s-phone-code">
              ${COUNTRY_CODES.map(([c, l]) => `<option value="${c}" ${c === savedCode ? "selected" : ""}>${c} ${l}</option>`).join("")}
            </select>
            <input class="input" id="s-phone" type="tel" value="${escapeHtml(savedNumber)}" placeholder="Phone number" maxlength="20" />
          </div>
          <p class="field-error hidden" data-for="phone"></p></div>

        <!-- Suggestions toggle -->
        <label class="toggle-row" style="border-top:1px solid var(--border)">
          <div><strong>Show account suggestions on profiles</strong>
            <p class="toggle-desc">Choose whether people can see similar account suggestions on your profile.</p></div>
          <input type="checkbox" id="s-suggestions" class="toggle" ${u.show_suggestions !== false ? "checked" : ""} />
        </label>

        <button type="submit" class="btn btn-primary" id="ep-submit" disabled>Submit</button>
      </form>`

    const form = document.getElementById("profile-form")
    const submitBtn = document.getElementById("ep-submit")
    document.getElementById("s-gender").value = u.gender || ""

    /* ---- field error helpers ---- */
    const showError = (key, msg) => {
      const el = form.querySelector(`.field-error[data-for="${key}"]`)
      if (el) { el.textContent = msg; el.classList.remove("hidden") }
    }
    const clearErrors = () => form.querySelectorAll(".field-error").forEach((el) => el.classList.add("hidden"))

    /* ---- dirty tracking: enable Submit only when something changed ---- */
    let pendingAvatar // undefined = unchanged, "" = removed, string = new data URL
    const initial = () => ({
      website: u.website || "", bio: u.bio || "", gender: u.gender || "",
      name: u.full_name || "", username: u.username, email: u.email || "",
      phone: savedNumber, code: savedCode, sug: u.show_suggestions !== false,
    })
    const snapshot = initial()
    const isDirty = () =>
      pendingAvatar !== undefined ||
      document.getElementById("s-website").value.trim() !== snapshot.website ||
      document.getElementById("s-bio").value !== snapshot.bio ||
      document.getElementById("s-gender").value !== snapshot.gender ||
      document.getElementById("s-name").value.trim() !== snapshot.name ||
      document.getElementById("s-username").value.trim().toLowerCase() !== snapshot.username ||
      document.getElementById("s-email").value.trim().toLowerCase() !== snapshot.email ||
      document.getElementById("s-phone").value.trim() !== snapshot.phone ||
      document.getElementById("s-phone-code").value !== snapshot.code ||
      document.getElementById("s-suggestions").checked !== snapshot.sug
    const refreshDirty = () => { submitBtn.disabled = !isDirty() }
    form.querySelectorAll("input, textarea, select").forEach((el) => {
      el.addEventListener("input", refreshDirty)
      el.addEventListener("change", refreshDirty)
    })

    /* ---- bio live counter ---- */
    const bioEl = document.getElementById("s-bio")
    const bioCount = document.getElementById("ep-bio-count")
    const updateBioCount = () => { bioCount.textContent = `${bioEl.value.length}/150` }
    bioEl.addEventListener("input", updateBioCount)
    updateBioCount()

    /* ---- change photo popup ---- */
    const fileInput = document.getElementById("ep-photo-file")
    document.getElementById("ep-change-photo").addEventListener("click", () => {
      const modal = openModal("Change profile photo", `
        <div class="action-sheet">
          <button class="action-item" id="pp-upload" style="color:var(--accent);font-weight:700">Upload Photo</button>
          <button class="action-item danger" id="pp-remove">Remove Current Photo</button>
          <button class="action-item" id="pp-cancel">Cancel</button>
        </div>`)
      modal.querySelector("#pp-upload").addEventListener("click", () => { closeModal(); fileInput.click() })
      modal.querySelector("#pp-remove").addEventListener("click", () => {
        closeModal()
        pendingAvatar = ""
        document.getElementById("ep-avatar-preview").innerHTML = avatarHtml({ ...u, avatar_url: "" }, "lg")
        refreshDirty()
      })
      modal.querySelector("#pp-cancel").addEventListener("click", closeModal)
    })
    fileInput.addEventListener("change", () => {
      const file = fileInput.files[0]
      if (!file) return
      if (file.size > 8 * 1024 * 1024) {
        fileInput.value = ""
        return toast("Image is too large (max 8MB)", true)
      }
      const img = new Image()
      const reader = new FileReader()
      img.onload = () => openCropModal(img)
      reader.onload = () => {
        // Clear only after the file has been fully read, so the file
        // handle stays valid while FileReader is working.
        fileInput.value = ""
        img.src = reader.result
      }
      reader.onerror = () => {
        fileInput.value = ""
        toast("Could not read the selected file", true)
      }
      reader.readAsDataURL(file)
    })

    /* ---- interactive crop modal ---- */
    function openCropModal(img) {
      const VIEW = 320 // crop viewport size (square, circular mask)
      const modal = openModal("Crop photo", `
        <div class="ep-crop">
          <div class="ep-crop-stage" id="crop-stage">
            <canvas id="crop-canvas" width="${VIEW}" height="${VIEW}"></canvas>
            <div class="ep-crop-mask" aria-hidden="true"></div>
          </div>
          <p class="ep-crop-hint">Drag to reposition &middot; Use the slider to zoom</p>
          <div class="ep-crop-zoom">
            <span aria-hidden="true" class="ep-zoom-icon">&minus;</span>
            <input type="range" id="crop-zoom" min="100" max="300" value="100" aria-label="Zoom" />
            <span aria-hidden="true" class="ep-zoom-icon">+</span>
          </div>
          <div class="ep-crop-actions">
            <button type="button" class="btn btn-secondary" id="crop-cancel">Cancel</button>
            <button type="button" class="btn btn-primary" id="crop-save">Apply</button>
          </div>
        </div>`)

      const canvas = modal.querySelector("#crop-canvas")
      const ctx = canvas.getContext("2d")
      const zoomEl = modal.querySelector("#crop-zoom")
      const stage = modal.querySelector("#crop-stage")

      // Base scale so the image fully covers the viewport at zoom = 1
      const baseScale = Math.max(VIEW / img.width, VIEW / img.height)
      let zoom = 1
      let offsetX = 0 // pan in canvas px, 0 = centered
      let offsetY = 0

      const drawW = () => img.width * baseScale * zoom
      const drawH = () => img.height * baseScale * zoom
      const clampPan = () => {
        const maxX = Math.max(0, (drawW() - VIEW) / 2)
        const maxY = Math.max(0, (drawH() - VIEW) / 2)
        offsetX = Math.max(-maxX, Math.min(maxX, offsetX))
        offsetY = Math.max(-maxY, Math.min(maxY, offsetY))
      }
      const render = () => {
        clampPan()
        ctx.fillStyle = "#000"
        ctx.fillRect(0, 0, VIEW, VIEW)
        ctx.drawImage(img, (VIEW - drawW()) / 2 + offsetX, (VIEW - drawH()) / 2 + offsetY, drawW(), drawH())
      }
      render()

      /* drag to pan (mouse + touch via pointer events) */
      let dragging = false, lastX = 0, lastY = 0
      stage.addEventListener("pointerdown", (e) => {
        dragging = true
        lastX = e.clientX
        lastY = e.clientY
        stage.setPointerCapture(e.pointerId)
      })
      stage.addEventListener("pointermove", (e) => {
        if (!dragging) return
        offsetX += e.clientX - lastX
        offsetY += e.clientY - lastY
        lastX = e.clientX
        lastY = e.clientY
        render()
      })
      stage.addEventListener("pointerup", () => { dragging = false })
      stage.addEventListener("pointercancel", () => { dragging = false })

      /* zoom slider (keeps current center) */
      zoomEl.addEventListener("input", () => {
        const newZoom = Number(zoomEl.value) / 100
        const ratio = newZoom / zoom
        offsetX *= ratio
        offsetY *= ratio
        zoom = newZoom
        render()
      })

      /* scroll wheel zoom for convenience */
      stage.addEventListener("wheel", (e) => {
        e.preventDefault()
        const next = Math.max(100, Math.min(300, Number(zoomEl.value) - Math.sign(e.deltaY) * 10))
        zoomEl.value = next
        zoomEl.dispatchEvent(new Event("input"))
      }, { passive: false })

      modal.querySelector("#crop-cancel").addEventListener("click", closeModal)
      modal.querySelector("#crop-save").addEventListener("click", () => {
        // Export the visible viewport region at 320px
        const out = document.createElement("canvas")
        out.width = VIEW
        out.height = VIEW
        const octx = out.getContext("2d")
        octx.drawImage(canvas, 0, 0)
        pendingAvatar = out.toDataURL("image/jpeg", 0.85)
        document.getElementById("ep-avatar-preview").innerHTML =
          `<img class="avatar avatar-lg" src="${pendingAvatar}" alt="New profile photo" />`
        closeModal()
        refreshDirty()
      })
    }

    /* ---- live username availability ---- */
    const usernameEl = document.getElementById("s-username")
    const availEl = document.getElementById("ep-avail")
    let availTimer
    usernameEl.addEventListener("input", () => {
      clearTimeout(availTimer)
      const val = usernameEl.value.trim().toLowerCase()
      availEl.textContent = ""
      availEl.className = "ep-avail"
      showErrorClear("username")
      if (!val || val === snapshot.username) return
      availTimer = setTimeout(async () => {
        try {
          const { available, reason } = await api(`/api/users/username-available?u=${encodeURIComponent(val)}`)
          if (usernameEl.value.trim().toLowerCase() !== val) return // stale
          availEl.textContent = available ? "✓" : "✕"
          availEl.classList.add(available ? "ok" : "bad")
          if (!available) showError("username", reason || "Username not available")
        } catch { /* ignore */ }
      }, 350)
    })
    const showErrorClear = (key) => {
      const el = form.querySelector(`.field-error[data-for="${key}"]`)
      if (el) el.classList.add("hidden")
    }

    /* ---- submit ---- */
    form.addEventListener("submit", async (e) => {
      e.preventDefault()
      clearErrors()

      // Client-side validation
      const name = document.getElementById("s-name").value.trim()
      const email = document.getElementById("s-email").value.trim()
      const phoneNum = document.getElementById("s-phone").value.trim()
      let ok = true
      if (!name) { showError("name", "Name is required"); ok = false }
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { showError("email", "Enter a valid email address"); ok = false }
      if (phoneNum && !/^[0-9][0-9 \-()]{4,19}$/.test(phoneNum)) { showError("phone", "Enter a valid phone number"); ok = false }
      if (!ok) return

      submitBtn.disabled = true
      const oldLabel = submitBtn.textContent
      submitBtn.innerHTML = '<span class="btn-spinner"></span> Saving...'
      try {
        const body = {
          website: document.getElementById("s-website").value.trim(),
          bio: bioEl.value,
          gender: document.getElementById("s-gender").value,
          fullName: name,
          username: usernameEl.value.trim(),
          email,
          phone: phoneNum ? `${document.getElementById("s-phone-code").value}${phoneNum}` : "",
          showSuggestions: document.getElementById("s-suggestions").checked,
        }
        if (pendingAvatar !== undefined) body.avatarUrl = pendingAvatar
        const { user } = await api("/api/users/me", { method: "PUT", body: JSON.stringify(body) })
        currentUser = user
        renderNavbar(user)
        toast("Profile updated")
        tabs.profile() // re-render with fresh values (resets dirty state)
      } catch (err) {
        // Map server field errors inline
        const fieldErrors = err.fieldErrors || {}
        if (Object.keys(fieldErrors).length > 0) {
          for (const [key, msg] of Object.entries(fieldErrors)) showError(key, msg)
        } else {
          toast(err.message, true)
        }
        submitBtn.disabled = false
        submitBtn.textContent = oldLabel
      }
    })
  },

  async security() {
    content().innerHTML = `
      <h2 class="settings-title">Password &amp; security</h2>
      <form id="pw-form" class="settings-form">
        <div class="field"><label for="pw-current">Current password</label>
          <input class="input" type="password" id="pw-current" autocomplete="current-password" required /></div>
        <div class="field"><label for="pw-new">New password</label>
          <input class="input" type="password" id="pw-new" autocomplete="new-password" minlength="6" required /></div>
        <div class="field"><label for="pw-confirm">Confirm new password</label>
          <input class="input" type="password" id="pw-confirm" autocomplete="new-password" required /></div>
        <button type="submit" class="btn btn-primary">Change password</button>
      </form>`
    document.getElementById("pw-form").addEventListener("submit", async (e) => {
      e.preventDefault()
      const np = document.getElementById("pw-new").value
      if (np !== document.getElementById("pw-confirm").value) return toast("Passwords do not match", true)
      try {
        await api("/api/users/me/password", {
          method: "PUT",
          body: JSON.stringify({ currentPassword: document.getElementById("pw-current").value, newPassword: np }),
        })
        toast("Password changed")
        e.target.reset()
      } catch (err) {
        toast(err.message, true)
      }
    })
  },

  async privacy() {
    content().innerHTML = `
      <h2 class="settings-title">Privacy</h2>
      <label class="toggle-row">
        <div><strong>Private account</strong><p class="toggle-desc">Only approved followers can see your posts. New followers must send a request.</p></div>
        <input type="checkbox" id="priv-toggle" class="toggle" ${currentUser.is_private ? "checked" : ""} />
      </label>
      <h3 class="settings-subtitle">Account type</h3>
      <div class="radio-group" id="acct-type">
        ${["personal", "creator", "business"]
          .map(
            (t) => `
          <label class="radio-row">
            <input type="radio" name="acct" value="${t}" ${(currentUser.account_type || "personal") === t ? "checked" : ""} />
            <span style="text-transform:capitalize">${t}</span>
          </label>`
          )
          .join("")}
      </div>
      <p class="toggle-desc">Creator and business accounts unlock the <a href="/insights">Insights dashboard</a>.</p>`
    document.getElementById("priv-toggle").addEventListener("change", async (e) => {
      try {
        const { isPrivate } = await api("/api/users/me/privacy", { method: "PUT", body: JSON.stringify({ isPrivate: e.target.checked }) })
        currentUser.is_private = isPrivate
        toast(isPrivate ? "Account is now private" : "Account is now public")
      } catch (err) {
        e.target.checked = !e.target.checked
        toast(err.message, true)
      }
    })
    document.querySelectorAll('#acct-type input[name="acct"]').forEach((r) =>
      r.addEventListener("change", async () => {
        try {
          const { accountType } = await api("/api/users/me/account-type", { method: "PUT", body: JSON.stringify({ accountType: r.value }) })
          currentUser.account_type = accountType
          toast(`Switched to ${accountType} account`)
        } catch (err) {
          toast(err.message, true)
        }
      })
    )
  },

  async notifications() {
    const prefs = currentUser.notif_prefs || {}
    const rows = [
      ["likes", "Likes", "When someone likes your post"],
      ["comments", "Comments", "When someone comments on your post"],
      ["follows", "Follows", "New followers and follow requests"],
      ["messages", "Messages", "New direct messages"],
    ]
    content().innerHTML = `
      <h2 class="settings-title">Notifications</h2>
      ${rows
        .map(
          ([key, label, desc]) => `
        <label class="toggle-row">
          <div><strong>${label}</strong><p class="toggle-desc">${desc}</p></div>
          <input type="checkbox" class="toggle notif-pref" data-key="${key}" ${prefs[key] !== false ? "checked" : ""} />
        </label>`
        )
        .join("")}`
    document.querySelectorAll(".notif-pref").forEach((cb) =>
      cb.addEventListener("change", async () => {
        const body = {}
        document.querySelectorAll(".notif-pref").forEach((c) => (body[c.dataset.key] = c.checked))
        try {
          const { prefs } = await api("/api/users/me/notification-prefs", { method: "PUT", body: JSON.stringify(body) })
          currentUser.notif_prefs = prefs
          toast("Preferences saved")
        } catch (err) {
          toast(err.message, true)
        }
      })
    )
  },

  async requests() {
    content().innerHTML = `<h2 class="settings-title">Follow requests</h2><div id="req-list"><div class="spinner"></div></div>`
    const { requests } = await api("/api/users/me/follow-requests")
    const list = document.getElementById("req-list")
    if (requests.length === 0) {
      list.innerHTML = '<p class="toggle-desc">No pending follow requests.</p>'
      return
    }
    list.innerHTML = requests
      .map((r) =>
        userRow(r, `
        <div style="display:flex;gap:6px">
          <button class="btn btn-primary btn-sm req-accept" data-id="${r.id}">Accept</button>
          <button class="btn btn-ghost btn-sm req-decline" data-id="${r.id}">Decline</button>
        </div>`)
      )
      .join("")
    list.querySelectorAll(".req-accept, .req-decline").forEach((btn) =>
      btn.addEventListener("click", async () => {
        const action = btn.classList.contains("req-accept") ? "accept" : "decline"
        try {
          await api(`/api/users/me/follow-requests/${btn.dataset.id}/${action}`, { method: "POST" })
          btn.closest(".suggestion-row").remove()
          toast(action === "accept" ? "Request accepted" : "Request declined")
          if (!list.querySelector(".suggestion-row")) list.innerHTML = '<p class="toggle-desc">No pending follow requests.</p>'
        } catch (err) {
          toast(err.message, true)
        }
      })
    )
  },

  async "close-friends"() {
    content().innerHTML = `
      <h2 class="settings-title">Close friends</h2>
      <p class="toggle-desc">Close friends can see stories you share with your close friends list only. Add people from their profile.</p>
      <div id="cf-list"><div class="spinner"></div></div>`
    const { users } = await api("/api/users/me/close-friends")
    const list = document.getElementById("cf-list")
    if (users.length === 0) {
      list.innerHTML = '<p class="toggle-desc">Your close friends list is empty.</p>'
      return
    }
    list.innerHTML = users.map((u) => userRow(u, `<button class="btn btn-ghost btn-sm cf-remove">Remove</button>`)).join("")
    list.querySelectorAll(".cf-remove").forEach((btn) =>
      btn.addEventListener("click", async () => {
        const row = btn.closest(".suggestion-row")
        try {
          await api(`/api/users/${row.dataset.username}/close-friend`, { method: "POST" })
          row.remove()
          toast("Removed from close friends")
        } catch (err) {
          toast(err.message, true)
        }
      })
    )
  },

  async blocked() {
    content().innerHTML = `
      <h2 class="settings-title">Blocked accounts</h2>
      <div id="blocked-list"><div class="spinner"></div></div>
      <h2 class="settings-title" style="margin-top:28px">Muted accounts</h2>
      <div id="muted-list"><div class="spinner"></div></div>`
    const [{ users: blocked }, { users: muted }] = await Promise.all([api("/api/users/me/blocked"), api("/api/users/me/muted")])
    const bl = document.getElementById("blocked-list")
    const ml = document.getElementById("muted-list")
    bl.innerHTML = blocked.length
      ? blocked.map((u) => userRow(u, `<button class="btn btn-ghost btn-sm unblock-btn">Unblock</button>`)).join("")
      : '<p class="toggle-desc">You have not blocked anyone.</p>'
    ml.innerHTML = muted.length
      ? muted.map((u) => userRow(u, `<button class="btn btn-ghost btn-sm unmute-btn">Unmute</button>`)).join("")
      : '<p class="toggle-desc">You have not muted anyone.</p>'
    bl.querySelectorAll(".unblock-btn").forEach((btn) =>
      btn.addEventListener("click", async () => {
        const row = btn.closest(".suggestion-row")
        try {
          await api(`/api/users/${row.dataset.username}/block`, { method: "POST" })
          row.remove()
          toast("Unblocked")
        } catch (err) { toast(err.message, true) }
      })
    )
    ml.querySelectorAll(".unmute-btn").forEach((btn) =>
      btn.addEventListener("click", async () => {
        const row = btn.closest(".suggestion-row")
        try {
          await api(`/api/users/${row.dataset.username}/mute`, { method: "POST" })
          row.remove()
          toast("Unmuted")
        } catch (err) { toast(err.message, true) }
      })
    )
  },

  async content() {
    content().innerHTML = `
      <h2 class="settings-title">Saved posts</h2>
      <div class="feed-main" id="saved-feed"><div class="spinner"></div></div>
      <h2 class="settings-title" style="margin-top:28px">Archived posts</h2>
      <div class="feed-main" id="archived-feed"><div class="spinner"></div></div>`
    const [{ posts: saved }, { posts: archived }] = await Promise.all([api("/api/posts/saved"), api("/api/posts/archived")])
    const sf = document.getElementById("saved-feed")
    const af = document.getElementById("archived-feed")
    if (saved.length === 0) sf.innerHTML = '<p class="toggle-desc">No saved posts. Tap the bookmark on any post to save it.</p>'
    else {
      sf.innerHTML = saved.map((p) => postCardHtml(p)).join("")
      sf.querySelectorAll(".post-card").forEach((el) => { el.style.animationDelay = "0s"; wirePostCard(el) })
    }
    if (archived.length === 0) af.innerHTML = '<p class="toggle-desc">No archived posts. Archive posts from their options menu.</p>'
    else {
      af.innerHTML = archived.map((p) => postCardHtml(p)).join("")
      af.querySelectorAll(".post-card").forEach((el) => { el.style.animationDelay = "0s"; wirePostCard(el, { onRemoved: () => {} }) })
    }
  },

  async account() {
    content().innerHTML = `
      <h2 class="settings-title">Your data</h2>
      <p class="toggle-desc">Download a copy of everything you've shared on VibeGram as a JSON file.</p>
      <a class="btn btn-secondary" href="/api/users/me/export" download>Download my data</a>

      <h2 class="settings-title" style="margin-top:32px">Deactivate account</h2>
      <p class="toggle-desc">Temporarily hide your profile and posts. Log back in anytime to reactivate.</p>
      <button class="btn btn-ghost danger-text" id="deactivate-btn">Deactivate account</button>

      <h2 class="settings-title" style="margin-top:32px">Delete account</h2>
      <p class="toggle-desc">Permanently delete your account, posts, comments, and messages. This cannot be undone.</p>
      <button class="btn btn-danger" id="delete-btn">Delete account permanently</button>`

    const confirmWithPassword = (title, permanent) => {
      const modal = openModal(
        title,
        `
        <p style="font-size:14px;color:var(--muted);margin-bottom:14px">${
          permanent ? "This permanently erases your account and all content. This action cannot be undone." : "Your profile will be hidden until you log in again."
        }</p>
        <div class="field"><label for="confirm-pw">Enter your password to confirm</label>
          <input type="password" class="input" id="confirm-pw" autocomplete="current-password" /></div>
        <button class="btn ${permanent ? "btn-danger" : "btn-primary"} btn-full" id="confirm-go">${permanent ? "Delete forever" : "Deactivate"}</button>`
      )
      modal.querySelector("#confirm-go").addEventListener("click", async () => {
        const password = modal.querySelector("#confirm-pw").value
        if (!password) return toast("Password is required", true)
        try {
          await api("/api/users/me", { method: "DELETE", body: JSON.stringify({ password, permanent }) })
          window.location.href = "/login"
        } catch (err) {
          toast(err.message, true)
        }
      })
    }
    document.getElementById("deactivate-btn").addEventListener("click", () => confirmWithPassword("Deactivate account", false))
    document.getElementById("delete-btn").addEventListener("click", () => confirmWithPassword("Delete account", true))
  },
}

/* ---------- init ---------- */

;(async () => {
  const user = await requireSession()
  if (!user) return
  renderNavbar(user)

  const nav = document.getElementById("settings-nav")
  const showTab = async (name) => {
    nav.querySelectorAll(".settings-tab").forEach((t) => t.classList.toggle("active", t.dataset.tab === name))
    content().innerHTML = '<div class="spinner"></div>'
    try {
      await tabs[name]()
    } catch (err) {
      content().innerHTML = `<p class="toggle-desc">${escapeHtml(err.message)}</p>`
    }
  }
  nav.querySelectorAll(".settings-tab").forEach((t) => t.addEventListener("click", () => showTab(t.dataset.tab)))

  const hash = window.location.hash.replace("#", "")
  showTab(tabs[hash] ? hash : "profile")
})()
