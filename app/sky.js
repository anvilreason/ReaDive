// ReaDive Fairy-Tale Panoramic Sky Engine
// One altitude value `up` (0 -> 1) smoothly transforms every frame from
// Starlight Midnight -> Aurora Twilight -> Rose-Gold Dawn -> Ghibli Azure -> Cloud Kingdom.
// Dynamically unfolds wider mountains, stars, and sculpted cumulus banks on window resize.

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const css = (c, a = 1) => `rgba(${c.map(Math.round)},${Math.max(0, Math.min(1, a))})`;
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth = (from, to, x) => {
  const t = clamp01((x - from) / (to - from));
  return t * t * (3 - 2 * t);
};

// 5 fairy-tale altitude stops: [top, upperMid, lowerMid, horizon, peakInk, rimLight]
const PALETTES = [
  {
    at: 0.0, // Starlight Midnight
    colors: ["#06091e", "#0d1a44", "#1b336b", "#395d9c", "#060b20", "#8ec5ff"].map(hex),
  },
  {
    at: 0.28, // Twilight Aurora
    colors: ["#09133a", "#172c6c", "#2d4c94", "#6e86c4", "#0a153a", "#a7e6ff"].map(hex),
  },
  {
    at: 0.56, // Rose-Gold Fairy Dawn
    colors: ["#142e73", "#2b56a8", "#6f86cb", "#f2b8b5", "#14214d", "#ffe3c2"].map(hex),
  },
  {
    at: 0.80, // Ghibli Azure Morning
    colors: ["#1658c8", "#3589e8", "#7ec4fb", "#d8f0ff", "#1c4384", "#ffffff"].map(hex),
  },
  {
    at: 1.0, // Sunlit Cloud Kingdom
    colors: ["#1764dc", "#479df7", "#9ed5ff", "#eef8ff", "#295da8", "#fff9ee"].map(hex),
  },
];

function samplePalette(up) {
  const u = clamp01(up);
  for (let i = 0; i < PALETTES.length - 1; i++) {
    const a = PALETTES[i];
    const b = PALETTES[i + 1];
    if (u <= b.at) {
      const t = smooth(a.at, b.at, u);
      return a.colors.map((c, idx) => mix(c, b.colors[idx], t));
    }
  }
  return PALETTES[PALETTES.length - 1].colors;
}

// Smooth cosine-interpolated value noise for graceful storybook peaks & clouds
function smoothNoise(x, seed) {
  const xi = Math.floor(x);
  const xf = x - xi;
  const f = xf * xf * (3 - 2 * xf);
  const a = hash(xi + seed * 131);
  const b = hash(xi + 1 + seed * 131);
  return a + (b - a) * f;
}

function fbmAlpine(x, seed) {
  // Blend broad sweeping silhouettes with soft secondary ridges (no jagged sawtooth)
  const n1 = smoothNoise(x * 0.55, seed) * 0.58;
  const n2 = smoothNoise(x * 1.25 + 17.3, seed + 19) * 0.27;
  const n3 = smoothNoise(x * 2.6 + 41.7, seed + 47) * 0.11;
  const n4 = smoothNoise(x * 5.1 + 73.1, seed + 83) * 0.04;
  return n1 + n2 + n3 + n4;
}

const MOUNTAIN_LAYERS = [
  { baseY: 300, amp: 138, freq: 0.0046, seed: 7, depth: 0, inkMix: 0.18, haze: 0.52 },
  { baseY: 346, amp: 126, freq: 0.0056, seed: 29, depth: 1, inkMix: 0.38, haze: 0.38 },
  { baseY: 398, amp: 112, freq: 0.0064, seed: 61, depth: 2, inkMix: 0.60, haze: 0.24 },
  { baseY: 458, amp: 98, freq: 0.0074, seed: 103, depth: 3, inkMix: 0.80, haze: 0.12 },
  { baseY: 526, amp: 82, freq: 0.0085, seed: 167, depth: 4, inkMix: 0.96, haze: 0.02 },
];

