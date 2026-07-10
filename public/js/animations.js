/* ============================================================
   VibeGram animation engine
   GSAP timelines, scroll reveals, parallax, micro-interactions.
   Degrades gracefully if GSAP fails to load or the user
   prefers reduced motion.
   ============================================================ */

;(() => {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
  const hasGsap = typeof window.gsap !== "undefined"

  if (reduced) {
    document.documentElement.classList.add("motion-reduced")
    return
  }
  document.documentElement.classList.add("motion-ready")

  if (hasGsap && window.ScrollTrigger) {
    window.gsap.registerPlugin(window.ScrollTrigger)
  }

  /* ---------- 1. Page entrance timeline ---------- */
  /* The navbar renders asynchronously (after the auth check), so we
     animate the main content immediately and the nav when it appears. */
  let navAnimated = false
  function animateNav() {
    if (!hasGsap || navAnimated) return
    const sideNav = document.querySelector(".side-nav")
    const topbar = document.querySelector(".mobile-topbar")
    const tabbar = document.querySelector(".mobile-tabbar")
    if (!sideNav && !topbar && !tabbar) return
    navAnimated = true
    const gsap = window.gsap
    const tl = gsap.timeline({ defaults: { ease: "power3.out" } })
    if (sideNav) {
      tl.from(sideNav, { x: -40, autoAlpha: 0, duration: 0.55, clearProps: "all" }, 0)
      const items = sideNav.querySelectorAll(".side-item, .side-logo")
      if (items.length) tl.from(items, { x: -18, autoAlpha: 0, duration: 0.4, stagger: 0.045, clearProps: "all" }, 0.15)
    }
    if (topbar) tl.from(topbar, { y: -30, autoAlpha: 0, duration: 0.45, clearProps: "all" }, 0)
    if (tabbar) tl.from(tabbar, { y: 30, autoAlpha: 0, duration: 0.45, clearProps: "all" }, 0)
  }

  function pageEntrance() {
    if (!hasGsap) return
    const main = document.querySelector(".container, main")
    if (main) window.gsap.from(main, { y: 24, autoAlpha: 0, duration: 0.55, ease: "power3.out", clearProps: "all" })
    animateNav()
    // watch for the async navbar
    const navMo = new MutationObserver(() => {
      animateNav()
      if (navAnimated) navMo.disconnect()
    })
    navMo.observe(document.body, { childList: true, subtree: true })
    setTimeout(() => navMo.disconnect(), 6000)
  }

  /* ---------- 2. Scroll reveals for dynamic content ---------- */
  /* Feed posts, explore tiles, etc. are injected after fetch, so we
     watch the DOM and animate elements as they enter the viewport. */
  const revealSelectors = [
    ".post-card",
    ".explore-tile",
    ".suggestion-row",
    ".profile-grid > *",
    ".insight-card",
    ".hashtag-grid > *",
  ].join(",")

  const revealed = new WeakSet()

  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        const el = entry.target
        io.unobserve(el)
        if (hasGsap) {
          window.gsap.fromTo(
            el,
            { y: 36, autoAlpha: 0, scale: 0.985 },
            { y: 0, autoAlpha: 1, scale: 1, duration: 0.65, ease: "power3.out", clearProps: "transform" }
          )
        } else {
          el.classList.add("anim-fade-up")
        }
      }
    },
    { rootMargin: "0px 0px -8% 0px", threshold: 0.05 }
  )

  function watchReveals(root) {
    root.querySelectorAll?.(revealSelectors).forEach((el) => {
      if (revealed.has(el)) return
      revealed.add(el)
      // Pre-hide so there is no flash before the reveal
      el.style.opacity = "0"
      io.observe(el)
    })
  }

  const mo = new MutationObserver((muts) => {
    for (const m of muts) {
      for (const node of m.addedNodes) {
        if (node.nodeType !== 1) continue
        if (node.matches?.(revealSelectors)) watchReveals(node.parentElement || node)
        else watchReveals(node)
      }
    }
  })

  /* ---------- 3. Stories tray stagger pop ---------- */
  function animateStories() {
    if (!hasGsap) return
    const bubbles = document.querySelectorAll(".stories-bar .story-bubble, .stories-bar [data-story-user]")
    if (!bubbles.length) return
    window.gsap.from(bubbles, {
      scale: 0.4,
      autoAlpha: 0,
      duration: 0.5,
      ease: "back.out(2)",
      stagger: 0.05,
      clearProps: "transform",
    })
  }
  // stories are injected async — observe once
  const storyMo = new MutationObserver(() => {
    if (document.querySelector(".stories-bar")) {
      animateStories()
      storyMo.disconnect()
    }
  })

  /* ---------- 4. Subtle parallax on post images ---------- */
  function setupParallax() {
    if (!hasGsap || !window.ScrollTrigger) return
    let ticking = false
    const apply = () => {
      document.querySelectorAll(".post-image-wrap img, .post-image-wrap video").forEach((img) => {
        if (img.dataset.plx) return
        img.dataset.plx = "1"
        img.style.willChange = "transform"
        img.style.scale = "1.08"
        window.gsap.fromTo(
          img,
          { yPercent: -4 },
          {
            yPercent: 4,
            ease: "none",
            scrollTrigger: { trigger: img.closest(".post-image-wrap") || img, scrub: 0.6, start: "top bottom", end: "bottom top" },
          }
        )
      })
      ticking = false
    }
    const plxMo = new MutationObserver(() => {
      if (!ticking) {
        ticking = true
        requestAnimationFrame(apply)
      }
    })
    plxMo.observe(document.body, { childList: true, subtree: true })
    apply()
  }

  /* ---------- 5. Micro-interactions ---------- */
  function setupMicro() {
    if (!hasGsap) return
    const gsap = window.gsap

    // Press feedback on buttons / interactive icons
    document.addEventListener("pointerdown", (e) => {
      const btn = e.target.closest(".btn, .action-btn, .side-item, .tab-item, .nav-icon-btn, .follow-link")
      if (!btn) return
      gsap.to(btn, { scale: 0.94, duration: 0.12, ease: "power2.out" })
    })
    document.addEventListener("pointerup", releaseAll)
    document.addEventListener("pointercancel", releaseAll)
    function releaseAll() {
      document.querySelectorAll(".btn, .action-btn, .side-item, .tab-item, .nav-icon-btn, .follow-link").forEach((b) => {
        if (window.gsap.getProperty(b, "scale") !== 1) gsap.to(b, { scale: 1, duration: 0.3, ease: "elastic.out(1, 0.6)" })
      })
    }

    // Like button burst enhancement
    document.addEventListener("click", (e) => {
      const like = e.target.closest(".action-btn")
      if (!like || !like.querySelector("svg")) return
      const svg = like.querySelector("svg")
      gsap.fromTo(svg, { scale: 0.6 }, { scale: 1, duration: 0.5, ease: "elastic.out(1.2, 0.5)" })
    })
  }

  /* ---------- 6. Modal / sheet entrances ---------- */
  function setupModalAnimations() {
    if (!hasGsap) return
    const gsap = window.gsap
    const modalMo = new MutationObserver((muts) => {
      for (const m of muts) {
        for (const node of m.addedNodes) {
          if (node.nodeType !== 1) continue
          if (node.matches?.(".modal-backdrop") && !node.dataset.animIn) {
            node.dataset.animIn = "1"
            const box = node.querySelector(".modal") || node.firstElementChild
            gsap.fromTo(
              node,
              { autoAlpha: 0 },
              { autoAlpha: 1, duration: 0.25, ease: "power2.out", clearProps: "opacity,visibility" }
            )
            if (box) {
              gsap.fromTo(
                box,
                { y: 26, scale: 0.95, autoAlpha: 0 },
                { y: 0, scale: 1, autoAlpha: 1, duration: 0.4, ease: "back.out(1.4)", clearProps: "all" }
              )
            }
          }
          if (node.matches?.(".sc-sheet") && !node.dataset.animIn) {
            node.dataset.animIn = "1"
            const inner = node.querySelector(".sc-sheet-inner")
            if (inner) gsap.fromTo(inner, { y: 80 }, { y: 0, duration: 0.45, ease: "power4.out", clearProps: "transform" })
          }
        }
      }
    })
    modalMo.observe(document.body, { childList: true })
  }

  /* ---------- boot ---------- */
  function boot() {
    pageEntrance()
    watchReveals(document)
    mo.observe(document.body, { childList: true, subtree: true })
    storyMo.observe(document.body, { childList: true, subtree: true })
    setupParallax()
    setupMicro()
    setupModalAnimations()
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot)
  else boot()
})()
