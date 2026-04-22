/* eslint-disable no-param-reassign */
(() => {
  /** @type {HTMLCanvasElement} */
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d", { alpha: false });

  const scoreEl = document.getElementById("score");
  const bestEl = document.getElementById("best");
  const overlayEl = document.getElementById("overlay");
  const overlayTitleEl = document.getElementById("overlayTitle");
  const overlayBodyEl = document.getElementById("overlayBody");

  const W = canvas.width;
  const H = canvas.height;

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  const storageKey = "flappy_best_v1";
  const loadBest = () => {
    const raw = localStorage.getItem(storageKey);
    const n = Number(raw);
    return Number.isFinite(n) ? n : 0;
  };
  const saveBest = (n) => localStorage.setItem(storageKey, String(n));

  const rand = (min, max) => min + Math.random() * (max - min);

  const theme = {
    pipe: "#1f8a3b",
    pipeDark: "#16642a",
    pipeLip: "#27b24c",
    pipeStroke: "rgba(0,0,0,0.18)",
    bird: "#ffcc33",
    birdShade: "#f4b400",
    beak: "#ff7a00",
    ink: "rgba(0,0,0,0.25)",
    white: "rgba(255,255,255,0.9)",
  };

  const state = {
    running: false,
    dead: false,
    startedAt: 0,
    lastT: 0,
    shakeT: 0,
    score: 0,
    best: loadBest(),
    speed: 220, // px/s base
    gravity: 1700, // px/s^2
    flapV: -520, // px/s
    restartDelayMs: 900,
  };

  bestEl.textContent = String(state.best);

  const bird = {
    x: Math.floor(W * 0.33),
    y: Math.floor(H * 0.45),
    r: 18,
    vy: 0,
    alive: true,
  };

  const pipes = [];

  const pipeCfg = {
    width: 74,
    gap: 164,
    minGap: 140,
    maxGap: 196,
    spacing: 220,
    lipH: 18,
  };

  const ground = {
    y: H - 92,
    h: 92,
    scroll: 0,
    speedMult: 1.08,
  };

  function setOverlay(visible, title, body) {
    overlayEl.style.opacity = visible ? "1" : "0";
    overlayEl.style.visibility = visible ? "visible" : "hidden";
    if (title) overlayTitleEl.textContent = title;
    if (body) overlayBodyEl.textContent = body;
  }

  function reset(runImmediately = false) {
    state.running = runImmediately;
    state.dead = false;
    state.score = 0;
    state.lastT = 0;
    state.shakeT = 0;

    bird.y = Math.floor(H * 0.45);
    bird.vy = 0;
    bird.alive = true;

    pipes.length = 0;
    ground.scroll = 0;

    scoreEl.textContent = "0";
    setOverlay(!runImmediately, "Flappy Bird", "Tap / Click / Press Space to start and flap.");

    if (runImmediately) {
      state.startedAt = performance.now();
      spawnPipe(true);
      spawnPipe(true);
      spawnPipe(true);
    }
  }

  function spawnPipe(initial = false) {
    const gap = rand(pipeCfg.minGap, pipeCfg.maxGap);
    const marginTop = 90;
    const marginBottom = 120;
    const maxTop = ground.y - marginBottom - gap;
    const topH = clamp(rand(marginTop, maxTop), marginTop, maxTop);

    const x =
      initial && pipes.length
        ? pipes[pipes.length - 1].x + pipeCfg.spacing
        : initial
          ? W + pipes.length * pipeCfg.spacing
          : W + 20;

    pipes.push({
      x,
      w: pipeCfg.width,
      topH,
      gap,
      scored: false,
    });
  }

  function flap() {
    if (state.dead) return;
    if (!state.running) {
      state.running = true;
      state.startedAt = performance.now();
      setOverlay(false);
      if (!pipes.length) {
        spawnPipe(true);
        spawnPipe(true);
        spawnPipe(true);
      }
    }
    bird.vy = state.flapV;
  }

  function circleRectCollide(cx, cy, r, rx, ry, rw, rh) {
    const closestX = clamp(cx, rx, rx + rw);
    const closestY = clamp(cy, ry, ry + rh);
    const dx = cx - closestX;
    const dy = cy - closestY;
    return dx * dx + dy * dy <= r * r;
  }

  function die() {
    if (state.dead) return;
    state.dead = true;
    bird.alive = false;
    state.shakeT = 0.24;

    if (state.score > state.best) {
      state.best = state.score;
      bestEl.textContent = String(state.best);
      saveBest(state.best);
    }

    setOverlay(true, "Game Over", `Score: ${state.score}. Restarting...`);

    setTimeout(() => {
      reset(false);
    }, state.restartDelayMs);
  }

  function update(dt) {
    if (!state.running || state.dead) return;

    // Difficulty ramps slightly over time.
    const t = (performance.now() - state.startedAt) / 1000;
    const speed = state.speed + Math.min(150, t * 8);

    bird.vy += state.gravity * dt;
    bird.y += bird.vy * dt;

    // Ground / ceiling.
    if (bird.y - bird.r < 0) {
      bird.y = bird.r;
      bird.vy = 40;
    }
    if (bird.y + bird.r >= ground.y) {
      bird.y = ground.y - bird.r;
      die();
    }

    // Move pipes, spawn/remove.
    for (let i = 0; i < pipes.length; i += 1) {
      pipes[i].x -= speed * dt;
    }
    if (pipes.length && pipes[0].x + pipes[0].w < -40) {
      pipes.shift();
      spawnPipe(false);
    }

    // Score + collisions.
    for (const p of pipes) {
      if (!p.scored && p.x + p.w < bird.x - bird.r) {
        p.scored = true;
        state.score += 1;
        scoreEl.textContent = String(state.score);
      }

      const topRect = { x: p.x, y: 0, w: p.w, h: p.topH };
      const botRect = { x: p.x, y: p.topH + p.gap, w: p.w, h: ground.y - (p.topH + p.gap) };

      if (
        circleRectCollide(bird.x, bird.y, bird.r, topRect.x, topRect.y, topRect.w, topRect.h) ||
        circleRectCollide(bird.x, bird.y, bird.r, botRect.x, botRect.y, botRect.w, botRect.h)
      ) {
        die();
        break;
      }
    }

    ground.scroll = (ground.scroll + speed * ground.speedMult * dt) % 64;
  }

  function drawBackground() {
    // Sky gradient.
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "#79d3ff");
    grad.addColorStop(0.55, "#b7ecff");
    grad.addColorStop(1, "#f7fdff");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Soft clouds.
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = "white";
    for (let i = 0; i < 7; i += 1) {
      const x = (i * 90 + (ground.scroll * 0.35)) % (W + 180) - 90;
      const y = 80 + (i % 3) * 50;
      ctx.beginPath();
      ctx.ellipse(x, y, 54, 18, 0, 0, Math.PI * 2);
      ctx.ellipse(x + 36, y + 6, 40, 14, 0, 0, Math.PI * 2);
      ctx.ellipse(x - 30, y + 10, 34, 12, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawPipe(x, y, w, h, upsideDown) {
    // Body.
    const bodyGrad = ctx.createLinearGradient(x, 0, x + w, 0);
    bodyGrad.addColorStop(0, theme.pipeDark);
    bodyGrad.addColorStop(0.5, theme.pipe);
    bodyGrad.addColorStop(1, theme.pipeDark);

    ctx.fillStyle = bodyGrad;
    ctx.fillRect(x, y, w, h);

    // Lip.
    const lipH = pipeCfg.lipH;
    const lipY = upsideDown ? y + h - lipH : y;
    ctx.fillStyle = theme.pipeLip;
    ctx.fillRect(x - 6, lipY, w + 12, lipH);

    // Stroke.
    ctx.strokeStyle = theme.pipeStroke;
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    ctx.strokeRect(x - 5, lipY + 1, w + 10, lipH - 2);
  }

  function drawGround() {
    const y = ground.y;
    ctx.fillStyle = "#d8b27a";
    ctx.fillRect(0, y, W, ground.h);

    // Grass strip.
    ctx.fillStyle = "#39c36a";
    ctx.fillRect(0, y, W, 18);

    // Dirt pattern.
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = "#9a6b2f";
    for (let i = 0; i < 40; i += 1) {
      const x = ((i * 38 - ground.scroll) % (W + 60)) - 30;
      ctx.beginPath();
      ctx.ellipse(x, y + 54, 18, 10, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawBird() {
    const tilt = clamp(bird.vy / 700, -0.6, 0.9);
    ctx.save();
    ctx.translate(bird.x, bird.y);
    ctx.rotate(tilt);

    // Shadow.
    ctx.globalAlpha = 0.15;
    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.ellipse(3, 6, bird.r + 2, bird.r - 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Body.
    ctx.fillStyle = theme.bird;
    ctx.beginPath();
    ctx.ellipse(0, 0, bird.r, bird.r - 2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Belly shade.
    ctx.fillStyle = theme.birdShade;
    ctx.beginPath();
    ctx.ellipse(-3, 4, bird.r - 5, bird.r - 8, -0.35, 0, Math.PI * 2);
    ctx.fill();

    // Wing.
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.beginPath();
    ctx.ellipse(-6, 2, 10, 7, -0.3, 0, Math.PI * 2);
    ctx.fill();

    // Eye.
    ctx.fillStyle = theme.white;
    ctx.beginPath();
    ctx.arc(7, -6, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#1b1f2a";
    ctx.beginPath();
    ctx.arc(9, -6, 2.3, 0, Math.PI * 2);
    ctx.fill();

    // Beak.
    ctx.fillStyle = theme.beak;
    ctx.beginPath();
    ctx.moveTo(14, -1);
    ctx.lineTo(26, 3);
    ctx.lineTo(14, 7);
    ctx.closePath();
    ctx.fill();

    // Outline.
    ctx.strokeStyle = theme.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, bird.r, bird.r - 2, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  function draw() {
    drawBackground();

    // Pipes.
    for (const p of pipes) {
      const topH = p.topH;
      const botY = p.topH + p.gap;
      const botH = ground.y - botY;
      drawPipe(p.x, 0, p.w, topH, true);
      drawPipe(p.x, botY, p.w, botH, false);
    }

    drawGround();
    drawBird();

    // Start hint inside canvas when idle.
    if (!state.running && !state.dead) {
      ctx.fillStyle = "rgba(0,0,0,0.26)";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.font = "700 26px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial";
      ctx.textAlign = "center";
      ctx.fillText("Tap / Click / Space", W / 2, H / 2 - 6);
      ctx.font = "500 16px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial";
      ctx.fillStyle = "rgba(255,255,255,0.86)";
      ctx.fillText("to flap and avoid pipes", W / 2, H / 2 + 22);
      ctx.textAlign = "start";
    }
  }

  function frame(t) {
    const dt = state.lastT ? Math.min(0.032, (t - state.lastT) / 1000) : 0;
    state.lastT = t;

    update(dt);

    // Small screenshake on death.
    if (state.shakeT > 0) {
      state.shakeT = Math.max(0, state.shakeT - dt);
      const mag = 5 * (state.shakeT / 0.24);
      const ox = (Math.random() * 2 - 1) * mag;
      const oy = (Math.random() * 2 - 1) * mag;
      ctx.save();
      ctx.translate(ox, oy);
      draw();
      ctx.restore();
    } else {
      draw();
    }

    requestAnimationFrame(frame);
  }

  // Input.
  window.addEventListener("keydown", (e) => {
    if (e.code === "Space") {
      e.preventDefault();
      flap();
    }
    if (e.code === "KeyR") reset(false);
  });

  canvas.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    flap();
  });
  canvas.addEventListener("touchstart", (e) => {
    e.preventDefault();
    flap();
  }, { passive: false });

  // Keep canvas crisp if user zoom changes (rare, but safe).
  window.addEventListener("resize", () => {
    // No-op: we intentionally keep a fixed internal resolution for stable physics.
  });

  reset(false);
  requestAnimationFrame(frame);
})();