function buildMountains(width) {
  const step = 4;
  const count = Math.ceil(width / step) + 3;
  return MOUNTAIN_LAYERS.map((layer) => ({
    ...layer,
    step,
    heights: Array.from({ length: count }, (_, i) =>
      fbmAlpine(i * step * layer.freq, layer.seed),
    ),
  }));
}

// Sculpted Studio-Ghibli style cumulus bank: crisp overlapping billowing domes
// with sunlit ivory crowns and soft periwinkle-sky underside shading.
function drawCumulusBank(
  c,
  W,
  H,
  baseY,
  amp,
  seed,
  driftX,
  topColor,
  midColor,
  shadowColor,
  rimColor,
  alpha,
) {
  if (alpha <= 0.005) return;
  c.save();
  c.globalAlpha = alpha;

  // Build organic overlapping dome centers spanning wider than W for seamless drift
  const spacing = Math.max(46, amp * 1.15);
  const startIdx = Math.floor((-driftX - spacing * 3) / spacing);
  const endIdx = Math.ceil((W - driftX + spacing * 3) / spacing);

  // 1. Sculpted shadow belly (slightly lower & softly shaded)
  c.beginPath();
  c.moveTo(-40, H + 40);
  const domes = [];
  for (let i = startIdx; i <= endIdx; i++) {
    const u1 = hash(i * 1.37 + seed * 19);
    const u2 = hash(i * 2.91 + seed * 43);
    const swell = Math.sin(i * 0.55 + seed) * 0.5 + 0.5;
    const cx = i * spacing + driftX + (u1 - 0.5) * spacing * 0.42;
    const r = amp * (0.48 + 0.58 * u2 + 0.28 * swell);
    const cy = baseY + (u1 - 0.5) * amp * 0.42 - swell * amp * 0.32;
    domes.push({ cx, cy, r });
  }

  // Paint layered dome body with clean silhouette fill
  c.beginPath();
  for (const d of domes) {
    c.moveTo(d.cx + d.r, d.cy);
    c.arc(d.cx, d.cy, d.r, 0, Math.PI * 2);
  }
  c.rect(-40, baseY + amp * 0.15, W + 80, H - baseY + 60);
  const bodyGrad = c.createLinearGradient(0, baseY - amp * 1.3, 0, baseY + amp * 1.35);
  bodyGrad.addColorStop(0, css(topColor, 0.98));
  bodyGrad.addColorStop(0.42, css(midColor, 0.96));
  bodyGrad.addColorStop(1, css(shadowColor, 0.94));
  c.fillStyle = bodyGrad;
  c.fill();

  // 2. Soft backlit crown highlights on upper domes (creates sculptural storybook depth!)
  for (let idx = 0; idx < domes.length; idx++) {
    const d = domes[idx];
    const hlGrad = c.createRadialGradient(
      d.cx - d.r * 0.18,
      d.cy - d.r * 0.36,
      d.r * 0.08,
      d.cx,
      d.cy - d.r * 0.08,
      d.r * 0.95,
    );
    hlGrad.addColorStop(0, css(rimColor, 0.62));
    hlGrad.addColorStop(0.5, css(topColor, 0.28));
    hlGrad.addColorStop(1, css(shadowColor, 0));
    c.fillStyle = hlGrad;
    c.beginPath();
    c.arc(d.cx, d.cy, d.r * 0.98, 0, Math.PI * 2);
    c.fill();
  }

  // 3. Soft recessed belly shading between billowing crests
  const mistGrad = c.createLinearGradient(0, baseY + amp * 0.05, 0, baseY + amp * 1.3);
  mistGrad.addColorStop(0, css(shadowColor, 0));
  mistGrad.addColorStop(0.6, css(shadowColor, 0.24));
  mistGrad.addColorStop(1, css(topColor, 0.35));
  c.fillStyle = mistGrad;
  c.fillRect(0, baseY, W, H - baseY + 10);

  c.restore();
}

class Sky {
  constructor(canvas) {
    this.canvas = canvas;
    this.height = this.target = 0;
    this.still = matchMedia("(prefers-reduced-motion: reduce)");
    this.last = 0;
    this.cachedWidth = 0;
    this.mountains = buildMountains(720);
    document.addEventListener("visibilitychange", () => this.run());
    window.addEventListener("resize", () => {
      this.draw(this.still.matches ? 52000 : performance.now());
    });
  }

