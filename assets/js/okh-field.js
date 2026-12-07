/*
 * Hero background: intensity of interfering circular waves.
 * Two fixed point sources sit behind the portrait; the cursor adds a third.
 * Rendered at low resolution and upscaled, so it stays cheap.
 */
(function () {
  var canvas = document.getElementById("okh-field");
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext("2d");
  var hero = canvas.parentElement;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var SCALE = 4;            // CSS px per field sample
  var buf, bctx, img, W, H;
  var bg = [251, 250, 247], ink = [48, 70, 197];
  var mouse = null, mouseAmp = 0;

  // The CSS variables hold #rrggbb values.
  function hex(str, fallback) {
    var m = (str || "").trim().match(/^#([0-9a-f]{6})$/i);
    if (!m) return fallback;
    var n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function readColors() {
    var cs = getComputedStyle(document.documentElement);
    bg = hex(cs.getPropertyValue("--okh-bg"), [251, 250, 247]);
    ink = hex(cs.getPropertyValue("--okh-field"), [174, 184, 234]);
  }

  function resize() {
    var r = hero.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(r.width * dpr);
    canvas.height = Math.round(r.height * dpr);
    W = Math.max(2, Math.ceil(r.width / SCALE));
    H = Math.max(2, Math.ceil(r.height / SCALE));
    buf = document.createElement("canvas");
    buf.width = W; buf.height = H;
    bctx = buf.getContext("2d");
    img = bctx.createImageData(W, H);
  }

  function sources() {
    // Anchor the two fixed sources around the portrait if it is visible.
    var p = hero.querySelector(".okh-hero__portrait");
    var hr = hero.getBoundingClientRect();
    var cx = W * 0.72, cy = H * 0.5;
    if (p && p.offsetParent) {
      var pr = p.getBoundingClientRect();
      cx = (pr.left + pr.width / 2 - hr.left) / SCALE;
      cy = (pr.top + pr.height / 2 - hr.top) / SCALE;
    }
    var d = 9; // half source separation, in samples
    return [[cx - d, cy - d * 0.35, 1], [cx + d, cy + d * 0.35, 1]];
  }

  function draw(t) {
    var src = sources();
    if (mouse && mouseAmp > 0.01) src.push([mouse[0] / SCALE, mouse[1] / SCALE, mouseAmp]);
    var k = 0.5, w = 0.0016 * t, data = img.data;
    var n = src.length, norm = 1 / (n * n);
    var fade = Math.max(W, H);
    for (var y = 0; y < H; y++) {
      for (var x = 0; x < W; x++) {
        var re = 0, im = 0;
        for (var i = 0; i < n; i++) {
          var dx = x - src[i][0], dy = y - src[i][1];
          var r = Math.sqrt(dx * dx + dy * dy);
          var a = src[i][2] / (1 + r * 0.012);
          var ph = k * r - w;
          re += a * Math.cos(ph); im += a * Math.sin(ph);
        }
        // Mix the time-averaged intensity |E|^2 (static fringes) with the
        // instantaneous field Re(E)^2 (ripples travelling outwards).
        var I = (re * re + im * im) * norm;
        var inst = 2 * re * re * norm;
        // fade towards the left so the text stays clean
        var mask = Math.min(1, Math.max(0, (x / W - 0.18) / 0.5));
        var v = Math.min(1, (0.6 * I + 0.4 * inst) * 1.3) * mask;
        var o = (y * W + x) * 4;
        data[o] = bg[0] + (ink[0] - bg[0]) * v;
        data[o + 1] = bg[1] + (ink[1] - bg[1]) * v;
        data[o + 2] = bg[2] + (ink[2] - bg[2]) * v;
        data[o + 3] = 255;
      }
    }
    bctx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(buf, 0, 0, canvas.width, canvas.height);
  }

  var running = true, last = 0;
  function frame(now) {
    if (!running) return;
    if (now - last > 33) { // ~30 fps is plenty
      if (mouse) mouseAmp = Math.min(1, mouseAmp + 0.06); else mouseAmp = Math.max(0, mouseAmp - 0.04);
      draw(now);
      last = now;
    }
    requestAnimationFrame(frame);
  }

  readColors();
  resize();
  draw(performance.now());
  if (!reduce) requestAnimationFrame(frame);

  window.addEventListener("resize", function () { resize(); if (reduce) draw(0); });
  hero.addEventListener("pointermove", function (e) {
    var r = hero.getBoundingClientRect();
    mouse = [e.clientX - r.left, e.clientY - r.top];
  });
  hero.addEventListener("pointerleave", function () { mouse = null; });

  // Re-read colours when the theme toggle flips data-theme on <html>.
  new MutationObserver(function () { readColors(); if (reduce) draw(0); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

  // Pause when the hero scrolls out of view.
  if ("IntersectionObserver" in window && !reduce) {
    new IntersectionObserver(function (es) {
      var vis = es[0].isIntersecting;
      if (vis && !running) { running = true; requestAnimationFrame(frame); }
      running = vis;
    }).observe(hero);
  }
})();
