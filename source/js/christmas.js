(() => {
  'use strict'
  const body = document.body
  if (document.getElementById('snow-quick')) return

  const key = 'chromaticfox_christmas_effect'
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const compact = matchMedia('(max-width: 768px), (pointer: coarse)')
  const mouse = matchMedia('(any-hover: hover) and (any-pointer: fine)')
  const random = (a, b) => a + Math.random() * (b - a)
  const clamp = (n, min, max) => Math.max(min, Math.min(n, max))
  const quick = document.createElement('button')
  quick.id = 'snow-quick'
  quick.type = 'button'
  quick.innerHTML = '<i class="fas fa-snowflake" aria-hidden="true"></i>'
  quick.setAttribute('aria-label', '圣诞特效')
  const right = document.getElementById('rightside')
  const mask = document.getElementById('search-mask')
  const menu = document.getElementById('sidebar-menus')
  const canvas = document.createElement('canvas')
  canvas.id = 'snow-scene'
  canvas.setAttribute('aria-hidden', 'true')
  const ctx = canvas.getContext('2d')
  const giftImage = new Image()
  let preference = null
  try { preference = localStorage.getItem(key) } catch { /* Storage may be blocked. */ }

  let enabled, home, header, main, running = false, navigating = false
  let width, height, headerHeight, topEnd, left, rightEdge, end, count, frame, last, slowFrames
  let gift, countdown, pointer
  const flakes = []
  const flakeScale = 1.4
  const sparks = []

  // Keep a single shortcut available before Butterfly reveals its toolbar.
  function positionShortcut () {
    const toolbar = document.getElementById('rightside-config-show')
    if (toolbar && right.classList.contains('rightside-show')) {
      if (quick.parentNode !== toolbar) toolbar.prepend(quick)
    } else if (quick.parentNode !== body) body.append(quick)
  }

  function refreshControls () {
    enabled = preference === 'on' ||
      (preference !== 'off' && !reduce.matches && new Date().getMonth() === 11)
    quick.setAttribute('aria-pressed', String(enabled))
    quick.title = enabled ? '关闭圣诞特效' : '开启圣诞特效'
    const toggle = document.querySelector('.snow-switch')
    if (toggle) {
      toggle.setAttribute('aria-checked', String(enabled))
      document.querySelector('.snow-hint').textContent = !enabled ? '开启一场冬日飘雪'
        : !ctx || !mouse.matches ? '冬夜飘雪，圣诞快乐' : '移动鼠标，接住飘落的雪花'
    }
    positionShortcut()
    body.classList.add('snow-ready')
    sync()
  }

  function resetPointer () {
    if (pointer) body.classList.remove('snow-playing')
    pointer = null
  }

  function onMove (event) {
    const { clientX: x, clientY: y, target } = event
    const title = home && target.closest('#site-title, #site-subtitle, #site-info') &&
      !target.closest('a, button, #site_social_icons')
    const background = target === header || target === main || target.id === 'body-wrap' || target === body
    if (event.pointerType !== 'mouse' || !mouse.matches || event.buttons ||
        !(background || title) ||
        y < 12 || y > height - 10 || (y >= topEnd && x > left - 44 && x < rightEdge + 44)) {
      resetPointer()
      return
    }
    if (!pointer) {
      pointer = { x, y, nextX: x, nextY: y, vx: 0, vy: 0, slope: 0, flash: 0 }
    }
    pointer.nextX = x
    pointer.nextY = y
  }

  function spawn (f, initial) {
    const layer = Math.random()
    const far = layer < .45
    const near = layer > .85
    f.x = random(0, width)
    f.y = initial ? random(0, height) : -12
    f.r = near ? random(2.2, 4) : far ? random(.6, 1.2) : random(1.2, 2.2)
    f.speed = near ? random(55, 90) : far ? random(15, 30) : random(30, 55)
    f.alpha = .24 + layer * .64
    f.crystal = near && Math.random() < .55
    f.radius = f.r * flakeScale * (f.crystal ? 1.65 : 1)
    f.phase = random(0, 6.28)
    f.vx = f.cool = f.hits = 0
    f.vy = f.speed
  }

  function measure () {
    if (!running) return
    resetPointer()
    const bounds = main.getBoundingClientRect()
    const banner = header.getBoundingClientRect()
    headerHeight = banner.height
    topEnd = banner.bottom
    left = bounds.left
    rightEdge = bounds.right
    end = bounds.bottom
    if ((topEnd <= 0 && left < 24 && rightEdge > width - 24) || end <= 0) {
      cancelAnimationFrame(frame)
      frame = 0
      ctx.clearRect(0, 0, width, height)
    } else if (!frame) {
      last = performance.now()
      frame = requestAnimationFrame(draw)
    }
  }

  function resize () {
    width = document.documentElement.clientWidth
    height = window.innerHeight
    const mobile = compact.matches
    if (home && !mobile && !giftImage.src) giftImage.src = '/img/christmas/gift.svg'
    const scale = Math.min(devicePixelRatio || 1, mobile ? 1.25 : 1.5, Math.sqrt(3200000 / (width * height)))
    canvas.width = Math.round(width * scale)
    canvas.height = Math.round(height * scale)
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    count = mobile ? clamp(Math.round(width * height / 15000), 15, 30)
      : clamp(Math.round(width * height / 15000), 60, 100)
    if (!home) count = Math.round(count * .65)
    flakes.length = 0
    while (flakes.length < count) {
      const f = {}
      spawn(f, true)
      flakes.push(f)
    }
    slowFrames = 0
    gift = null
    measure()
  }

  // Signed distance to the moving top edge at both ends of the frame.
  // Interpolate the crossing before testing the finite width of the paddle.
  function collide (f, oldX, oldY, present) {
    const p = pointer
    if (!p || f.cool > 0) return
    const radius = present ? f.r : f.radius
    const before = oldY + radius - p.y - p.slope * (oldX - p.x)
    const after = f.y + radius - p.nextY - p.nextSlope * (f.x - p.nextX)
    if (before > 0 || after < 0 || after <= before) return
    const t = -before / (after - before)
    const offset = (oldX - p.x) * (1 - t) + (f.x - p.nextX) * t
    if (Math.abs(offset) > 42 + radius) return

    f.y = p.nextY + p.nextSlope * offset - radius - 1
    const impulse = present ? 270 : (135 + f.r * 18) / (1 + f.hits)
    f.vy = clamp(Math.min(-impulse, p.vy - .62 * (f.vy - p.vy)), -340, -45)
    // Let a flake slide off after repeated bounces on a stationary paddle.
    const drift = f.hits >= 2 ? (Math.sign(offset) || 1) * 75 : 0
    f.vx = clamp(.25 * p.vx + offset * 2 + drift, -220, 220)
    f.cool = .16
    f.hits++
    p.flash = .14
    for (let i = 0; i < (present ? 20 : 4) && sparks.length < 30; i++) {
      sparks.push({ x: f.x, y: f.y, vx: random(-90, 90), vy: random(-140, -35),
        life: random(.18, .48), gold: present || i === 0 })
    }
  }

  // Use the same boundaries as the canvas clip, allowing for the whole flake.
  function bounceOffContent (f, oldX, oldY) {
    const edgeLeft = left - f.radius
    const edgeRight = rightEdge + f.radius
    const edgeTop = topEnd - f.radius
    if (f.y < edgeTop || f.x <= edgeLeft || f.x >= edgeRight || f.y >= end) return

    if (oldX <= left || oldX >= rightEdge) {
      const side = oldX <= left ? -1 : 1
      f.x = side < 0 ? edgeLeft : edgeRight
      f.vx = side * Math.max(65, Math.abs(f.vx) * .72)
    } else if (oldY <= topEnd && f.vy > 0) {
      // Skip toward the nearest gutter instead of sticking to the top edge.
      const side = f.x < (left + rightEdge) / 2 ? -1 : 1
      f.y = edgeTop
      f.vy = -Math.min(125, 65 + f.vy * .7)
      f.vx = side * Math.max(145, Math.abs(f.vx))
    }
  }

  function move (f, dt, time, present) {
    const x = f.x
    const y = f.y
    f.cool -= dt
    f.phase += dt * (.65 + f.r * .17)
    f.vx *= Math.exp(-1.8 * dt)
    if (f.vy < f.speed) f.vy = Math.min(f.speed, f.vy + 460 * dt)
    f.x += (f.vx + 12 * Math.sin(time * .27) + (6 + 3 * f.r) * Math.sin(f.phase)) * dt
    f.y += f.vy * dt
    if (!present || !f.hits) collide(f, x, y, present)
    if (!present && f.hits) bounceOffContent(f, x, y)
    if (f.x < -16) f.x = width + 15
    if (f.x > width + 16) f.x = -15
    if (!present && f.y > height + 12) spawn(f, false)
  }

  function paintFlake (f, opacity) {
    ctx.globalAlpha = opacity
    ctx.beginPath()
    if (!f.crystal) {
      ctx.fillStyle = f.r < 1.2 ? '#beddf5' : '#f3fcff'
      ctx.arc(f.x, f.y, f.r * flakeScale, 0, Math.PI * 2)
      ctx.fill()
      return
    }
    ctx.save()
    ctx.translate(f.x, f.y)
    ctx.scale(flakeScale, flakeScale)
    ctx.rotate(f.phase * .35)
    ctx.strokeStyle = '#fff'
    for (let i = 0; i < 6; i++) {
      ctx.rotate(Math.PI / 3)
      ctx.moveTo(0, 0)
      ctx.lineTo(0, f.r * 1.65)
      ctx.moveTo(-1.4, f.r * 1.4)
      ctx.lineTo(0, f.r)
      ctx.lineTo(1.4, f.r * 1.4)
    }
    ctx.stroke()
    ctx.restore()
  }

  function paintPaddle (p) {
    p.x = p.nextX
    p.y = p.nextY
    p.slope = p.nextSlope
    ctx.save()
    ctx.globalAlpha = 1
    ctx.translate(p.x, p.y)
    ctx.transform(1, p.slope, 0, 1, 0, 0)
    ctx.scale(1, 1 - p.flash * 2)
    ctx.beginPath()
    ctx.moveTo(-42, -2)
    ctx.quadraticCurveTo(0, 2, 42, -2)
    ctx.quadraticCurveTo(40, 8, 32, 8)
    ctx.quadraticCurveTo(0, 12, -32, 8)
    ctx.quadraticCurveTo(-40, 8, -42, -2)
    ctx.fillStyle = p.flash > 0 ? '#ffe4a7' : '#9cdeffce'
    ctx.shadowBlur = 9
    ctx.shadowColor = '#74caff'
    ctx.fill()
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 1.6
    ctx.stroke()
    ctx.fillStyle = '#fff4bd'
    ctx.fillRect(-2, -3, 4, 6)
    ctx.restore()
    if (!body.classList.contains('snow-playing')) body.classList.add('snow-playing')
  }

  function holidayGift (dt) {
    if (!home || compact.matches || topEnd < height * .75 || !giftImage.naturalWidth) return
    countdown -= dt
    if (!gift && countdown <= 0) {
      gift = { x: width * (Math.random() < .5 ? .2 : .8), y: -20, r: 14,
        speed: 78, vy: 78, phase: 0, cool: 0, hits: 0, vx: 0, life: 1 }
      countdown = random(25, 45)
    }
    if (!gift) return
    move(gift, dt, 0, true)
    if (gift.hits) gift.life -= dt * 1.45
    if (gift.life <= 0 || gift.y > topEnd + 20) {
      gift = null
      return
    }
    ctx.save()
    ctx.globalAlpha = gift.life
    ctx.translate(gift.x, gift.y)
    ctx.rotate(.2 * Math.sin(gift.phase))
    ctx.drawImage(giftImage, -14, -14, 28, 28)
    ctx.restore()
  }

  function render (dt, time) {
    const p = pointer
    if (p) {
      p.vx = .4 * p.vx + .6 * (p.nextX - p.x) / dt
      p.vy = .4 * p.vy + .6 * (p.nextY - p.y) / dt
      p.nextSlope = clamp(p.vx / 6500, -.14, .14)
      p.flash = Math.max(0, p.flash - dt)
    }

    ctx.clearRect(0, 0, width, height)
    ctx.save()
    // Only the header and the outer margins are part of the scene.
    ctx.beginPath()
    const split = clamp(topEnd, 0, height)
    ctx.rect(0, 0, width, split)
    ctx.rect(0, split, left, Math.max(0, end - split))
    ctx.rect(rightEdge, split, width - rightEdge, Math.max(0, end - split))
    ctx.clip()
    const dark = document.documentElement.dataset.theme === 'dark'
    for (const f of flakes) {
      move(f, dt, time, false)
      const margin = f.y > topEnd
      if (margin && f.x > left && f.x < rightEdge) continue
      const title = Math.abs(f.y - (topEnd - headerHeight / 2)) < 72 &&
        Math.abs(f.x - width / 2) < 320
      if (f.hits) {
        // Keep the trajectory legible in both the banner and the gutters.
        ctx.save()
        ctx.shadowColor = '#052743'
        ctx.shadowBlur = 3
        paintFlake(f, Math.max(.85, f.alpha))
        ctx.restore()
      } else {
        paintFlake(f, f.alpha * (margin ? .5 : title ? .35 : 1) * (dark ? .82 : 1))
      }
    }
    holidayGift(dt)
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]
      s.life -= dt
      if (s.life <= 0) {
        sparks.splice(i, 1)
        continue
      }
      s.x += s.vx * dt
      s.vy += 270 * dt
      s.y += s.vy * dt
      ctx.globalAlpha = Math.min(1, 3 * s.life)
      ctx.fillStyle = s.gold ? '#ffdc89' : '#e4f9ff'
      ctx.fillRect(s.x - 2, s.y, 5, 1)
      ctx.fillRect(s.x, s.y - 2, 1, 5)
    }
    if (p) paintPaddle(p)
    ctx.restore()
  }

  function draw (now) {
    const elapsed = now - last
    if (elapsed >= (compact.matches ? 32 : 15)) {
      last = now
      slowFrames = elapsed > (compact.matches ? 46 : 25) ? slowFrames + 1 : 0
      if (slowFrames > 24 && flakes.length > count / 2) {
        flakes.length = Math.ceil(flakes.length * .75)
        slowFrames = 0
      }
      try {
        render(Math.min(.05, elapsed / 1000), now / 1000)
      } catch (error) {
        stop()
        console.warn('圣诞动画已暂停', error)
        return
      }
    }
    frame = requestAnimationFrame(draw)
  }

  const observer = window.ResizeObserver && new ResizeObserver(measure)
  function listen (action) {
    window[action]('resize', resize)
    window[action]('scroll', measure, { passive: true })
    window[action]('blur', resetPointer)
    document[action]('pointermove', onMove)
    document[action]('pointerdown', resetPointer)
    document.documentElement[action]('pointerleave', resetPointer)
  }

  function stop () {
    if (!running) return
    running = false
    resetPointer()
    listen('removeEventListener')
    if (observer) observer.disconnect()
    cancelAnimationFrame(frame)
    frame = 0
    canvas.remove()
    canvas.width = canvas.height = 0
    flakes.length = sparks.length = 0
    gift = null
  }

  function sync () {
    const active = enabled && !navigating && !body.classList.contains('read-mode')
    body.classList.toggle('snow-on', active)
    if (!active || !ctx || document.hidden || !main || !header ||
        (mask && mask.offsetWidth) || (menu && menu.classList.contains('open'))) {
      stop()
      return
    }
    if (running) return
    running = true
    body.append(canvas)
    countdown = random(25, 45)
    resize()
    if (observer) {
      observer.observe(main)
      observer.observe(header)
    }
    listen('addEventListener')
  }

  function mount () {
    navigating = false
    header = document.getElementById('page-header')
    main = document.getElementById('content-inner')
    home = header && header.classList.contains('full_page')
    refreshControls()
  }

  document.addEventListener('click', event => {
    if (!event.target.closest('#snow-quick, .snow-switch')) return
    preference = enabled ? 'off' : 'on'
    try { localStorage.setItem(key, preference) } catch { /* Keep in memory. */ }
    refreshControls()
  })
  document.addEventListener('visibilitychange', sync)
  document.addEventListener('pjax:send', () => {
    navigating = true
    sync()
  })
  document.addEventListener('pjax:complete', mount)
  document.addEventListener('pjax:error', mount)
  window.addEventListener('pagehide', stop)
  window.addEventListener('pageshow', mount)
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) {
      preference = event.newValue
      refreshControls()
    }
  })
  for (const query of [reduce, mouse, compact]) {
    if (query.addEventListener) query.addEventListener('change', refreshControls)
    else query.addListener(refreshControls)
  }
  const stateObserver = new MutationObserver(sync)
  stateObserver.observe(body, { attributeFilter: ['class'] })
  if (mask) stateObserver.observe(mask, { attributeFilter: ['style'] })
  if (menu) stateObserver.observe(menu, { attributeFilter: ['class'] })
  if (right) new MutationObserver(positionShortcut).observe(right, { attributeFilter: ['class'] })
  mount()
})()
