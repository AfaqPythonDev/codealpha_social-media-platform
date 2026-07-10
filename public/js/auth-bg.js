/* ============================================================
   Three.js animated auth background
   A slowly-morphing gradient blob field rendered with a
   full-screen shader plane, plus floating particles.
   Falls back to a CSS gradient if WebGL/Three is unavailable.
   ============================================================ */

;(() => {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
  const mount = document.getElementById("auth-bg")
  if (!mount || reduced || typeof window.THREE === "undefined") return

  const THREE = window.THREE

  let renderer
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false })
  } catch {
    return // CSS fallback stays
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.setSize(window.innerWidth, window.innerHeight)
  mount.appendChild(renderer.domElement)

  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)

  /* --- full-screen gradient blob shader --- */
  const uniforms = {
    u_time: { value: 0 },
    u_res: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
  }

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      void main() { gl_Position = vec4(position, 1.0); }
    `,
    fragmentShader: `
      precision highp float;
      uniform float u_time;
      uniform vec2 u_res;

      // brand palette
      const vec3 deep   = vec3(0.043, 0.055, 0.102); // near-black navy
      const vec3 rose   = vec3(0.882, 0.114, 0.282); // primary rose
      const vec3 amber  = vec3(0.992, 0.796, 0.247); // accent amber
      const vec3 teal   = vec3(0.054, 0.463, 0.431); // deep teal

      float blob(vec2 uv, vec2 c, float r) {
        return smoothstep(r, 0.0, length(uv - c));
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / u_res.xy;
        uv.x *= u_res.x / u_res.y;
        float t = u_time * 0.12;

        vec2 c1 = vec2(0.30 + 0.22 * sin(t * 0.9),        0.65 + 0.18 * cos(t * 0.7));
        vec2 c2 = vec2(1.05 + 0.25 * cos(t * 0.6 + 2.0),  0.30 + 0.22 * sin(t * 0.8 + 1.0));
        vec2 c3 = vec2(0.70 + 0.30 * sin(t * 0.5 + 4.0),  0.85 + 0.15 * cos(t * 0.9 + 3.0));

        vec3 col = deep;
        col = mix(col, rose,  blob(uv, c1, 0.75) * 0.55);
        col = mix(col, teal,  blob(uv, c2, 0.80) * 0.50);
        col = mix(col, amber, blob(uv, c3, 0.55) * 0.30);

        // soft film grain
        float g = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        col += (g - 0.5) * 0.025;

        // vignette
        vec2 vuv = gl_FragCoord.xy / u_res.xy;
        float vig = smoothstep(1.15, 0.35, length(vuv - 0.5) * 1.4);
        col *= vig;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material))

  /* --- floating particle field --- */
  const pScene = new THREE.Scene()
  const pCamera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 100)
  pCamera.position.z = 6

  const COUNT = 90
  const positions = new Float32Array(COUNT * 3)
  const speeds = new Float32Array(COUNT)
  for (let i = 0; i < COUNT; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 14
    positions[i * 3 + 1] = (Math.random() - 0.5) * 8
    positions[i * 3 + 2] = (Math.random() - 0.5) * 4
    speeds[i] = 0.15 + Math.random() * 0.35
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3))
  const points = new THREE.Points(
    geo,
    new THREE.PointsMaterial({ color: 0xffffff, size: 0.035, transparent: true, opacity: 0.45 })
  )
  pScene.add(points)

  /* --- mouse parallax --- */
  let mx = 0
  let my = 0
  window.addEventListener("pointermove", (e) => {
    mx = (e.clientX / window.innerWidth - 0.5) * 2
    my = (e.clientY / window.innerHeight - 0.5) * 2
  })

  /* --- render loop --- */
  const clock = new THREE.Clock()
  let raf
  function tick() {
    raf = requestAnimationFrame(tick)
    const t = clock.getElapsedTime()
    uniforms.u_time.value = t

    const pos = geo.attributes.position.array
    for (let i = 0; i < COUNT; i++) {
      pos[i * 3 + 1] += speeds[i] * 0.004
      if (pos[i * 3 + 1] > 4.2) pos[i * 3 + 1] = -4.2
    }
    geo.attributes.position.needsUpdate = true

    pCamera.position.x += (mx * 0.5 - pCamera.position.x) * 0.04
    pCamera.position.y += (-my * 0.35 - pCamera.position.y) * 0.04
    pCamera.lookAt(0, 0, 0)

    renderer.autoClear = true
    renderer.render(scene, camera)
    renderer.autoClear = false
    renderer.render(pScene, pCamera)
  }
  tick()

  window.addEventListener("resize", () => {
    renderer.setSize(window.innerWidth, window.innerHeight)
    uniforms.u_res.value.set(window.innerWidth, window.innerHeight)
    pCamera.aspect = window.innerWidth / window.innerHeight
    pCamera.updateProjectionMatrix()
  })

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) cancelAnimationFrame(raf)
    else tick()
  })

  /* entrance for the glass card */
  if (window.gsap) {
    const card = document.querySelector(".auth-card")
    if (card) {
      window.gsap.from(card, {
        y: 34,
        autoAlpha: 0,
        scale: 0.96,
        duration: 0.8,
        ease: "power4.out",
        delay: 0.15,
        clearProps: "all",
      })
      window.gsap.from(card.querySelectorAll(".field, .btn, .auth-logo, .auth-sub, .auth-alt"), {
        y: 16,
        autoAlpha: 0,
        duration: 0.5,
        stagger: 0.07,
        delay: 0.35,
        ease: "power3.out",
        clearProps: "all",
      })
    }
  }
})()
