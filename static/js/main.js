/* T4CT project page. Zero external dependencies. All numbers match the paper and supplementary tables. */
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  // SVG colours as CSS variables, so drawings follow the light or dark theme
  const OURS = "var(--ours)", OURS_INK = "var(--ours-ink)", INK = "var(--ink)", RULE = "var(--rule)", BASE = "var(--base)", MUTED = "var(--chart-muted)";
  const pi = s => s.replace(/π0\.5/g, "π<sub>0.5</sub>");
  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const query = new URLSearchParams(location.search);
  // Scroll reactions run only when the page may move: not with less motion, not with ?auto=0
  const moveOK = !reduce && query.get("auto") !== "0" && "IntersectionObserver" in window;
  if (moveOK) document.documentElement.classList.add("motion");
  // fn runs once, the first time el is in view (at once when the page may not move)
  function onFirstView(el, fn, th = 0.25) {
    if (!el) return;
    if (!moveOK) { fn(); return; }
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); fn(); } }, { threshold: th });
    io.observe(el);
  }

  /* ---------- Keep hyphenated method names whole ---------- */
  const NW = /([Mm]emory-conditioned FM|[A-Za-zμπ0-9.]+(?:[-–][A-Za-z0-9]+)+)/g;
  function nowrap(root) {
    if (!root) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: n => (n.parentElement && n.parentElement.closest("script,style,pre,.nw,canvas,svg,button,select,option")) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
    });
    const nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(n => {
      const t = n.nodeValue; NW.lastIndex = 0;
      if (!NW.test(t)) return;
      NW.lastIndex = 0;
      const frag = document.createDocumentFragment(); let last = 0, m;
      while ((m = NW.exec(t))) {
        if (m.index > last) frag.appendChild(document.createTextNode(t.slice(last, m.index)));
        const s = document.createElement("span"); s.className = "nw"; s.textContent = m[0]; frag.appendChild(s);
        last = m.index + m[0].length;
      }
      if (last < t.length) frag.appendChild(document.createTextNode(t.slice(last)));
      n.parentNode.replaceChild(frag, n);
    });
  }

  /* ---------- Night mode: the system setting unless the visitor chose with the switch ---------- */
  const themeButton = $("#theme-toggle");
  if (themeButton) {
    const root = document.documentElement, themeMeta = $('meta[name="theme-color"]');
    const systemDark = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : { matches: false };
    const theme = () => root.dataset.theme || (systemDark.matches ? "dark" : "light");
    const syncTheme = () => {
      const dark = theme() === "dark";
      themeButton.setAttribute("aria-pressed", String(dark));
      themeButton.title = dark ? "Switch to light mode" : "Switch to dark mode";
      if (themeMeta) themeMeta.content = getComputedStyle(root).getPropertyValue("--bg").trim() || (dark ? "#0f1115" : "#ffffff");
    };
    themeButton.addEventListener("click", () => {
      const next = theme() === "dark" ? "light" : "dark";
      root.dataset.theme = next;
      try { localStorage.setItem("t4ct-theme", next); } catch (e) { /* private window: the choice lasts for this visit */ }
      syncTheme();
    });
    if (systemDark.addEventListener) systemDark.addEventListener("change", syncTheme);
    syncTheme();
  }

  /* ---------- Scroll progress hairline & active nav ---------- */
  const scrollBar = $("#scroll-bar"), navBar = $(".nav");
  if (scrollBar) {
    const updateScroll = () => {
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const pct = Math.min(100, Math.max(0, (window.scrollY / max) * 100));
      scrollBar.style.width = pct.toFixed(1) + "%";
      navBar && navBar.classList.toggle("scrolled", window.scrollY > 8);
    };
    window.addEventListener("scroll", updateScroll, { passive: true });
    updateScroll();
  }

  const navLinks = $$(".nav nav a");
  const sections = navLinks.map(a => $(a.getAttribute("href"))).filter(Boolean);
  if ("IntersectionObserver" in window) {
    const seen = new Map();
    let last = null;
    const io = new IntersectionObserver(es => {
      es.forEach(e => seen.set(e.target.id, e.isIntersecting ? e.intersectionRect.height : 0));
      let best = null, bestH = 0;
      sections.forEach(s => { const h = seen.get(s.id) || 0; if (h > bestH) { bestH = h; best = s.id; } });
      if (!best || best === last) return;
      last = best;
      navLinks.forEach(a => a.classList.toggle("active", a.getAttribute("href") === "#" + best));
      const act = $(".nav nav a.active");
      if (act) {
        const row = act.parentElement;
        row.scrollTo({ left: Math.max(0, act.offsetLeft - row.offsetLeft - 16), behavior: reduce ? "auto" : "smooth" });
      }
    }, { threshold: [0, .1, .2, .35, .5, .65, .8, 1], rootMargin: "-76px 0px -22% 0px" });
    sections.forEach(s => io.observe(s));
  }

  /* ---------- Overview video: the browser's own controls, chapters, silent start ---------- */
  /* The video starts by itself without sound when it comes into view and waits when it is out of view. "Play with
     sound" starts it again from the beginning with sound. Captions are off until the visitor turns them on (the CC
     button, or the captions entry of the browser's own controls). Nothing starts by itself for visitors who asked
     for less motion or less data, or with ?auto=0. */
  const mmss = t => { t = Math.max(0, Math.floor(t || 0)); return Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0"); };
  const mv = $("#main-video"), mp = $("#main-play"), ms = $("#main-sound"), cc = $("#main-cc");
  const chaps = $$("#chapter-strip .chap");
  const chapTimes = chaps.map(c => Number(c.dataset.t));

  if (mv) {
    const saveData = !!(navigator.connection && navigator.connection.saveData);
    // Since 2026-12-16 the real-robot highlights above are what plays by itself; the overview waits for a click.
    // data-silent-start="1" on the video brings the silent start back.
    const silentStart = mv.dataset.silentStart === "1" && !reduce && !saveData && query.get("auto") !== "0";
    let mode = "idle";              // idle: not started; silent: playing by itself without sound; user: the visitor chose
    let waiting = false, stoppedByVisitor = false;
    const track = mv.textTracks && mv.textTracks[0];
    const box = mv.closest(".videobox");
    const syncCaptions = () => { if (cc && track) cc.setAttribute("aria-pressed", String(track.mode === "showing")); };
    if (track) track.mode = "hidden";
    if (cc) {
      if (!track) cc.hidden = true;
      cc.addEventListener("click", () => { track.mode = track.mode === "showing" ? "hidden" : "showing"; syncCaptions(); });
    }
    if (mv.textTracks && mv.textTracks.addEventListener) mv.textTracks.addEventListener("change", syncCaptions);
    // the CC button shows like the controls do: while the pointer moves over the video, while it is paused, and
    // while it plays by itself without sound
    let uiTimer = 0;
    const wake = () => {
      if (!box) return;
      box.classList.add("ui");
      clearTimeout(uiTimer);
      uiTimer = setTimeout(() => box.classList.remove("ui"), 2800);
    };
    if (box) ["pointermove", "pointerdown", "focusin"].forEach(ev => box.addEventListener(ev, wake));
    const playMain = () => { const p = mv.play(); if (p && p.catch) p.catch(() => {}); };
    const show = () => {
      if (mp) mp.hidden = mode !== "idle";
      if (ms) ms.hidden = mode !== "silent";
      if (box) { box.classList.toggle("silent", mode === "silent"); box.classList.toggle("paused", mv.paused); }
    };
    const withSound = seekTo => {
      const first = mode !== "user";
      mode = "user";
      if (first) mv.muted = false;
      if (seekTo !== null && seekTo !== undefined) mv.currentTime = seekTo;
      show();
      playMain();
    };
    const syncChapters = () => {
      const cur = mv.currentTime || 0;
      let active = 0;
      for (let i = 0; i < chapTimes.length; i++) if (cur + 0.35 >= chapTimes[i]) active = i;
      chaps.forEach((c, i) => c.classList.toggle("active", i === active));
    };

    if (mp) mp.addEventListener("click", () => withSound(mv.ended ? 0 : null));
    if (ms) ms.addEventListener("click", () => withSound(0));
    chaps.forEach(btn => btn.addEventListener("click", () => { withSound(Number(btn.dataset.t)); syncChapters(); }));
    ["timeupdate", "seeked", "loadedmetadata"].forEach(ev => mv.addEventListener(ev, syncChapters));

    // the visitor used the controls of the video itself
    mv.addEventListener("volumechange", () => {
      if (mode === "silent" && !mv.muted) { mode = "user"; show(); }
    });
    mv.addEventListener("play", () => {
      if (mode === "idle") mode = "user";
      stoppedByVisitor = false;
      show();
    });
    mv.addEventListener("pause", () => {
      if (mode === "silent" && !waiting && !mv.ended) stoppedByVisitor = true;
      show();
    });
    mv.addEventListener("ended", () => { mode = "idle"; show(); });

    if (silentStart && "IntersectionObserver" in window) {
      new IntersectionObserver(entries => entries.forEach(entry => {
        if (entry.isIntersecting) {
          if (mode === "idle" && !mv.ended && mv.currentTime === 0) {
            mv.muted = true;
            mode = "silent";
            show();
            const p = mv.play();
            if (p && p.catch) p.catch(() => { mode = "idle"; mv.muted = false; show(); });
          } else if (mode === "silent" && mv.paused && !stoppedByVisitor) {
            playMain();
          }
        } else if (mode === "silent" && !mv.paused) {
          waiting = true;
          mv.pause();
          setTimeout(() => { waiting = false; }, 0);
        }
      }), { threshold: .5 }).observe(mv);
    }
    show();
    syncCaptions();
    syncChapters();
  }

  /* ---------- Real-robot highlights: the first video on the page ---------- */
  /* It plays by itself without sound, in a loop, while it is in view, and waits while the overview video plays.
     "Play with sound" starts it once from the beginning with sound and the browser's own controls; when that ends it
     goes back to the silent loop. A click on the silent video pauses or resumes it. Nothing starts by itself for
     visitors who asked for less motion or less data, or with ?auto=0: they get the play button. */
  const rv = $("#reel-video"), rp = $("#reel-play"), rs = $("#reel-sound");
  if (rv && rp && rs) {
    const box = rv.closest(".videobox");
    const saveData = !!(navigator.connection && navigator.connection.saveData);
    const auto = !reduce && !saveData && query.get("auto") !== "0" && "IntersectionObserver" in window;
    let mode = "idle";              // idle: waits for the play button; silent: the loop without sound; user: with sound
    let inView = false, stopped = false;
    const show = () => {
      rp.hidden = mode !== "idle";
      rs.hidden = mode !== "silent";
      rv.controls = mode === "user";
      if (box) box.classList.toggle("silent", mode === "silent");
    };
    const start = () => {
      const p = rv.play();
      if (p && p.catch) p.catch(() => { if (mode === "silent") { mode = "idle"; rv.loop = false; show(); } });
    };
    const overviewPlaying = () => !!mv && !mv.paused && !mv.ended;
    const silent = () => {
      mode = "silent"; rv.muted = true; rv.loop = true;
      show();
      if (inView && !stopped && !overviewPlaying()) start();
    };
    const withSound = () => {
      mode = "user"; rv.loop = false; rv.muted = false; rv.currentTime = 0;
      show();
      if (overviewPlaying()) mv.pause();
      start();
    };
    rp.addEventListener("click", withSound);
    rs.addEventListener("click", withSound);
    rv.addEventListener("click", () => {
      if (mode === "idle") withSound();
      else if (mode === "silent") {
        if (rv.paused) { stopped = false; start(); } else { stopped = true; rv.pause(); }
      }
    });
    rv.addEventListener("ended", () => {
      stopped = false;
      if (auto) silent(); else { mode = "idle"; show(); }
    });
    if (mv) {
      mv.addEventListener("play", () => { if (!rv.paused) rv.pause(); });
      ["pause", "ended"].forEach(ev => mv.addEventListener(ev, () => {
        if (mode === "silent" && inView && !stopped && rv.paused) start();
      }));
    }
    if (auto) {
      new IntersectionObserver(entries => entries.forEach(entry => {
        inView = entry.isIntersecting;
        if (mode !== "silent") return;
        if (!inView) rv.pause();
        else if (!stopped && !overviewPlaying() && rv.paused) start();
      }), { threshold: .35 }).observe(rv);
      silent();
    } else {
      rv.muted = false;
      show();
    }
  }

  /* ---------- Three moments from the real-robot Recall trial ---------- */
  const recall = $("#recall-film");
  if (recall) {
    const still = $("img", recall);
    const clip = $("video", recall);
    const moments = $$(".recall-steps [data-frame]");
    const selectMoment = selected => {
      moments.forEach(button => button.setAttribute("aria-pressed", String(button === selected)));
    };
    const showMoment = button => {
      clip.pause();
      clip.hidden = true;
      still.alt = button.dataset.alt;
      still.src = `static/img/recall-${button.dataset.frame}.jpg`;
      still.hidden = false;
      still.classList.remove("swap"); void still.offsetWidth; still.classList.add("swap");
      selectMoment(button);
    };
    moments.forEach(button => { new Image().src = `static/img/recall-${button.dataset.frame}.jpg`; });

    /* The moments play in order by themselves while the figure is in view. A click holds the chosen moment for a
       while, and a pointer resting on the list waits. */
    const HOLD = { shown: 2600, hidden: 2600, picked: 4200 };
    const autoAllowed = !reduce && query.get("auto") !== "0";
    let autoTimer = 0, resumeTimer = 0, inView = false, resting = false, held = false, started = false;
    const pressed = () => moments.find(button => button.getAttribute("aria-pressed") === "true");
    const stopTiming = () => {
      clearTimeout(autoTimer);
      moments.forEach(button => button.classList.remove("timing"));
    };
    const schedule = () => {
      stopTiming();
      if (!autoAllowed || !inView || resting || held || !clip.hidden) return;
      const current = pressed() || moments[moments.length - 1];
      const hold = HOLD[current.dataset.frame] || 2600;
      current.style.setProperty("--hold", hold + "ms");
      void current.offsetWidth;
      current.classList.add("timing");
      autoTimer = setTimeout(() => {
        showMoment(moments[(moments.indexOf(current) + 1) % moments.length]);
        schedule();
      }, hold);
    };
    const holdFor = ms => {
      held = true;
      clearTimeout(resumeTimer);
      stopTiming();
      if (ms) resumeTimer = setTimeout(() => { held = false; schedule(); }, ms);
    };
    moments.forEach(button => button.addEventListener("click", () => {
      showMoment(button);
      holdFor(9000);
    }));
    const steps = $(".recall-steps");
    if (steps) {
      steps.addEventListener("pointerenter", event => { if (event.pointerType === "mouse") { resting = true; stopTiming(); } });
      steps.addEventListener("pointerleave", () => { resting = false; schedule(); });
    }
    $(".recall-play", recall).addEventListener("click", event => {
      event.preventDefault();
      holdFor(0);
      if (clip.hidden) clip.currentTime = 0;
      still.hidden = true;
      clip.hidden = false;
      selectMoment(null);
      clip.focus();
      clip.play().catch(() => {});
    });
    clip.addEventListener("ended", () => {
      showMoment(moments[moments.length - 1]);
      held = false;
      schedule();
    });
    if (autoAllowed && "IntersectionObserver" in window) {
      new IntersectionObserver(entries => entries.forEach(entry => {
        inView = entry.isIntersecting;
        if (inView && !started) { started = true; if (!held && clip.hidden) showMoment(moments[0]); }
        schedule();
      }), { threshold: .45 }).observe(recall);
    }
  }

  /* ---------- Muted loops play only while visible ---------- */
  const play = v => { if (reduce) return; const p = v.play(); if (p && p.catch) p.catch(() => {}); };
  if ("IntersectionObserver" in window) {
    const vio = new IntersectionObserver(es => es.forEach(e => {
      const v = e.target; v._inView = e.isIntersecting;
      if (e.isIntersecting) { if (!v._userPaused) play(v); } else v.pause();
    }), { threshold: .25 });
    $$("video[muted][loop]").forEach(v => { if (reduce) v.removeAttribute("autoplay"); vio.observe(v); });
  }

  /* ---------- Control row under looping comparison / OOD / failure clips ---------- */
  $$("video.ctl").forEach(v => {
    const row = document.createElement("div"); row.className = "vctl";
    row.innerHTML = '<button type="button" class="pp">Play</button><input type="range" min="0" max="1000" value="0" step="1" aria-label="Position in the clip">' +
      '<span class="time">0:00 / 0:00</span><button type="button" class="fs">Full screen</button>';
    v.insertAdjacentElement("afterend", row);
    const pp = $(".pp", row), rng = $("input", row), tm = $(".time", row), fs = $(".fs", row);
    const toggle = () => {
      if (v.paused) { v._userPaused = false; const p = v.play(); if (p && p.catch) p.catch(() => {}); }
      else { v._userPaused = true; v.pause(); }
    };
    const sync = () => {
      pp.textContent = v.paused ? "Play" : "Pause";
      const d = v.duration || 0;
      if (!rng._drag) rng.value = d ? Math.round(1000 * v.currentTime / d) : 0;
      tm.textContent = mmss(v.currentTime) + " / " + mmss(d);
    };
    pp.addEventListener("click", toggle); v.addEventListener("click", toggle);
    ["play", "pause", "timeupdate", "loadedmetadata", "emptied"].forEach(e => v.addEventListener(e, sync));
    rng.addEventListener("input", () => { rng._drag = true; if (v.duration) v.currentTime = v.duration * rng.value / 1000; });
    rng.addEventListener("change", () => { rng._drag = false; });
    fs.addEventListener("click", () => {
      if (v.requestFullscreen) v.requestFullscreen(); else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen();
    });
    document.addEventListener("fullscreenchange", () => { v.controls = document.fullscreenElement === v; });
    sync();
  });

  /* ---------- Segmented control helper ---------- */
  function seg(root, onPick) {
    const btns = $$("button", root);
    btns.forEach((b, i) => {
      b.addEventListener("click", () => pick(b));
      b.addEventListener("keydown", e => {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        e.preventDefault();
        const n = btns[(i + (e.key === "ArrowRight" ? 1 : btns.length - 1)) % btns.length];
        n.focus(); pick(n);
      });
    });
    function pick(b) {
      btns.forEach(x => { x.setAttribute("aria-selected", x === b ? "true" : "false"); x.tabIndex = x === b ? 0 : -1; });
      onPick(b);
    }
    const cur = btns.find(b => b.getAttribute("aria-selected") === "true") || btns[0];
    btns.forEach(x => x.tabIndex = x === cur ? 0 : -1);
    return pick;
  }

  /* ================= Flow-time & frame Explorer ================= */
  const D = window.T4CT_SHORTCUT;
  const SLOT = ["#8E3E8C", "#2E5CB8", "#368A47", "#C89520", "#C83B32"];
  if (D && $("#shortcut")) {
    const stops = D.stops.slice().sort((a, b) => b - a);
    const rows = D.gain_rows, taus = D.gain_taus, VMAX = 0.18;
    const sc = $("#scatter"), gm = $("#gainmap"), grid = $("#gain-points");
    const plot = grid.parentElement;
    const xTicks = $(".gain-x-ticks"), yTicks = $(".gain-y-ticks");
    const presetBtns = $$(".ex-presets button");
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const cameras = [
      { view: $("#obs-top"), name: "top", label: "Top" },
      { view: $("#obs-wrist"), name: "wrist", label: "Wrist" }
    ];
    cameras.forEach(camera => {
      camera.active = $("img", camera.view);
      camera.stills = rows.map((_, frame) => {
        if (frame === 0) return camera.active;
        const still = new Image(512, 512);
        still.alt = `${camera.label} camera view at frame ${frame}`;
        still.setAttribute("aria-hidden", "true");
        still.src = `static/img/rc5/${camera.name}_${frame}.jpg`;
        camera.view.appendChild(still);
        return still;
      });
    });

    function fit(canvas) {
      const { width: W, height: H } = canvas.getBoundingClientRect();
      const w = Math.round(W * dpr), h = Math.round(H * dpr);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      const x = canvas.getContext("2d");
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
      x.clearRect(0, 0, W, H);
      return { x, W, H };
    }

    function drawScatter(points) {
      if (!points || !points.length) return;
      const { x, W, H } = fit(sc);
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (let i = 0; i < points.length; i++) {
        const px = points[i][0], py = points[i][1];
        if (px < minX) minX = px; if (px > maxX) maxX = px;
        if (py < minY) minY = py; if (py > maxY) maxY = py;
      }
      const pad = 10;
      const spanX = Math.max(0.55, maxX - minX);
      const spanY = Math.max(0.55, maxY - minY);
      const midX = (minX + maxX) / 2, midY = (minY + maxY) / 2;
      const s = Math.min((W - 2 * pad) / spanX, (H - 2 * pad) / spanY);
      const cx = W / 2, cy = H / 2;
      const radius = W < 320 ? 2.7 : 3.2;

      x.globalAlpha = .84;
      points.forEach(([px, py], i) => {
        x.beginPath();
        x.arc(cx + (px - midX) * s, cy - (py - midY) * s, radius, 0, Math.PI * 2);
        x.fillStyle = SLOT[D.slots[i]];
        x.fill();
      });
      x.globalAlpha = 1;
    }

    let visiblePoints, scatterAnimation;
    function showScatter(points) {
      cancelAnimationFrame(scatterAnimation);
      if (!visiblePoints || motion.matches) {
        visiblePoints = points;
        drawScatter(points);
        return;
      }
      const previous = visiblePoints, start = performance.now();
      const render = now => {
        const time = motion.matches ? 1 : Math.max(0, Math.min(1, (now - start) / 180));
        const progress = 1 - (1 - time) ** 3;
        visiblePoints = time === 1 ? points : previous.map(([px, py], i) => [
          px + (points[i][0] - px) * progress,
          py + (points[i][1] - py) * progress
        ]);
        drawScatter(visiblePoints);
        if (time < 1) scatterAnimation = requestAnimationFrame(render);
      };
      scatterAnimation = requestAnimationFrame(render);
    }

    const ramp = [[244, 247, 252], [159, 191, 232], [28, 36, 82]];
    function rampColor(value) {
      const t = Math.min(1, Math.max(0, value / VMAX));
      const u = t < .45 ? t / .45 : (t - .45) / .55;
      const [a, b] = t < .45 ? ramp.slice(0, 2) : ramp.slice(1);
      return `rgb(${a.map((c, i) => Math.round(c + (b[i] - c) * u)).join(",")})`;
    }

    function drawGain() {
      const { x, W, H } = fit(gm);
      const height = H / rows.length;
      const edges = [0, ...taus.slice(1).map((tau, i) => (taus[i] + tau) / 2), 1];
      rows.forEach((row, k) => {
        row.forEach((gain, i) => {
          const left = (1 - edges[i + 1]) * W;
          x.fillStyle = rampColor(gain);
          x.fillRect(left, k * height, (edges[i + 1] - edges[i]) * W + .6, height + .6);
        });
      });
    }

    const gainIndices = stops.map(tau => taus.indexOf(tau));
    const gainText = gain => gain < 0.0005 ? "below 0.001" : gain.toFixed(3);
    const percent = value => Math.round(100 * value) + "%";
    const addTick = (parent, value) => {
      const tick = document.createElement("span");
      tick.textContent = value;
      parent.appendChild(tick);
    };
    stops.forEach(tau => addTick(xTicks, tau));
    const cells = rows.map((row, frame) => {
      addTick(yTicks, frame);
      const line = document.createElement("div");
      line.setAttribute("role", "row");
      grid.appendChild(line);
      return stops.map((tau, col) => {
        const point = document.createElement("button");
        point.type = "button";
        point.className = "gain-cell";
        point.tabIndex = -1;
        point.setAttribute("role", "gridcell");
        point.setAttribute("aria-selected", "false");
        point.setAttribute("aria-label", `Flow time ${tau}, frame ${frame}, gain ${gainText(row[gainIndices[col]])}`);
        point.addEventListener("click", event => {
          if (event.detail === 0) select(col, frame);
        });
        line.appendChild(point);
        return point;
      });
    });
    $("#gain-max").textContent = String(VMAX);

    let column = -1, frame = -1, activePointer = null;
    function mark(x, y) {
      plot.style.setProperty("--gain-x", `${100 * x}%`);
      plot.style.setProperty("--gain-y", `${100 * y}%`);
    }
    function markSelection() {
      mark((column + .5) / stops.length, (frame + .5) / rows.length);
    }
    function revealFrame(nextFrame) {
      cameras.forEach(camera => {
        const next = camera.stills[nextFrame];
        const reveal = () => {
          if (frame !== nextFrame || camera.active === next) return;
          camera.active.setAttribute("aria-hidden", "true");
          next.removeAttribute("aria-hidden");
          camera.active = next;
        };
        if (next.complete && next.naturalWidth) reveal();
        else next.decode().then(reveal, () => {});
      });
    }

    function select(nextColumn, nextFrame) {
      if (column === nextColumn && frame === nextFrame) return;
      const previous = cells[frame]?.[column];
      if (previous) {
        previous.tabIndex = -1;
        previous.setAttribute("aria-selected", "false");
      }
      const frameChanged = frame !== nextFrame;
      column = nextColumn;
      frame = nextFrame;
      const point = cells[frame][column], tau = stops[column];
      point.tabIndex = 0;
      point.setAttribute("aria-selected", "true");
      if (activePointer === null) markSelection();
      plot.classList.toggle("hint-left", column >= stops.length - 2);

      const accPct = percent(D.frames[frame].acc[tau]);
      $("#gain-value").value = gainText(rows[frame][gainIndices[column]]);
      $("#gain-here").textContent = `Flow time ${tau}, frame ${frame}`;
      $("#acc-val").textContent = accPct;
      if ($("#acc-bar")) $("#acc-bar").style.width = accPct;
      $("#tau-note").textContent = `Flow time ${tau}, frame ${frame}.`;

      if (frameChanged) {
        const pPct = percent(D.probe[frame]);
        $("#probe-val").textContent = pPct;
        if ($("#probe-bar")) $("#probe-bar").style.width = pPct;
        const AFTER = ["", "One frame", "Two frames", "Three frames", "Four frames", "Five frames", "Six frames"];
        $("#frame-note").textContent = frame === 0 ? "Frame 0, when the cubes appear." : AFTER[frame] + " after the cubes appear.";
        revealFrame(frame);
      }
      presetBtns.forEach(b => {
        b.classList.toggle("on", Number(b.dataset.col) === column && Number(b.dataset.frame) === frame);
      });
      showScatter(D.frames[frame].emb[tau]);
    }

    presetBtns.forEach(b => b.addEventListener("click", () => {
      takeOver();
      select(Number(b.dataset.col), Number(b.dataset.frame));
    }));

    const clamp = (value, max) => Math.min(max, Math.max(0, value));
    function selectAtPointer(event) {
      const { left, top, width, height } = grid.getBoundingClientRect();
      const x = (event.clientX - left) / width, y = (event.clientY - top) / height;
      mark(clamp(x, 1), clamp(y, 1));
      select(clamp(Math.floor(x * stops.length), stops.length - 1),
             clamp(Math.floor(y * rows.length), rows.length - 1));
    }
    function finishPointer() {
      activePointer = null;
      plot.classList.remove("dragging");
      markSelection();
    }
    grid.addEventListener("pointerdown", event => {
      if (activePointer !== null || event.button !== 0) return;
      event.preventDefault();
      takeOver();
      activePointer = event.pointerId;
      plot.classList.add("dragging");
      selectAtPointer(event);
      cells[frame][column].focus({ preventScroll: true });
    });
    window.addEventListener("pointermove", event => {
      if (event.pointerId === activePointer) selectAtPointer(event);
    });
    window.addEventListener("pointerup", event => {
      if (event.pointerId === activePointer) {
        selectAtPointer(event);
        finishPointer();
        cells[frame][column].focus({ preventScroll: true });
      }
    });
    window.addEventListener("pointercancel", event => {
      if (event.pointerId === activePointer) finishPointer();
    });
    window.addEventListener("blur", () => {
      if (activePointer !== null) finishPointer();
    });

    const offsets = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    grid.addEventListener("keydown", event => {
      const step = offsets[event.key];
      if (!step) return;
      event.preventDefault();
      takeOver();
      select(clamp(column + step[0], stops.length - 1), clamp(frame + step[1], rows.length - 1));
      cells[frame][column].focus({ preventScroll: true });
    });

    function queryIndex(key, length, fallback) {
      const value = query.get(key);
      const index = Number(value);
      return value && Number.isInteger(index) && index >= 0 && index < length ? index : fallback;
    }
    select(queryIndex("tau", stops.length, 2), queryIndex("frame", rows.length, 0));

    /* The point visits a few cells by itself: along the first frame from high to low noise, then down in time.
       It waits while a pointer is over the map, and a click, drag or key hands it over for a while. */
    const TOUR = [[2, 0], [1, 0], [0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [3, 1], [2, 2], [2, 4], [2, 2]];
    const tourAllowed = !motion.matches && query.get("auto") !== "0" && !query.get("tau") && !query.get("frame");
    let tourAt = 0, tourSeen = false, tourOver = false, tourHeld = false, tourResume = 0;
    function takeOver() {
      plot.classList.remove("touring");
      plot.classList.add("touched");
      tourHeld = true;
      clearTimeout(tourResume);
      tourResume = setTimeout(() => { tourHeld = false; }, 20000);
    }
    if (tourAllowed) {
      plot.classList.add("inviting");
      const mapPanel = plot.closest(".map-panel") || plot;
      mapPanel.addEventListener("pointerenter", event => { if (event.pointerType === "mouse") tourOver = true; });
      mapPanel.addEventListener("pointerleave", () => { tourOver = false; });
      if ("IntersectionObserver" in window) {
        new IntersectionObserver(entries => entries.forEach(entry => { tourSeen = entry.isIntersecting; }),
          { threshold: .5 }).observe(plot);
      }
      setInterval(() => {
        if (!tourSeen || tourOver || tourHeld || activePointer !== null || document.hidden) return;
        tourAt = (tourAt + 1) % TOUR.length;
        plot.classList.add("touring");
        select(TOUR[tourAt][0], TOUR[tourAt][1]);
      }, 2600);
    }
    function renderCanvases() {
      drawGain();
      drawScatter(visiblePoints);
    }
    renderCanvases();
    if ("ResizeObserver" in window) {
      const resize = new ResizeObserver(renderCanvases);
      resize.observe(gm);
      resize.observe(sc);
    }
    if (document.fonts) document.fonts.ready.then(renderCanvases);
  }

  /* ================= Simulation Benchmark Bars ================= */
  const MIKASA = {
    cols: ["Avg.", "RC5", "RSC", "SGP", "TIB", "IM"], dec: 1, tags: true,
    rows: [
      ["OpenVLA-OFT", "reg.", [41.8, 4, 3, 83, 83, 36]],
      ["DT", "reg.", [27.8, 7, 6, 62, 8, 56]],
      ["RATE", "reg.", [34.6, 13, 8, 78, 42, 32]],
      ["ELMUR", "reg.", [53.4, 19, 19, 87, 78, 64]],
      ["μVLA", "reg.", [84.0, 93, 86, 95, 99, 47]],
      ["π0.5\u00a0†", "flow", [36.4, 10, 14, 26, 88, 44]],
      ["π0.5 + MemoryVLA\u00a0†", "flow", [47.4, 19, 6, 74, 92, 46]],
      ["π0.5 + μVLA\u00a0†", "flow", [43.6, 24, 16, 55, 84, 39]],
      ["MemBodied\u00a0†", "flow", [51.4, 23, 13, 79, 92, 50]],
      ["T4CT (ours)", "flow", [85.6, 96, 84, 98, 98, 52], true],
    ],
    foot: "Tasks: RememberColor5 (RC5), RememberShapeAndColor3x3 (RSC), ShellGamePush (SGP), TakeItBack (TIB), InterceptMedium (IM). " +
      "<span class=\"tag-note\">The second column gives the action head, regression (reg.) or flow matching (flow). </span>" +
      "† trained by us from the same π0.5 checkpoint, on the same demonstrations, and for the same number of steps as T4CT. " +
      "Other rows are published results.",
  };
  const RMB = {
    cols: ["Avg.", "M(1)", "M(n)", "Observe", "Put back", "Rearrange", "Swap", "Swap T", "Battery", "Ranking", "Cover", "Press"], dec: 3, tags: false,
    rows: [
      ["π0.5", "", [10.4, 14.4, 5.5, 9, 11, 13, 24, 15, 16, 6, 0, 0]],
      ["X-VLA", "", [9.8, 11.8, 7.2, 9, 18, 13, 16, 3, 26, 1, 2, 0]],
      ["Mem-0", "", [42.0, 52.8, 28.5, 4, 90, 89, 67, 14, 28, 18, 68, 0]],
      ["MemER", "", [8.7, 9.0, 8.2, 7, 0, 17, 14, 7, 27, 0, 6, 0]],
      ["MemoryVLA (OpenVLA)", "", [19.4, 19.6, 19.2, 0, 50, 22, 17, 9, 25, 12, 40, 0]],
      ["MemoryVLA (QwenOFT)", "", [41.8, 44.2, 38.8, 2, 81, 53, 76, 9, 33, 53, 69, 0]],
      ["EventVLA", "", [67.9, 79.0, 54.0, 21, 95, 96, 96, 87, 35, 81, 97, 3]],
      ["ChainVLA", "", [null, 62.8, null, 11, 96, 93, 74, 40, null, null, null, null]],
      ["ReCAT", "", [62.4, 72.8, 49.5, 4, 100, 96, 100, 64, 43, 99, 50, 6]],
      ["MemBodied", "", [null, null, null, null, 38, 94, 50, null, 38, 20, null, null]],
      ["DRAM", "", [57.8, 64.0, 50.0, 15, 65, 95, 100, 45, 65, 45, 70, 20]],
      ["T4CT (ours)", "", [78.4, 81.6, 74.5, 30, 100, 100, 96, 82, 62, 82, 84, 70], true],
    ],
    foot: "M(1): Observe, Put back, Rearrange, Swap, Swap T. M(n): Battery, Ranking, Cover, Press. Baseline numbers are published results. " +
      "\"Not reported\" marks a value that the original paper does not give.",
  };
  const benches = { mikasa: MIKASA, rmbench: RMB };
  let bench = "mikasa", col = 0, benchSeen = !moveOK;

  function renderBars() {
    const B = benches[bench], box = $("#bench-bars");
    const rows = B.rows.map(r => ({ name: r[0], tag: r[1], v: r[2][col], ours: !!r[3] }));
    rows.sort((a, b) => (b.v == null ? -1 : b.v) - (a.v == null ? -1 : a.v));
    box.innerHTML = ""; box.classList.toggle("no-tag", !B.tags);
    const lines = [0, 25, 50, 75, 100].map(g => `<i class="grid-line" style="left:${g}%"></i>`).join("");
    rows.forEach(r => {
      const el = document.createElement("div");
      el.className = "bar-row" + (r.ours ? " ours" : "") + (r.v == null ? " na" : "");
      el.innerHTML = `<div class="name">${pi(r.name)}</div><span class="tag">${r.tag}</span>` +
        `<div class="track">${lines}${r.v == null ? "" : `<div class="fill" style="width:0%"></div>`}</div>` +
        `<div class="val">${r.v == null ? "–" : (col < B.dec ? r.v.toFixed(1) : r.v)}</div>`;
      box.appendChild(el);
      if (r.v != null) {
        const f = $(".fill", el); f.dataset.w = r.v;
        if (reduce) f.style.width = r.v + "%";
        else if (benchSeen) requestAnimationFrame(() => requestAnimationFrame(() => { f.style.width = r.v + "%"; }));
      }
    });
    const ax = document.createElement("div"); ax.className = "bar-row axis";
    ax.innerHTML = `<div class="name">success (%)</div><span class="tag"></span><div class="track">` +
      [0, 25, 50, 75, 100].map(g => `<span style="left:${g}%">${g}</span>`).join("") + `</div><div class="val"></div>`;
    box.appendChild(ax);
    $("#bench-foot").innerHTML = pi(B.foot); nowrap($("#bench-foot"));
  }
  function renderCols() {
    const B = benches[bench], box = $("#bench-cols");
    box.innerHTML = "";
    const show = bench === "mikasa" ? B.cols : B.cols.slice(0, 3);
    show.forEach((c, i) => {
      const b = document.createElement("button");
      b.setAttribute("role", "tab"); b.textContent = c; b.dataset.i = i;
      b.setAttribute("aria-selected", i === col ? "true" : "false");
      box.appendChild(b);
    });
    if (bench === "rmbench") {
      const sel = document.createElement("select");
      sel.className = "task-select"; sel.setAttribute("aria-label", "Single task");
      sel.innerHTML = `<option value="">Single task…</option>` + B.cols.slice(3).map((c, i) => `<option value="${i + 3}">${c}</option>`).join("");
      if (col >= 3) sel.value = String(col);
      sel.addEventListener("change", () => {
        if (!sel.value) return;
        col = +sel.value; $$("button", box).forEach(x => x.setAttribute("aria-selected", "false")); renderBars();
      });
      box.appendChild(sel);
    }
    seg(box, b => { col = +b.dataset.i; const s = $("select", box); if (s) s.value = ""; renderBars(); });
  }
  if ($("#bench")) {
    const pickBench = seg($("#bench .seg"), b => { bench = b.dataset.bench; col = 0; renderCols(); renderBars(); });
    renderCols(); renderBars();
    const qb = query.get("bench");
    if (qb && benches[qb]) pickBench($(`#bench [data-bench="${qb}"]`));
    onFirstView($("#bench"), () => {
      if (benchSeen) return;
      benchSeen = true;
      $$("#bench-bars .fill").forEach((f, i) => { f.style.transitionDelay = i * 45 + "ms"; f.style.width = f.dataset.w + "%"; });
    });
  }

  /* ================= Flow-Step Chart (RMBench) ================= */
  const NFE = {
    x: [1, 2, 3, 5, 10],
    all: { ours: [37.8, 64.7, 66.7, 74.2, 78.4], gauss: [20.7, 27.1, 33.3, 33.8, 35.3], readout: 30.9 },
    m1: { ours: [48.8, 67.2, 73.2, 79.2, 81.6], gauss: [32.4, 35.6, 46.8, 44.8, 50.4], readout: 46.0 },
    mn: { ours: [24.0, 61.5, 58.5, 68.0, 74.5], gauss: [6.0, 16.5, 16.5, 20.0, 16.5], readout: 12.0 },
  };
  let nfeGroup = "all";
  function drawNfe(g) {
    const svg = $("#nfe-svg"); if (!svg) return;
    nfeGroup = g;
    const compact = window.innerWidth <= 720;
    const d = NFE[g], W = compact ? 340 : 520, H = compact ? 250 : 300, m = compact ? { l: 48, r: 12, t: 16, b: 42 } : { l: 46, r: 142, t: 18, b: 44 };
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    const X = i => m.l + (Math.log(NFE.x[i]) / Math.log(10)) * (W - m.l - m.r);
    const Y = v => m.t + (1 - v / 100) * (H - m.t - m.b);
    let s = "";
    [0, 25, 50, 75, 100].forEach(v => {
      s += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}" style="stroke:${RULE}"/>`;
      s += `<text x="${m.l - 8}" y="${Y(v) + 4}" text-anchor="end" font-size="12" style="fill:${INK}">${v}</text>`;
    });
    NFE.x.forEach((x, i) => { s += `<text x="${X(i)}" y="${H - m.b + 18}" text-anchor="middle" font-size="12" style="fill:${INK}">${x}</text>`; });
    s += `<text x="${(m.l + W - m.r) / 2}" y="${H - 6}" text-anchor="middle" font-size="12.5" style="fill:${INK}">flow steps</text>`;
    s += `<text transform="translate(13 ${(m.t + H - m.b) / 2}) rotate(-90)" text-anchor="middle" font-size="12.5" style="fill:${INK}">success (%)</text>`;
    const yr = Y(d.readout);
    s += `<line x1="${m.l}" x2="${W - m.r}" y1="${yr}" y2="${yr}" style="stroke:${INK}" stroke-width="1" stroke-dasharray="4 4"/>`;
    // Subtle 2-step vertical reference showing T4CT already ahead
    s += `<line x1="${X(1)}" x2="${X(1)}" y1="${Y(d.ours[1]) + 5}" y2="${Y(d.gauss[1]) - 5}" style="stroke:${OURS_INK}" stroke-width="1" stroke-dasharray="2.5 2.5" opacity="0.65"/>`;
    const path = arr => arr.map((v, i) => `${i ? "L" : "M"}${X(i)},${Y(v)}`).join("");
    s += `<path class="ln" pathLength="1" d="${path(d.gauss)}" fill="none" style="stroke:${MUTED}" stroke-width="1.7"/>`;
    d.gauss.forEach((v, i) => { s += `<circle class="pt" cx="${X(i)}" cy="${Y(v)}" r="3.8" style="--i:${i};fill:${BASE};stroke:${MUTED}" stroke-width="1.2"><title>Gaussian source, ${NFE.x[i]} steps: ${v}%</title></circle>`; });
    s += `<path class="ln" pathLength="1" d="${path(d.ours)}" fill="none" style="stroke:${OURS_INK}" stroke-width="2.1"/>`;
    d.ours.forEach((v, i) => { s += `<circle class="pt" cx="${X(i)}" cy="${Y(v)}" r="4.5" style="--i:${i};fill:${OURS};stroke:${INK}" stroke-width="1.2"><title>T4CT, ${NFE.x[i]} steps: ${v}%</title></circle>`; });
    const lx = W - m.r + 10, last = NFE.x.length - 1;
    const lab = (y, t, b, c) => `<text class="pt" x="${lx}" y="${y}" font-size="12.5" font-weight="${b ? 600 : 500}" style="--i:5;fill:${c}">${t}</text>`;
    let yo = Y(d.ours[last]) + 4, yg = Y(d.gauss[last]) + 4, yrl = yr + 4;
    if (Math.abs(yg - yrl) < 15) { if (yg < yrl) yrl = yg + 15; else yg = yrl + 15; }
    if (!compact) {
      s += lab(yo, `T4CT ${d.ours[last].toFixed(1)}`, true, OURS_INK);
      s += lab(yg, `Gaussian source ${d.gauss[last].toFixed(1)}`, false, INK);
      s += lab(yrl, `readout alone ${d.readout.toFixed(1)}`, false, INK);
    }
    svg.innerHTML = s;
    $("#nfe-legend").innerHTML = `<span><i class="o"></i><b>T4CT ${d.ours[last].toFixed(1)}</b></span>` +
      `<span><i></i>Gaussian source ${d.gauss[last].toFixed(1)}</span><span><i class="d"></i>readout alone ${d.readout.toFixed(1)}</span>`;
  }
  if ($("#nfe")) {
    seg($("#nfe .seg"), b => drawNfe(b.dataset.g)); drawNfe("all");
    onFirstView($("#nfe"), () => $("#nfe").classList.add("seen"), 0.4);
    let rz = null; window.addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => drawNfe(nfeGroup), 120); });
  }

  /* ================= Real Robot ================= */
  const REAL = [
    { task: "Restore the Layout", n: 24, chance: 100 / 12, chanceTxt: "1/12",
      desc: "Two cubes sit on two of four slots, are moved to the middle, and must go back.",
      v: [["π0.5", 1], ["MemBodied", 4], ["EventVLA", 18], ["T4CT", 23, true]] },
    { task: "Press by Hidden Digits", n: 18, chance: 100 / 9, chanceTxt: "1/9",
      desc: "Two digits from 1 to 3 are shown, then covered. Each arm presses its button that many times.",
      v: [["π0.5", 0], ["MemBodied", 1], ["EventVLA", 4], ["T4CT", 13, true]] },
    { task: "Recall the Hidden Color", n: 20, chance: 25, chanceTxt: "1/4",
      desc: "A cue cube is shown, then hidden under a cup. The arm picks its color among four rearranged cubes.",
      v: [["π0.5", 4], ["MemBodied", 5], ["EventVLA", 5], ["T4CT", 19, true]] },
  ];
  const rb = $("#realbars");
  if (rb) {
    REAL.forEach(t => {
      const d = document.createElement("div"); d.className = "rb-task";
      d.innerHTML = `<h4>${t.task}</h4><p class="desc">${t.desc}</p><div class="rb-rows"><p class="meta">${t.n} trials · chance ${t.chanceTxt}</p>` + t.v.map(([name, k, o]) => {
        const p = 100 * k / t.n;
        return `<div class="rb-row${o ? " ours" : ""}"><span>${pi(name)}</span><div class="track"><div class="fill" style="width:${moveOK ? 0 : p}%" data-w="${p}"></div>` +
          `<i class="chance" style="left:${t.chance}%"></i></div><span class="val" title="${k} of ${t.n} trials">${k}/${t.n}</span></div>`;
      }).join("") + "</div>";
      rb.appendChild(d);
    });
    const lg = document.createElement("p"); lg.className = "rb-legend";
    lg.innerHTML = `<i></i>chance level. Successful trials out of all trials of each task.`;
    rb.appendChild(lg);
    onFirstView(rb, () => $$(".rb-task", rb).forEach((t, ti) => $$(".fill", t).forEach((f, ri) => {
      f.style.transitionDelay = ti * 140 + ri * 70 + "ms"; f.style.width = f.dataset.w + "%";
    })), 0.3);
  }

  function setVideo(v, name) {
    v.poster = `static/videos/${name}.jpg`; v.src = `static/videos/${name}.mp4`;
    v._userPaused = false;
    if (v._inView) play(v);
  }
  const CLIPS = {
    restore: [
      ["vs EventVLA", "cmp_restore_eventvla", "Left: EventVLA, which keeps keyframes. It succeeds in 18 of 24 trials, and this is one where a cube stays in the middle. Right: T4CT."],
      ["vs MemBodied", "cmp_restore_membodied", "Left: MemBodied, another policy with test-time associative memory. Right: T4CT, on the same task."],
      ["vs π0.5", "cmp_restore_pi05", "Left: π0.5 without memory. Right: T4CT. A person moves both cubes to the middle after the layout is shown, and the policy must put each one back."],
    ],
    press: [
      ["vs EventVLA", "cmp_press_eventvla", "Left: EventVLA. Right: T4CT. Pressing requires keeping count of the presses already made to know when to stop."],
      ["vs π0.5", "cmp_press_pi05", "Left: π0.5 without memory. Right: T4CT. The digits are covered before the arms move, and each arm must stop after the right number of presses."],
    ],
    recall: [
      ["vs π0.5 and EventVLA", "cmp_recall_three", "π0.5, EventVLA, and T4CT with the same cue color. The cue is hidden under a cup and the cubes are rearranged before the arm moves."],
      ["vs MemBodied", "cmp_recall_membodied", "Left: MemBodied. Right: T4CT, with the same cue color."],
    ],
  };
  const vid = $("#cmp-video"), cap = $("#cmp-cap");
  let task = "restore";
  function setClip(i) { const c = CLIPS[task][i]; setVideo(vid, c[1]); cap.innerHTML = pi(c[2]); nowrap(cap); }
  function renderCmpTabs() {
    const box = $("#cmp-tabs"); box.innerHTML = "";
    CLIPS[task].forEach((c, i) => {
      const b = document.createElement("button"); b.setAttribute("role", "tab"); b.innerHTML = pi(c[0]); b.dataset.i = i;
      b.setAttribute("aria-selected", i === 0 ? "true" : "false"); box.appendChild(b);
    });
    seg(box, b => setClip(+b.dataset.i));
    setClip(0);
  }
  if (vid) {
    const pickTask = seg($("#task-tabs"), b => { task = b.dataset.task; renderCmpTabs(); });
    renderCmpTabs();
    const qt = query.get("task");
    if (qt && CLIPS[qt]) pickTask($(`#task-tabs [data-task="${qt}"]`));
  }

  const OOD = {
    ood_restore: "Restore with green and purple cubes, colors that are not in its demonstrations. Left: the standard setup, for reference.",
    ood_press: "Press in dim light, with other objects on the table, and with a new cover over the digits.",
    ood_recall: "Recall with the cue hidden under a box, with other objects on the table, and with light from the side.",
  };
  const ov = $("#ood-video");
  if (ov) {
    const setOod = b => { setVideo(ov, b.dataset.clip); $("#ood-cap").textContent = OOD[b.dataset.clip]; };
    const pickOod = seg($("#ood-tabs"), setOod);
    const qo = query.get("ood"), first = (qo && OOD[qo]) ? $(`#ood-tabs [data-clip="${qo}"]`) : $("#ood-tabs button");
    if (qo && OOD[qo]) pickOod(first); else setOod(first);
  }

  /* ---------- Method: three stages, each with a schematic that plays by itself ---------- */
  const stagesBox = $("#stages");
  if (stagesBox) {
    const NS = "http://www.w3.org/2000/svg";
    const svg = $("#stage-svg"), cap = $("#stage-cap"), phase = $("#stage-phase"), panel = $("#stage-panel");
    const tabs = $$('.stage-tabs [role="tab"]', stagesBox), blocks = $$(".stage-copy-block", stagesBox);
    const pauseB = $("#stage-pause"), scrub = $("#stage-scrub"), replayB = $("#stage-replay");
    const CAPS = [
      "Each call reads the memory first, then writes the current frame. The cue written at the first call is still there when a cube must be chosen.",
      "The readout loss flows back through the read and into the writes of earlier calls, so it decides what the memory keeps.",
      "From a standard Gaussian, the flow can end at any of the five cubes. Started from the readout, it refines the chosen one.",
    ];
    const DUR = [10000, 9000, 10000];
    const CUBE = { red: "#d84343", blue: "#3a62d6", green: "#2fa84f", yellow: "#e2b100", magenta: "#c23fc4" };
    const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
    const ease = x => { x = clamp(x); return x * x * (3 - 2 * x); };
    const seg = (p, a, b) => clamp((p - a) / (b - a));
    const lerp = (a, b, f) => a + (b - a) * f;
    function el(name, attrs, parent, text) {
      const e = document.createElementNS(NS, name);
      for (const k in attrs || {}) e.setAttribute(k, attrs[k]);
      if (text != null) e.textContent = text;
      (parent || svg).appendChild(e);
      return e;
    }
    // text with an italic symbol and a subscript, e.g. label(x, y, "S", "t−1")
    function sym(x, y, base, sub, attrs, parent) {
      const t = el("text", Object.assign({ x, y, class: "sv-math" }, attrs || {}), parent);
      el("tspan", {}, t, base);
      if (sub) el("tspan", { class: "sv-sub", dy: 5 }, t, sub);
      return t;
    }
    function arrowDefs() {
      const d = el("defs");
      [["sv-arrow", "sv-arrowhead"], ["sv-arrow-ours", "sv-arrowhead-ours"]].forEach(([id, cls]) => {
        const m = el("marker", { id, viewBox: "0 0 8 8", refX: 7, refY: 4, markerWidth: 9, markerHeight: 9, markerUnits: "userSpaceOnUse", orient: "auto-start-reverse" }, d);
        el("path", { d: "M0,0 L8,4 L0,8 z", class: cls }, m);
      });
    }
    // a polyline cut at fraction f of its length
    function partial(pts, f) {
      const lens = []; let total = 0;
      for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); lens.push(l); total += l; }
      let left = clamp(f) * total; const out = [pts[0]];
      for (let i = 1; i < pts.length; i++) {
        if (left >= lens[i - 1]) { out.push(pts[i]); left -= lens[i - 1]; continue; }
        const r = lens[i - 1] ? left / lens[i - 1] : 0;
        out.push([lerp(pts[i - 1][0], pts[i][0], r), lerp(pts[i - 1][1], pts[i][1], r)]);
        break;
      }
      return out.map(q => q[0].toFixed(1) + "," + q[1].toFixed(1)).join(" ");
    }
    function cube(parent, x, y, colour, s) {
      return el("rect", { x: x - s / 2, y: y - s / 2, width: s, height: s, rx: 1.5, style: `fill:${CUBE[colour]}` }, parent);
    }
    function rng(seed) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }

    /* (a) five policy calls: read first, then write; the cue written at call 1 is still read at call 5 */
    function sceneA() {
      arrowDefs();
      const FW = 86, FH = 60, FY = 14, FX = i => 14 + i * 108;
      const COLS = 12, ROWS = 4, CW = 22, CH = 15, GAP = 3;
      const GX = 300 - (COLS * (CW + GAP) - GAP) / 2, GY = 134, MY = 276;
      const frames = [], fr = [];
      const FIVE = [["blue", -26, -8], ["red", 26, -8], ["green", -16, 10], ["yellow", 16, 10], ["magenta", 0, 20]];
      let ring;
      for (let i = 0; i < 5; i++) {
        const g = el("g");
        fr.push(el("rect", { x: FX(i), y: FY, width: FW, height: FH, rx: 6, class: "sv-table" }, g));
        const cx = FX(i) + FW / 2, cy = FY + FH / 2;
        if (i === 0) cube(g, cx, cy + 4, "green", 13);
        if (i === 4) {
          FIVE.forEach(([c, dx, dy]) => cube(g, cx + dx, cy + dy, c, 10));
          ring = el("circle", { cx: cx - 16, cy: cy + 10, r: 10, class: "sv-ring" }, g);
        }
        el("text", { x: cx, y: FY + FH + 19, "text-anchor": "middle", class: "sv-label" }, g, `Call ${i + 1}`);
        frames.push(g);
      }
      el("text", { x: GX - 14, y: GY + 26, "text-anchor": "end", class: "sv-label" }, null, "Fast");
      el("text", { x: GX - 14, y: GY + 44, "text-anchor": "end", class: "sv-label" }, null, "weights");
      el("text", { x: GX - 14, y: MY + 12, "text-anchor": "end", class: "sv-label" }, null, "Read");
      const cells = [], mcells = [];
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
        const x = GX + c * (CW + GAP), y = GY + r * (CH + GAP);
        el("rect", { x, y, width: CW, height: CH, rx: 2, class: "sv-cell" });
        cells.push(el("rect", { x, y, width: CW, height: CH, rx: 2, class: "sv-fill" }));
      }
      for (let c = 0; c < COLS; c++) {
        const x = GX + c * (CW + GAP);
        el("rect", { x, y: MY, width: CW, height: CH, rx: 2, class: "sv-cell" });
        mcells.push(el("rect", { x, y: MY, width: CW, height: CH, rx: 2, class: "sv-fill" }));
      }
      const gridBottom = GY + ROWS * (CH + GAP) - GAP;
      const readLine = el("polyline", { class: "sv-flow", "marker-end": "url(#sv-arrow)" });
      const writeLine = el("polyline", { class: "sv-flow sv-flow-ours", "marker-end": "url(#sv-arrow-ours)" });
      el("text", { x: 300 + 10, y: (gridBottom + MY) / 2 + 5, class: "sv-label sv-2" }, null, "read");
      const writeTag = el("text", { class: "sv-label sv-2" }, null, "write");
      // what each call writes: the cue (blue) at call 1, other content (grey) after it
      const N = ROWS * COLS, R = rng(7), GAMMA = 0.94;
      const pat = [];
      for (let k = 0; k < 5; k++) {
        const v = new Array(N).fill(0), n = k === 0 ? 16 : 6;
        for (let j = 0; j < n; j++) v[Math.floor(R() * N)] = k === 0 ? 1 : 0.6;
        pat.push(v);
      }
      const S = [{ b: new Array(N).fill(0), g: new Array(N).fill(0) }];
      for (let k = 0; k < 5; k++) {
        const prev = S[k];
        S.push({
          b: prev.b.map((x, j) => clamp(GAMMA * x + (k === 0 ? pat[k][j] : 0) - (k ? pat[k][j] * 0.15 : 0))),
          g: prev.g.map((x, j) => clamp(GAMMA * x + (k ? pat[k][j] : 0))),
        });
      }
      const readOf = s => {
        const b = [], g = [];
        for (let c = 0; c < COLS; c++) { let mb = 0, mg = 0; for (let r = 0; r < ROWS; r++) { mb = Math.max(mb, s.b[r * COLS + c]); mg = Math.max(mg, s.g[r * COLS + c]); } b.push(mb); g.push(mg); }
        return { b, g };
      };
      const paint = (rect, b, g) => {
        if (b >= g && b > 0.04) { rect.setAttribute("class", "sv-fill sv-on"); rect.style.opacity = Math.min(1, b * 1.05).toFixed(2); }
        else if (g > 0.04) { rect.setAttribute("class", "sv-fill sv-grey"); rect.style.opacity = (g * 0.85).toFixed(2); }
        else rect.style.opacity = 0;
      };
      const T = 0.17;
      return p => {
        const k = Math.min(4, Math.floor(p / T)), u = p >= 5 * T ? 1 : seg(p - k * T, 0, T);
        const rf = ease(seg(u, 0.04, 0.34)), wf = ease(seg(u, 0.44, 0.92));
        const a = S[k], b = S[k + 1];
        cells.forEach((rect, j) => paint(rect, lerp(a.b[j], b.b[j], wf), lerp(a.g[j], b.g[j], wf)));
        const before = readOf(S[Math.max(0, k - 1)]), now = readOf(S[k]);
        mcells.forEach((rect, c) => paint(rect, lerp(k ? before.b[c] : 0, now.b[c], rf), lerp(k ? before.g[c] : 0, now.g[c] * (k === 4 ? 0.15 : 1), rf)));
        fr.forEach((r, i) => r.setAttribute("class", "sv-table" + (i === k ? " sv-active" : i > k ? " sv-later" : "")));
        frames.forEach((g, i) => { g.style.opacity = i > k ? 0.35 : 1; });
        readLine.setAttribute("points", partial([[300, gridBottom + 4], [300, MY - 5]], rf));
        readLine.style.opacity = u < 0.42 ? 1 : 0.25;
        const fx = FX(k) + FW / 2;
        writeLine.setAttribute("points", partial([[fx, FY + FH + 26], [lerp(fx, 300, .8), GY - 6]], wf));
        writeLine.style.opacity = wf > 0 ? 1 : 0;
        writeTag.setAttribute("x", lerp(fx, 300, .4) + 10); writeTag.setAttribute("y", (FY + FH + 26 + GY) / 2 + 6);
        writeTag.style.opacity = wf > 0.2 && wf < 1 ? 1 : 0;
        const end = seg(p, 0.86, 0.93);
        ring.style.opacity = end;
        phase.textContent = p >= 0.86 ? "Call 5: the read still holds the cue"
          : u < 0.42 ? `Call ${k + 1}: read${k === 0 ? ", the memory is still empty" : ""}`
          : `Call ${k + 1}: write the current frame`;
      };
    }

    /* (b) forward: write, read, predict; backward: the readout loss reaches earlier writes */
    function sceneB() {
      arrowDefs();
      // the gradient is drawn first, under the boxes, so it shows only between them
      const back = el("polyline", { class: "sv-grad", "marker-end": "url(#sv-arrow-ours)" });
      const box = (x, y, w, h, label) => {
        const g = el("g");
        const r = el("rect", { x, y, width: w, height: h, rx: 6, class: "sv-box" }, g);
        if (label) el("text", { x: x + w / 2, y: y + h / 2 + 5, "text-anchor": "middle", class: "sv-label" }, g, label);
        return r;
      };
      const frame = (cx, cubes) => {
        const g = el("g");
        el("rect", { x: cx - 35, y: 8, width: 70, height: 46, rx: 5, class: "sv-table" }, g);
        cubes.forEach(([c, dx, dy]) => cube(g, cx + dx, 31 + dy, c, 9));
      };
      const mini = (x, y, cls) => { const out = []; for (let i = 0; i < 4; i++) out.push(el("rect", { x: x + i * 17, y, width: 15, height: 13, rx: 2, class: cls })); return out; };
      frame(55, [["green", 0, 2]]); sym(55, 76, "o", "t−2", { "text-anchor": "middle" });
      frame(185, []); sym(185, 76, "o", "t−1", { "text-anchor": "middle" });
      frame(375, [["blue", -18, -6], ["red", 18, -6], ["green", -10, 8], ["yellow", 10, 8], ["magenta", 0, 14]]); sym(375, 76, "o", "t", { "text-anchor": "middle" });
      const S2 = box(20, 112, 70, 44), S1 = box(150, 112, 70, 44);
      sym(55, 139, "S", "t−2", { "text-anchor": "middle" }); sym(185, 139, "S", "t−1", { "text-anchor": "middle" });
      el("polyline", { points: "90,128 146,128", class: "sv-flow", "marker-end": "url(#sv-arrow)" });
      mini(258, 122, "sv-cell"); const mf = mini(258, 122, "sv-fill sv-on");
      sym(332, 134, "m", "t");
      const D = box(250, 196, 170, 40, "Readout decoder");
      mini(436, 208, "sv-cell"); const ahf = mini(436, 208, "sv-fill sv-dark");
      sym(470, 198, "â", "t", { "text-anchor": "middle" });
      mini(436, 266, "sv-cell sv-target");
      el("text", { x: 470, y: 298, "text-anchor": "middle", class: "sv-label sv-2" }, null, "demonstration");
      const cmp = el("polyline", { class: "sv-flow sv-faint", points: "506,214 516,214 516,272 506,272" });
      const L = el("text", { x: 522, y: 248, class: "sv-label sv-loss" }, null, "loss");
      // the noised action is not an input
      el("rect", { x: 432, y: 112, width: 118, height: 44, rx: 6, class: "sv-box sv-dashed" });
      el("text", { x: 491, y: 131, "text-anchor": "middle", class: "sv-label sv-2" }, null, "Noised action");
      el("text", { x: 491, y: 149, "text-anchor": "middle", class: "sv-label sv-2" }, null, "not an input");
      el("polyline", { points: "440,158 424,182", class: "sv-flow sv-faint" });
      el("path", { d: "M417,180 l9,9 M426,180 l-9,9", class: "sv-cross" });
      const fwd = [
        { pts: [[55, 84], [55, 108]], a: 0.0, b: 0.07 },
        { pts: [[185, 84], [185, 108]], a: 0.08, b: 0.15 },
        { pts: [[220, 128], [254, 128]], a: 0.17, b: 0.24 },
        { pts: [[292, 137], [292, 192]], a: 0.27, b: 0.35 },
        { pts: [[375, 84], [375, 192]], a: 0.27, b: 0.35 },
        { pts: [[420, 214], [432, 214]], a: 0.37, b: 0.43 },
      ].map(s => Object.assign(s, { line: el("polyline", { class: "sv-flow", "marker-end": "url(#sv-arrow)" }) }));
      const BACK = [[508, 244], [428, 244], [428, 228], [306, 228], [306, 142], [306, 146], [208, 146], [200, 146], [200, 92], [200, 146], [70, 146], [70, 92]];
      const lens = [0]; for (let i = 1; i < BACK.length; i++) lens.push(lens[i - 1] + Math.hypot(BACK[i][0] - BACK[i - 1][0], BACK[i][1] - BACK[i - 1][1]));
      const at = i => lens[i] / lens[lens.length - 1];
      const hits = [[D, at(2)], [S1, at(6)], [S2, at(10)]];
      return p => {
        fwd.forEach(s => { const f = ease(seg(p, s.a, s.b)); s.line.setAttribute("points", partial(s.pts, f)); s.line.style.opacity = f > 0 ? 1 : 0; });
        const mr = ease(seg(p, 0.17, 0.25)), ar = ease(seg(p, 0.38, 0.45));
        mf.forEach((r, i) => { r.style.opacity = (mr * [0.95, 0.3, 0.85, 0.45][i]).toFixed(2); });
        ahf.forEach((r, i) => { r.style.opacity = (ar * [0.9, 0.7, 0.85, 0.6][i]).toFixed(2); });
        const lc = ease(seg(p, 0.46, 0.53));
        cmp.style.opacity = lc * 0.6; L.style.opacity = lc;
        const g = ease(seg(p, 0.56, 0.92));
        back.setAttribute("points", partial(BACK, g)); back.style.opacity = g > 0 ? 1 : 0;
        hits.forEach(([r, f]) => r.setAttribute("class", "sv-box" + (g > 0 && g >= f ? " sv-hit" : "")));
        phase.textContent = p < 0.45 ? "Forward: write, read, predict"
          : p < 0.56 ? "Compare with the demonstration"
          : "Backward: through the read into earlier writes";
      };
    }

    /* (c) flow from a standard Gaussian ends at any cube; flow from the readout refines the chosen one */
    function sceneC() {
      arrowDefs();
      const X0 = 78, X1 = 486, MODES = [52, 104, 156, 208, 260], NAMES = ["red", "blue", "green", "yellow", "magenta"], TGT = 2;
      el("line", { x1: X0, y1: 22, x2: X0, y2: 290, class: "sv-axis" });
      el("line", { x1: X1, y1: 22, x2: X1, y2: 290, class: "sv-axis" });
      sym(X0, 312, "τ = 1", "", { "text-anchor": "middle" });
      sym(X1, 312, "τ = 0", "", { "text-anchor": "middle" });
      MODES.forEach((y, i) => {
        el("path", { d: `M${X1},${y - 20} C${X1 + 16},${y - 8} ${X1 + 16},${y + 8} ${X1},${y + 20}`, class: "sv-mode" + (i === TGT ? " sv-mode-on" : "") });
        cube(svg, X1 + 34, y, NAMES[i], 13);
      });
      const tgtRing = el("circle", { cx: X1 + 34, cy: MODES[TGT], r: 13, class: "sv-ring" });
      // where the flow starts: a wide Gaussian, or a narrow bump at the readout
      const wide = el("path", { d: `M${X0},30 C${X0 - 70},120 ${X0 - 70},190 ${X0},282`, class: "sv-mode" });
      const narrow = el("path", { d: `M${X0},${MODES[TGT] - 22} C${X0 - 40},${MODES[TGT] - 6} ${X0 - 40},${MODES[TGT] + 6} ${X0},${MODES[TGT] + 22}`, class: "sv-mode sv-mode-on" });
      const startTag = el("text", { x: X0 - 8, y: 14, class: "sv-label sv-2" });
      const readout = el("rect", { x: X0 - 6, y: MODES[TGT] - 6, width: 12, height: 12, rx: 2, class: "sv-fill sv-dark" });
      const R = rng(11), gauss = () => { let s = 0; for (let i = 0; i < 6; i++) s += R(); return s - 3; };
      const mk = (y0, ye, cls) => ({ y0, ye, w: R() * 6.28, line: el("polyline", { class: cls }), dot: el("circle", { r: 3.2, class: "sv-dot" }) });
      const A = [], B = [];
      for (let i = 0; i < 14; i++) {
        const y0 = clamp(156 + gauss() * 70, 34, 280);
        const near = MODES.reduce((best, y, j) => Math.abs(y - y0) < Math.abs(MODES[best] - y0) ? j : best, 0);
        A.push(Object.assign(mk(y0, MODES[near], "sv-traj"), { mode: near }));
      }
      for (let i = 0; i < 10; i++) B.push(Object.assign(mk(MODES[TGT] + gauss() * 9, MODES[TGT], "sv-traj sv-traj-on"), { mode: TGT }));
      const path = (t, f) => {
        const pts = [], n = 28;
        for (let i = 0; i <= n; i++) {
          const s = i / n * f, x = lerp(X0, X1, s);
          const y = lerp(t.y0, t.ye, ease(Math.pow(s, 0.85))) + Math.sin(s * 7 + t.w) * Math.min(7, Math.abs(t.y0 - t.ye) * 0.35) * (1 - s);
          pts.push(x.toFixed(1) + "," + y.toFixed(1));
        }
        return pts;
      };
      const drawSet = (set, f, alpha) => set.forEach(t => {
        const pts = path(t, f);
        t.line.setAttribute("points", pts.join(" "));
        t.line.style.opacity = alpha;
        const [x, y] = pts[pts.length - 1].split(",");
        t.dot.setAttribute("cx", x); t.dot.setAttribute("cy", y);
        t.dot.style.opacity = f >= 1 ? alpha : 0;
        t.dot.style.fill = CUBE[NAMES[t.mode]];
      });
      return p => {
        const fa = ease(seg(p, 0.04, 0.38)), outA = 1 - ease(seg(p, 0.46, 0.54));
        const fb = ease(seg(p, 0.56, 0.9));
        drawSet(A, fa, Math.max(outA, 0.22) * (fa > 0 ? 1 : 0));
        drawSet(B, fb, fb > 0 ? 1 : 0);
        wide.style.opacity = outA; narrow.style.opacity = ease(seg(p, 0.5, 0.56));
        tgtRing.style.opacity = ease(seg(p, 0.9, 0.95));
        readout.style.opacity = ease(seg(p, 0.5, 0.56));
        startTag.textContent = p < 0.5 ? "Start: standard Gaussian" : "Start: readout + small noise";
        phase.textContent = p < 0.5 ? "Start from a standard Gaussian: any cube" : "Start from the readout: the chosen cube";
      };
    }

    const scenes = [sceneA, sceneB, sceneC];
    const autoAllowed = !reduce && query.get("auto") !== "0";
    let cur = 0, p = 0, draw = null, playing = autoAllowed, picked = false, visible = false, last = null, raf = 0, wait = 0;
    const setPlaying = on => { playing = on; pauseB.textContent = on ? "Pause" : "Play"; if (on) kick(); };
    function render() { draw(p); scrub.value = Math.round(p * 1000); tabs[cur].style.setProperty("--p", p.toFixed(3)); }
    function show(i, opts) {
      cur = i; clearTimeout(wait);
      tabs.forEach((t, j) => { t.setAttribute("aria-selected", String(j === i)); t.tabIndex = j === i ? 0 : -1; t.style.setProperty("--p", 0); });
      blocks.forEach((b, j) => { b.hidden = j !== i; if (j === i && opts && opts.swap) { b.classList.remove("swap"); void b.offsetWidth; b.classList.add("swap"); } });
      panel.setAttribute("aria-labelledby", tabs[i].id);
      cap.textContent = CAPS[i];
      svg.textContent = ""; draw = scenes[i]();
      p = autoAllowed ? 0 : 1; last = null;
      render(); kick();
    }
    function tick(now) {
      raf = 0;
      if (!playing || !visible) { last = null; return; }
      if (last != null) p = Math.min(1, p + (now - last) / DUR[cur]);
      last = now; render();
      if (p >= 1) {
        last = null;
        if (picked) { setPlaying(false); return; }
        wait = setTimeout(() => { if (playing && !picked) show((cur + 1) % 3, { swap: true }); }, 1600);
        return;
      }
      raf = requestAnimationFrame(tick);
    }
    function kick() { if (!raf && playing && visible && p < 1) raf = requestAnimationFrame(tick); }
    tabs.forEach((t, i) => {
      t.addEventListener("click", () => { picked = true; show(i, { swap: true }); if (autoAllowed) setPlaying(true); });
      t.addEventListener("keydown", e => {
        const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        if (!d) return; e.preventDefault();
        const j = (i + d + 3) % 3; picked = true; show(j, { swap: true }); tabs[j].focus();
      });
    });
    pauseB.addEventListener("click", () => {
      picked = true; clearTimeout(wait);
      if (!playing && p >= 1) { p = 0; render(); }
      setPlaying(!playing);
    });
    replayB.addEventListener("click", () => { picked = true; clearTimeout(wait); p = 0; last = null; render(); setPlaying(true); });
    scrub.addEventListener("input", () => { picked = true; clearTimeout(wait); setPlaying(false); p = scrub.value / 1000; render(); });
    if (!autoAllowed) pauseB.textContent = "Play";
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(entries => entries.forEach(entry => { visible = entry.isIntersecting; kick(); }), { threshold: 0.35 }).observe(stagesBox);
    } else visible = true;
    show(0);
  }

  /* ---------- From memory to action: the data of paper Fig. 5, all eight panels at once ----------
     The marks are those of the paper's SVG (static/data/memrepr.js, tools/memrepr_export). When the figure comes into
     view, every panel draws at the same time; Replay draws it again. */
  const mrBox = $("#memrepr"), MR = window.T4CT_MEMREPR, mrSvg = $("#mr-svg");
  if (mrBox && MR && mrSvg) {
    const NS = "http://www.w3.org/2000/svg";
    const CUE = ["#c76c70", "#8bab62", "#6998c6", "#e0b861", "#9c6d9e"], CUE_INK = ["#9e4a4e", "#627f3d", "#41709c", "#a8812e", "#734a75"];
    const LET = ["R", "L", "B", "Y", "M"];
    const pct = v => Math.round(v * 100) + "%";
    const clamp01 = x => Math.max(0, Math.min(1, x)), ease = x => { x = clamp01(x); return x * x * (3 - 2 * x); };
    let seed = 5; const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    function el(name, attrs, parent, text) {
      const e = document.createElementNS(NS, name);
      for (const k in attrs) e.setAttribute(k, attrs[k]);
      if (text != null) e.textContent = text;
      (parent || mrSvg).appendChild(e); return e;
    }
    const COLX = [[0, 196], [212, 408], [424, 780], [796, 1000]], ROWY = [[76, 326], [366, 616]], NUMH = 58;
    const HEAD = [["(a)", "Stored"], ["(b)", "Read"], ["(c)", "Acted on"], ["(d)", "Noise or memory"]];
    const ROWS = [["fm", "Memory-conditioned FM"], ["ours", "T4CT (ours)"]];
    // one scale per column for both policies, so the rows compare directly
    function fitter(xy, [x0b, x1b], h) {
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      xy.forEach(([x, y]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
      const bw = x1b - x0b - 24, bh = h - NUMH - 20, s = Math.min(bw / (x1 - x0), bh / (y1 - y0));
      const cx = (x0b + x1b) / 2, cy = 10 + bh / 2;
      return ([x, y]) => [cx + s * (x - (x0 + x1) / 2), cy + s * (y - (y0 + y1) / 2)];
    }
    const allXY = key => ["fm", "ours"].flatMap(k => {
      const d = MR[k][key];
      return key === "c" ? [...Object.values(d.cubes), ...d.mem.map(m => [m[0], m[1]])] : [...d.pts.map(q => [q[0], q[1]]), ...d.ells.flatMap(e => e.pts)];
    });
    const H = ROWY[0][1] - ROWY[0][0];
    const F = { a: fitter(allXY("a"), COLX[0], H), b: fitter(allXY("b"), COLX[1], H), c: fitter(allXY("c"), COLX[2], H) };
    let items = [];

    function build() {
      mrSvg.textContent = ""; items = []; seed = 5;
      HEAD.forEach(([n, t], c) => {
        const tx = el("text", { x: (COLX[c][0] + COLX[c][1]) / 2, y: 26, "text-anchor": "middle", class: "mr-head" });
        el("tspan", { class: "mr-head-n" }, tx, n + " "); el("tspan", {}, tx, t);
      });
      ROWS.forEach(([k, name], r) => {
        const y0 = ROWY[r][0], n = MR.nums[k], ours = k === "ours";
        el("text", { x: 2, y: y0 - 12, class: "mr-row" + (ours ? " ours" : "") }, null, name);
        COLX.forEach(([x0, x1]) => el("rect", { x: x0, y: y0, width: x1 - x0, height: H, rx: 8, class: "mr-frame" + (ours ? " ours" : "") }));
        const g = el("g", { transform: `translate(0 ${y0})` });
        const later = [];   // numbers, drawn once the marks are in
        const num = (c, line1, line2) => {
          const cx = (COLX[c][0] + COLX[c][1]) / 2;
          const t1 = el("text", { x: cx, y: H - 30, "text-anchor": "middle", class: "mr-v" + (ours ? " ours" : "") }, g, line1);
          const t2 = el("text", { x: cx, y: H - 11, "text-anchor": "middle", class: "mr-l" }, g, line2);
          later.push(t1, t2);
        };
        // (a), (b): memories coloured by cue, filled = original, open = swapped in, dashed = each cue's spread
        ["a", "b"].forEach(key => {
          const d = MR[k][key], f = F[key];
          d.pts.forEach(q => {
            const [x, y] = f(q), open = q[3] === 1;
            const c = el("circle", open ? { cx: x, cy: y, r: 3.4, class: "mr-ring", style: `stroke:${CUE[q[2]]}` }
                                        : { cx: x, cy: y, r: 3.6, class: "mr-dot", style: `fill:${CUE[q[2]]}` }, g);
            items.push({ e: c, kind: "pop", t0: 0.02 + 0.45 * rand(), d: 0.14 });
          });
          d.ells.forEach(E => {
            const e = el("polyline", { points: E.pts.map(f).map(q => q.map(v => v.toFixed(1)).join(",")).join(" "), class: "mr-ell", style: `stroke:${CUE_INK[E.c]}` }, g);
            items.push({ e, kind: "pop", t0: 0.5, d: 0.2 });
          });
        });
        num(0, `● ${pct(n.stored)}`, "cue decoded");
        num(1, `● ${pct(n.read[0])}  ○ ${pct(n.read[1])}`, "cue decoded");
        // (c): each memory beside its cue's cube, a line to the cube its actions reach
        const d = MR[k].c, f = F.c, gl = el("g", {}, g), gm = el("g", {}, g), gc = el("g", {}, g), cub = {};
        Object.entries(d.cubes).forEach(([q, v]) => {
          const [x, y] = f(v); cub[q] = [x, y];
          el("rect", { x: x - 11, y: y - 11, width: 22, height: 22, rx: 4, class: "mr-cube", style: `fill:${CUE[q]}` }, gc);
          el("text", { x, y: y + 4.5, "text-anchor": "middle", class: "mr-cube-l" }, gc, LET[q]);
        });
        d.mem.forEach(m => {
          const [x, y] = f(m), open = m[3] === 1;
          const c = el("circle", open ? { cx: x, cy: y, r: 3, class: "mr-ring", style: `stroke:${CUE[m[2]]}` }
                                      : { cx: x, cy: y, r: 3.2, class: "mr-dot", style: `fill:${CUE[m[2]]}` }, gm);
          items.push({ e: c, kind: "pop", t0: 0.02 + 0.25 * rand(), d: 0.12 });
          m[4].forEach(([q, sw]) => {
            const hit = q === m[2], [tx, ty] = cub[q];
            const ln = el("line", { x1: x, y1: y, x2: x, y2: y, class: hit ? "mr-link hit" : "mr-link", style: hit ? `stroke:${CUE[m[2]]};stroke-width:${(0.4 + sw * 0.32).toFixed(2)}` : "" }, gl);
            items.push({ e: ln, kind: "link", t0: 0.25 + 0.45 * rand(), d: 0.2, from: [x, y], to: [tx, ty] });
          });
        });
        num(2, `● ${pct(n.act[0])}  ○ ${pct(n.act[1])}`, "to cued cube (chance 20%)");
        // (d): how often the target cube changes with a new noise draw or a new memory
        const [dx0, dx1] = COLX[3], base = H - 44, BH = H - 130;
        el("line", { x1: dx0 + 18, y1: base, x2: dx1 - 18, y2: base, class: "mr-axis" }, g);
        [["noise", n.noise, dx0 + 36], ["memory", n.memory, dx0 + 116]].forEach(([lab, v, x], j) => {
          const r_ = el("rect", { x, y: base, width: 54, height: 0, class: ours && j === 1 ? "mr-bar ours" : "mr-bar" }, g);
          const t = el("text", { x: x + 27, y: base - BH * v - 8, "text-anchor": "middle", class: "mr-v" + (ours && j === 1 ? " ours" : "") }, g, pct(v));
          el("text", { x: x + 27, y: H - 22, "text-anchor": "middle", class: "mr-l" }, g, lab);
          items.push({ e: r_, kind: "bar", t0: 0.15, d: 0.6, v, base, BH });
          later.push(t);
        });
        el("text", { x: (dx0 + dx1) / 2, y: 24, "text-anchor": "middle", class: "mr-l" }, g, "target cube changes");
        el("text", { x: (dx0 + dx1) / 2, y: 44, "text-anchor": "middle", class: "mr-l" }, g, "with a new");
        later.forEach(t => items.push({ e: t, kind: "pop", t0: 0.82, d: 0.12 }));
      });
    }
    let p = 1, raf = 0, last = null, started = false;
    const DUR = 3400;
    function render() {
      items.forEach(it => {
        const f = ease((p - it.t0) / it.d);
        if (f === it.f) return; it.f = f;
        if (it.kind === "pop") it.e.style.opacity = f;
        else if (it.kind === "link") {
          it.e.setAttribute("x2", it.from[0] + (it.to[0] - it.from[0]) * f); it.e.setAttribute("y2", it.from[1] + (it.to[1] - it.from[1]) * f);
          it.e.style.opacity = f > 0 ? 1 : 0;
        } else if (it.kind === "bar") { const h = it.BH * it.v * f; it.e.setAttribute("y", it.base - h); it.e.setAttribute("height", h); }
      });
    }
    function tick(now) {
      raf = 0;
      if (last != null) p = Math.min(1, p + (now - last) / DUR);
      last = now; render();
      if (p < 1) raf = requestAnimationFrame(tick); else last = null;
    }
    function play() { items.forEach(it => { it.f = -1; }); p = 0; last = null; render(); if (!raf) raf = requestAnimationFrame(tick); }
    build(); render();
    const autoAllowed = !reduce && query.get("auto") !== "0";
    $("#mr-replay").addEventListener("click", play);
    if (autoAllowed) {
      p = 0; render();
      if ("IntersectionObserver" in window) {
        new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting && !started) { started = true; play(); } }), { threshold: 0.35 }).observe(mrBox);
      } else play();
    }
  }

  /* ---------- Lightbox for paper figures ---------- */
  const lb = $("#lightbox"), lbInner = $("#lb-inner"), lbClose = $("#lb-close");
  if (lb && lbInner && typeof lb.showModal === "function") {
    let lbImg = null;
    $$("a.zoom").forEach(a => {
      a.addEventListener("click", e => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        if (!lbImg) { lbImg = document.createElement("img"); lbInner.appendChild(lbImg); }
        const innerImg = $("img", a);
        lbImg.src = a.getAttribute("href");
        lbImg.alt = innerImg ? innerImg.alt : "";
        lb.showModal();
      });
    });
    if (lbClose) lbClose.addEventListener("click", () => lb.close());
    lb.addEventListener("click", e => { if (e.target === lb) lb.close(); });
  }

  /* ---------- Abstract deep link & non-breaking names ---------- */
  if (query.get("abstract") && $("#abstract")) $("#abstract").open = true;
  nowrap(document.body);

  /* ---------- Scroll reactions: blocks rise into place when first seen ---------- */
  if (moveOK) {
    // groups whose children come in one after another rather than as one block
    const GROUP = ["intro2", "grid2", "claims", "hero-feature", "pair", "fails", "overview-summary", "summary"];
    const blocks = [];
    const collect = box => Array.from(box.children).forEach(el => {
      if (el.matches("script, template, [hidden]")) return;
      if (GROUP.some(g => el.classList.contains(g))) collect(el); else blocks.push(el);
    });
    $$("main .section > .wrap").forEach(collect);
    const done = el => { el.classList.remove("rv", "in"); el.style.removeProperty("--rv-d"); };
    const rio = new IntersectionObserver(es => {
      const now = es.filter(e => e.isIntersecting).map(e => e.target)
        .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top || a.getBoundingClientRect().left - b.getBoundingClientRect().left);
      now.forEach((el, k) => {
        rio.unobserve(el);
        const d = Math.min(k, 5) * 80;
        el.style.setProperty("--rv-d", d + "ms");
        el.classList.add("in");
        el.addEventListener("transitionend", function end(e) {
          if (e.target !== el || e.propertyName !== "transform") return;
          el.removeEventListener("transitionend", end); done(el);
        });
        setTimeout(() => { if (el.classList.contains("in")) done(el); }, 900 + d);
      });
    }, { rootMargin: "0px 0px -6% 0px" });
    blocks.forEach(el => { el.classList.add("rv"); rio.observe(el); });
  }

  /* ---------- BibTeX copy ---------- */
  const copyBtn = $("#copy-bib");
  if (copyBtn) copyBtn.addEventListener("click", async () => {
    const text = $("#bibtex").textContent;
    try { await navigator.clipboard.writeText(text); }
    catch (e) {
      const r = document.createRange(); r.selectNodeContents($("#bibtex"));
      const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.execCommand("copy"); s.removeAllRanges();
    }
    copyBtn.textContent = "Copied"; setTimeout(() => copyBtn.textContent = "Copy", 1600);
  });
})();