  climb(to) {
    this.from = this.height;
    this.target = clamp01(to);
    this.began = performance.now();
    this.scrubbing = false;
    this.run();
  }

  // Real-time 60fps scrubbing while dragging the Magic Rail.
  scrub(to) {
    const clamped = clamp01(to);
    this.scrubbing = true;
    this.height = this.from = this.target = clamped;
    this.draw(this.still.matches ? 52000 : performance.now());
  }

  run() {
    if (this.frame || document.hidden) return;
    const step = (time) => {
      this.frame = null;
      if (document.hidden) return;
      if (time - this.last > 28) {
        this.last = time;
        if (!this.scrubbing) {
          const t = this.still.matches
            ? 1
            : Math.min(1, (time - (this.began ?? 0)) / 1200);
          const ease = 1 - (1 - t) ** 3;
          this.height =
            (this.from ?? 0) + (this.target - (this.from ?? 0)) * ease;
        }
        this.draw(this.still.matches ? 52000 : time);
        if (this.still.matches) return;
      }
      this.frame = requestAnimationFrame(step);
    };
    this.frame = requestAnimationFrame(step);
  }

  draw(time) {
    const { canvas, height: up } = this;
    const ratio = Math.min(2, devicePixelRatio) || 1;
    const W = Math.max(720, Math.round(canvas.clientWidth || window.innerWidth || 720));
    const H = Math.max(596, Math.round(canvas.clientHeight || window.innerHeight || 596));
    const pxW = Math.round(W * ratio);
    const pxH = Math.round(H * ratio);
    if (canvas.width !== pxW || canvas.height !== pxH) {
      canvas.width = pxW;
      canvas.height = pxH;
    }
    if (W > this.cachedWidth) {
      this.cachedWidth = W;
      this.mountains = buildMountains(W);
    }

    const yScale = H / 596;
    const tSec = time / 1000;
    const c = canvas.getContext("2d");
    const [top, upperMid, lowerMid, horizon, ink, rim] = samplePalette(up);

    c.setTransform(ratio, 0, 0, ratio, 0, 0);

    // 1. Multi-stop fairy-tale sky gradient
    let g = c.createLinearGradient(0, 0, 0, H * 0.92);
    g.addColorStop(0, css(top));
    g.addColorStop(0.36, css(upperMid));
    g.addColorStop(0.70, css(lowerMid));
    g.addColorStop(1, css(horizon));
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);

    // 2. Celestial glow (moonlight -> rose-gold sunrise -> warm sun halo)
    const celX = W * (0.76 - up * 0.06);
    const celY = (140 + (1 - up) * 95) * yScale;
    const celR = Math.max(300, W * 0.44);
    const glowColor =
      up < 0.45
        ? mix([155, 205, 255], [255, 215, 195], smooth(0.25, 0.5, up))
        : mix([255, 210, 175], [255, 252, 232], smooth(0.45, 0.85, up));
    g = c.createRadialGradient(celX, celY, 0, celX, celY, celR);
    g.addColorStop(0, css(glowColor, 0.42 + up * 0.14));
    g.addColorStop(0.35, css(glowColor, 0.16));
    g.addColorStop(1, css(glowColor, 0));
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);

    // 3. Fairy-tale Translucent Crescent Moon at low altitudes (0 -> 0.45)
    const moonAlpha = 1 - smooth(0.18, 0.48, up);
    if (moonAlpha > 0.01) {
      const mx = W * 0.80;
      const my = (116 + up * 75) * yScale;
      const mr = 18 * Math.min(1.25, 0.9 + 0.1 * yScale);
      if (!this.moonSprite) {
        const mc = document.createElement("canvas");
        mc.width = 96;
        mc.height = 96;
        const mctx = mc.getContext("2d");
        mctx.fillStyle = "#f4f9ff";
        mctx.beginPath();
        mctx.arc(48, 48, 34, 0, Math.PI * 2);
        mctx.fill();
        mctx.globalCompositeOperation = "destination-out";
        mctx.beginPath();
        mctx.arc(36, 41, 29, 0, Math.PI * 2);
        mctx.fill();
        this.moonSprite = mc;
      }
      c.save();
      c.globalAlpha = moonAlpha * 0.92;
      const halo = c.createRadialGradient(mx, my, mr * 0.4, mx, my, mr * 4.4);
      halo.addColorStop(0, "rgba(220,238,255,0.42)");
      halo.addColorStop(0.5, "rgba(155,198,255,0.12)");
      halo.addColorStop(1, "rgba(155,198,255,0)");
      c.fillStyle = halo;
      c.beginPath();
      c.arc(mx, my, mr * 4.4, 0, Math.PI * 2);
      c.fill();
      const drawSize = mr * 2.82;
      c.drawImage(
        this.moonSprite,
        mx - drawSize / 2,
        my - drawSize / 2,
        drawSize,
        drawSize,
      );
      c.restore();
    }

    // 4. Twinkling starfield + occasional fairy shooting star (0 -> 0.52)
    const starAlpha = 1 - smooth(0.12, 0.54, up);
    if (starAlpha > 0.01) {
      const starCount = Math.round((135 * W) / 720);
      for (let i = 0; i < starCount; i++) {
        const sx = hash(i * 1.13 + 3) * W;
        const sy = hash(i * 1.71 + 9) * (H * 0.58) + up * 70 * yScale;
        const twinkle = 0.62 + 0.38 * Math.sin(tSec * (1.2 + hash(i) * 1.6) + i * 2.1);
        const bright = hash(i + 200) > 0.90;
        const r = bright ? 1.7 : 0.95;
        const a = starAlpha * (0.25 + 0.75 * hash(i + 50)) * (1 - sy / (H * 0.72)) * twinkle;
        if (a <= 0.02) continue;
        c.fillStyle = `rgba(232,244,255,${a})`;
        c.beginPath();
        c.arc(sx, sy, r, 0, Math.PI * 2);
        c.fill();
        // Tiny 4-point storybook star sparkle on brightest stars
        if (bright && a > 0.35) {
          c.strokeStyle = `rgba(235,246,255,${a * 0.55})`;
          c.lineWidth = 0.8;
          c.beginPath();
          c.moveTo(sx - 4.5, sy);
          c.lineTo(sx + 4.5, sy);
          c.moveTo(sx, sy - 4.5);
          c.lineTo(sx, sy + 4.5);
          c.stroke();
        }
      }
      // Gentle periodic shooting star
      const cycle = tSec % 7.5;
      if (cycle < 0.85) {
        const p = cycle / 0.85;
        const sx = W * (0.68 - p * 0.22);
        const sy = H * (0.10 + p * 0.15);
        const tail = 68;
        const sg = c.createLinearGradient(sx, sy, sx + tail, sy - tail * 0.45);
        sg.addColorStop(0, `rgba(255,255,255,${starAlpha * (1 - p) * 0.85})`);
        sg.addColorStop(1, "rgba(180,220,255,0)");
        c.strokeStyle = sg;
        c.lineWidth = 1.6;
        c.beginPath();
        c.moveTo(sx, sy);
        c.lineTo(sx + tail, sy - tail * 0.45);
        c.stroke();
      }
    }

    // 5. Shimmering Silk Aurora Ribbons during Twilight (0.12 -> 0.54)
    const auroraAlpha =
      smooth(0.08, 0.28, up) * (1 - smooth(0.36, 0.58, up));
    if (auroraAlpha > 0.01) {
      c.save();
      c.globalCompositeOperation = "screen";
      for (let band = 0; band < 2; band++) {
        c.beginPath();
        const baseY = (140 + band * 48) * yScale;
        for (let x = 0; x <= W; x += 18) {
          const wave =
            Math.sin(x * 0.0045 + tSec * (0.28 + band * 0.12) + band * 2.1) * 28 +
            Math.cos(x * 0.009 - tSec * 0.18) * 14;
          const y = baseY + wave * yScale;
          if (x === 0) c.moveTo(x, y);
          else c.lineTo(x, y);
        }
        c.lineTo(W, baseY - 120 * yScale);
        c.lineTo(0, baseY - 120 * yScale);
        c.closePath();
        const ag = c.createLinearGradient(0, baseY - 110 * yScale, 0, baseY + 35 * yScale);
        const col = band === 0 ? [102, 232, 218] : [178, 146, 255];
        ag.addColorStop(0, css(col, 0));
        ag.addColorStop(0.55, css(col, auroraAlpha * (band === 0 ? 0.18 : 0.13)));
        ag.addColorStop(1, css(col, 0));
        c.fillStyle = ag;
        c.fill();
      }
      c.restore();
    }

    // 6. Soft Diagonal Sunbeams during Morning & Cloud Kingdom (0.58 -> 1.0)
    const rayAlpha = smooth(0.56, 0.92, up);
    if (rayAlpha > 0.01) {
      c.save();
      c.globalCompositeOperation = "screen";
      for (let i = 0; i < 4; i++) {
        const rx = W * (0.48 + i * 0.15) + Math.sin(tSec * 0.25 + i) * 14;
        const rw = 55 + i * 18;
        const rg = c.createLinearGradient(rx, 0, rx - 140, H * 0.78);
        rg.addColorStop(0, `rgba(255,250,230,${rayAlpha * 0.11})`);
        rg.addColorStop(0.65, `rgba(255,248,225,${rayAlpha * 0.04})`);
        rg.addColorStop(1, "rgba(255,248,225,0)");
        c.fillStyle = rg;
        c.beginPath();
        c.moveTo(rx - rw * 0.4, 0);
        c.lineTo(rx + rw * 0.6, 0);
        c.lineTo(rx - 120 + rw * 1.4, H * 0.8);
        c.lineTo(rx - 180 - rw * 0.2, H * 0.8);
        c.closePath();
        c.fill();
      }
      c.restore();
    }

    // 7. High-altitude Wispy Cirrus Ribbons (visible across dawn -> daylight)
    const cirrusAlpha = smooth(0.32, 0.72, up) * 0.42;
    if (cirrusAlpha > 0.01) {
      c.save();
      for (let i = 0; i < 4; i++) {
        const cy = (92 + i * 44) * yScale;
        const cx = ((i * 290 + tSec * (3.5 + i * 1.1)) % (W + 420)) - 210;
        const cw = 210 + i * 55;
        const ch = 12 + (i % 2) * 6;
        const cg = c.createRadialGradient(cx, cy, 4, cx, cy, cw * 0.55);
        cg.addColorStop(0, css(mix(rim, [255, 255, 255], 0.5), cirrusAlpha * 0.55));
        cg.addColorStop(0.6, css(horizon, cirrusAlpha * 0.2));
        cg.addColorStop(1, css(horizon, 0));
        c.fillStyle = cg;
        c.beginPath();
        c.ellipse(cx, cy, cw * 0.55, ch, -0.04, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    }

    // 8. Smooth Layered Storybook Alpine Mountains with Atmospheric Haze
    const mountainDrop = smooth(0.66, 1.0, up);
    for (const layer of this.mountains) {
      const y =
        (layer.baseY + up * 24 * layer.depth + mountainDrop * (135 + layer.depth * 95)) *
        yScale;
      if (y - layer.amp * 1.2 > H + 40) continue;
      const amp = layer.amp * (0.86 + 0.14 * yScale);
      const baseColor = mix(mix(horizon, lowerMid, 0.35), ink, layer.inkMix);
      const pts = Math.ceil(W / layer.step);

      c.beginPath();
      c.moveTo(0, H + 8);
      for (let i = 0; i <= pts; i++) {
        const px = i * layer.step;
        const py = y - (layer.heights[i] - 0.45) * amp * 1.45;
        c.lineTo(px, py);
      }
      c.lineTo(W, H + 8);
      c.closePath();

      g = c.createLinearGradient(0, y - amp * 0.85, 0, y + amp * 1.25);
      g.addColorStop(0, css(baseColor));
      g.addColorStop(1, css(mix(baseColor, horizon, layer.haze)));
      c.fillStyle = g;
      c.fill();

      // Delicate fairy-tale rim highlight along sunlit mountain ridge
      c.strokeStyle = css(mix(baseColor, rim, 0.55), 0.34 - layer.depth * 0.055);
      c.lineWidth = 1.15;
      c.stroke();

      // Soft atmospheric valley mist veil between distant mountain ranges
      if (layer.depth < 4 && up < 0.88) {
        const mistH = 85 * yScale;
        const mg = c.createLinearGradient(0, y - mistH * 0.2, 0, y + mistH);
        const mistCol = mix(horizon, rim, 0.35);
        mg.addColorStop(0, css(mistCol, 0));
        mg.addColorStop(0.55, css(mistCol, 0.14 * (1 - mountainDrop)));
        mg.addColorStop(1, css(mistCol, 0));
        c.fillStyle = mg;
        c.fillRect(0, y - mistH * 0.2, W, mistH * 1.2);
      }
    }

    // 9. Sculpted Studio-Ghibli Cumulus Cloud Sea (emerges gracefully from 0.54 -> 1.0)
    const cloudEmergence = smooth(0.50, 0.96, up);
    if (cloudEmergence > 0.01) {
      const warmTint = 1 - smooth(0.55, 0.85, up);
      const crownFar = mix([255, 255, 255], [255, 238, 224], warmTint);
      const midFar = mix([225, 240, 255], [244, 218, 222], warmTint);
      const shadFar = mix([168, 206, 248], [186, 174, 218], warmTint);

      // Far sunlit cloud horizon bank
      drawCumulusBank(
        c,
        W,
        H,
        (362 + (1 - cloudEmergence) * 185) * yScale,
        44 * (0.9 + 0.1 * yScale),
        11,
        tSec * 2.2,
        crownFar,
        midFar,
        shadFar,
        [255, 253, 245],
        cloudEmergence * 0.78,
      );

      // Mid-ground rich billowing cumulus sea
      drawCumulusBank(
        c,
        W,
        H,
        (414 + (1 - cloudEmergence) * 215) * yScale,
        58 * (0.9 + 0.12 * yScale),
        37,
        tSec * 4.4,
        [255, 255, 255],
        mix([234, 245, 255], [252, 232, 232], warmTint * 0.6),
        mix([184, 217, 250], [198, 192, 228], warmTint * 0.6),
        [255, 255, 250],
        cloudEmergence * 0.92,
      );

      // Foreground velvety cloud cushion (frames the bottom ready-text cleanly!)
      drawCumulusBank(
        c,
        W,
        H,
        (480 + (1 - cloudEmergence) * 240) * yScale,
        74 * (0.92 + 0.12 * yScale),
        79,
        tSec * 7.2,
        [255, 255, 255],
        [244, 250, 255],
        [208, 231, 252],
        [255, 255, 255],
        cloudEmergence * 0.98,
      );

      // Clean luminous mist floor so dark text on the Ready summit is ultra-crisp
      const floorG = c.createLinearGradient(0, H * 0.76, 0, H);
      floorG.addColorStop(0, "rgba(244,250,255,0)");
      floorG.addColorStop(0.55, `rgba(244,250,255,${0.78 * cloudEmergence})`);
      floorG.addColorStop(1, `rgba(248,252,255,${0.97 * cloudEmergence})`);
      c.fillStyle = floorG;
      c.fillRect(0, H * 0.76, W, H * 0.25);
    }

    // 10. Delicate Floating Fairy Dust / Starlight Motes across all altitudes
    const moteCount = Math.round((22 * W) / 720);
    const moteCol =
      up < 0.35 ? [190, 225, 255] : up < 0.7 ? [255, 232, 190] : [255, 255, 245];
    for (let i = 0; i < moteCount; i++) {
      const mx =
        (hash(i * 3.1 + 11) * W + Math.sin(tSec * 0.4 + i) * 18 + W) % W;
      const my =
        ((hash(i * 5.7 + 23) * H - tSec * (6 + hash(i) * 8)) % H + H) % H;
      const pulse = 0.35 + 0.65 * Math.sin(tSec * 1.4 + i * 1.9);
      const mr = 1.1 + hash(i + 77) * 1.5;
      c.fillStyle = css(moteCol, 0.28 * pulse);
      c.beginPath();
      c.arc(mx, my, mr, 0, Math.PI * 2);
      c.fill();
    }
  }
}
