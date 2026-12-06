import * as THREE from 'three';

export function makeNoise(seed) {
  const perm = new Uint8Array(512);
  const p = new Uint8Array(256);
  let s = (seed >>> 0) || 1;
  const rnd = () => ((s = (s * 1664525 + 0x3c6ef35f) >>> 0) / 4294967296);

  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = (rnd() * (i + 1)) | 0;
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];

  const vals = new Float32Array(256);
  for (let i = 0; i < 256; i++) vals[i] = rnd() * 2 - 1;

  const fade = t => t * t * t * (t * (t * 6 - 15) + 10);

  function n2(x, y) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const X = xi & 255;
    const Y = yi & 255;
    const a = vals[perm[X + perm[Y]]];
    const b = vals[perm[X + 1 + perm[Y]]];
    const c = vals[perm[X + perm[Y + 1]]];
    const d = vals[perm[X + 1 + perm[Y + 1]]];
    const u = fade(xf);
    const v = fade(yf);
    return a + (b - a) * u + (c + (d - c) * u - (a + (b - a) * u)) * v;
  }

  function fbm(x, y, octaves) {
    let sum = 0;
    let amp = 0.5;
    let freq = 1;
    for (let i = 0; i < octaves; i++) {
      sum += amp * n2(x * freq, y * freq);
      freq *= 2.03;
      amp *= 0.5;
    }
    return sum;
  }

  return { n2, fbm, rnd };
}

export function seededRandom(seed) {
  return makeNoise(seed).rnd;
}

const WOOD_TONES = [
  [[150, 92, 52], [86, 48, 24], [1, 0.92, 0.8]],
  [[168, 118, 74], [104, 66, 36], [1, 0.95, 0.86]],
  [[128, 80, 48], [66, 38, 22], [1, 0.9, 0.78]],
  [[140, 96, 62], [80, 52, 32], [0.98, 0.94, 0.88]]
];

export function makeDeskTextures(desk, maxWidth) {
  const W = desk.W;
  const H = desk.H;
  const style = desk.style || 'classic';
  const cw = Math.min(maxWidth || 2048, 2048);
  const ch = Math.round((cw * H) / W);
  const pxPerCm = cw / W;
  const noise = makeNoise(desk.seed * 7919 + 13);
  const rnd = noise.rnd;
  const tone =
    style === 'exam'
      ? [[212, 186, 144], [176, 145, 104], [1, 0.98, 0.92]]
      : style === 'library'
        ? [[244, 241, 234], [222, 217, 208], [1, 1, 0.99]]
        : style === 'staffroom'
          ? [[225, 215, 195], [208, 198, 178], [1, 0.99, 0.97]]
          : WOOD_TONES[desk.tone || 0];

  const col = new Float32Array(cw * ch * 3);
  const height = new Float32Array(cw * ch);
  const rough = new Float32Array(cw * ch);
  const makePlanks = () =>
    Array.from({ length: 3 }, () => [rnd() * 100, rnd() * 100, 0.85 + rnd() * 0.3, rnd() * 0.4 - 0.2]);
  const planks = makePlanks();
  const planksR = style === 'double' ? makePlanks() : planks;
  const toneR = style === 'double' ? WOOD_TONES[1] : tone;

  for (let y = 0; y < ch; y++) {
    const cy = y / pxPerCm;
    const pIdx = Math.min(2, Math.floor((y / ch) * 3));
    const py = cy - (pIdx * H) / 3;
    for (let x = 0; x < cw; x++) {
      const cx = x / pxPerCm;
      const idx = y * cw + x;

      if (style === 'staffroom') {
        const micro = noise.n2(cx * 3.8, cy * 3.8);
        const fleck = noise.n2(cx * 8.5 + 17, cy * 8.5 + 31) > 0.68 ? -11 : noise.n2(cx * 7.2 + 9, cy * 7.2) > 0.72 ? 8 : 0;
        const g = 0.35 + micro * 0.25;
        col[idx * 3] = tone[0][0] + (tone[1][0] - tone[0][0]) * g + fleck;
        col[idx * 3 + 1] = tone[0][1] + (tone[1][1] - tone[0][1]) * g + fleck;
        col[idx * 3 + 2] = tone[0][2] + (tone[1][2] - tone[0][2]) * g + fleck;
        height[idx] = micro * 0.03;
        rough[idx] = 0.16 + Math.abs(micro) * 0.05;
        continue;
      }

      const rightHalf = style === 'double' && cx >= W * 0.5;
      const [ox, oy, shade, tilt] = (rightHalf ? planksR : planks)[pIdx];
      const activeTone = rightHalf ? toneR : tone;
      const warp = noise.fbm(cx * 0.012 + ox, py * 0.08 + oy, 4) * 4;
      const ringVal = py * 0.9 + warp + Math.sin(cx * 0.02 + ox) * 0.5 + cx * tilt * 0.015;
      const frac = ringVal - Math.floor(ringVal);
      const ring = Math.max(0, Math.sin(frac * Math.PI)) ** 4;
      const fine = noise.n2(cx * 0.9 + ox, py * 3.2) * 0.5 + noise.n2(cx * 2.5 + oy, py * 9) * 0.25;
      const broad = noise.fbm(cx * 0.012 + oy, py * 1.1 + ox, 3);
      const pores = noise.n2(cx * 1.2, py * 22 + ox);

      if (style === 'exam') {
        const g = Math.max(0, Math.min(1, 0.36 + ring * 0.14 + fine * 0.04 + broad * 0.16));
        col[idx * 3] = tone[0][0] + (tone[1][0] - tone[0][0]) * g;
        col[idx * 3 + 1] = tone[0][1] + (tone[1][1] - tone[0][1]) * g;
        col[idx * 3 + 2] = tone[0][2] + (tone[1][2] - tone[0][2]) * g;
        height[idx] = -ring * 0.08 + fine * 0.04;
        rough[idx] = 0.58 + fine * 0.08;
      } else if (style === 'library') {
        const g = Math.max(0, Math.min(1, 0.28 + ring * 0.22 + fine * 0.05 + broad * 0.18));
        col[idx * 3] = tone[0][0] + (tone[1][0] - tone[0][0]) * g;
        col[idx * 3 + 1] = tone[0][1] + (tone[1][1] - tone[0][1]) * g;
        col[idx * 3 + 2] = tone[0][2] + (tone[1][2] - tone[0][2]) * g;
        height[idx] = -ring * 0.06 + fine * 0.02;
        rough[idx] = 0.08 + fine * 0.03;
      } else {
        let g = 0.42 + ring * 0.32 + fine * 0.05 + broad * 0.3 + (pores > 0.6 ? 0.04 : 0);
        g = Math.max(0, Math.min(1, g));
        const c0 = activeTone[0];
        const c1 = activeTone[1];
        col[idx * 3] = (c0[0] + (c1[0] - c0[0]) * g) * shade;
        col[idx * 3 + 1] = (c0[1] + (c1[1] - c0[1]) * g) * shade;
        col[idx * 3 + 2] = (c0[2] + (c1[2] - c0[2]) * g) * shade;
        height[idx] = -ring * 0.25 + fine * 0.08 + (pores > 0.6 ? -0.25 : 0);
        rough[idx] = 0.3 + fine * 0.05;
      }
    }
  }

  // Hand-worn bright spots, edge wear & specialty borders
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const u = x / cw;
      const v = y / ch;
      const idx = y * cw + x;

      if (style === 'staffroom') {
        const edgeCm = Math.min(x / pxPerCm, y / pxPerCm, (cw - 1 - x) / pxPerCm, (ch - 1 - y) / pxPerCm);
        if (edgeCm < 1.1) {
          const streak = noise.n2(x * 0.25, y * 0.25) * 14;
          const b = edgeCm > 0.92 ? 128 : 190 + streak;
          col[idx * 3] = b;
          col[idx * 3 + 1] = b + 3;
          col[idx * 3 + 2] = b + 8;
          height[idx] += edgeCm > 0.92 ? -0.6 : 0.35;
          rough[idx] = 0.24;
        }
        continue;
      }

      if (style === 'exam') {
        const edge = Math.min(u, v, 1 - u, 1 - v);
        if (edge < 0.05) {
          const e = 1 - edge / 0.05;
          col[idx * 3] += e * 10;
          col[idx * 3 + 1] += e * 10;
          col[idx * 3 + 2] += e * 8;
          rough[idx] += e * 0.14;
        }
        continue;
      }

      if (style === 'library') {
        const edge = Math.min(u, v, 1 - u, 1 - v);
        if (edge < 0.025) {
          const e = 1 - edge / 0.025;
          col[idx * 3] -= e * 18;
          col[idx * 3 + 1] -= e * 22;
          col[idx * 3 + 2] -= e * 26;
          rough[idx] += e * 0.14;
        }
        continue;
      }

      const wear =
        Math.max(0, 1 - Math.hypot((u - 0.28) * 1.6, (v - 0.72) * 1.4)) +
        Math.max(0, 1 - Math.hypot((u - 0.72) * 1.6, (v - 0.72) * 1.4));
      const f = noise.fbm(x * 0.01, y * 0.01, 3);
      const wVal = Math.max(0, Math.min(1, wear * 0.7 + f * 0.6));
      col[idx * 3] += wVal * 14;
      col[idx * 3 + 1] += wVal * 12;
      col[idx * 3 + 2] += wVal * 10;
      rough[idx] += wVal * 0.28;

      const edge = Math.min(u, v, 1 - u, 1 - v);
      if (edge < 0.04) {
        const e = 1 - edge / 0.04;
        col[idx * 3] *= 1 - e * 0.25;
        col[idx * 3 + 1] *= 1 - e * 0.27;
        col[idx * 3 + 2] *= 1 - e * 0.3;
        rough[idx] += e * 0.1;
      }
    }
  }

  // Plank seams (classic & double bench)
  if (style === 'classic' || style === 'double') {
    for (let p = 1; p < 3; p++) {
      const sy = Math.round((p * ch) / 3);
      for (let dy = -2; dy <= 2; dy++) {
        const y = sy + dy;
        if (y < 0 || y >= ch) continue;
        const s = 1 - Math.abs(dy) / 3;
        for (let x = 0; x < cw; x++) {
          const yOff = style === 'double' && x >= cw / 2 ? Math.min(ch - 1, Math.max(0, y + 6)) : y;
          const idx = yOff * cw + x;
          height[idx] -= s * 1.2;
          col[idx * 3] *= 1 - s * 0.5;
          col[idx * 3 + 1] *= 1 - s * 0.5;
          col[idx * 3 + 2] *= 1 - s * 0.5;
          rough[idx] += s * 0.2;
        }
      }
    }
  }

  // Center bench-join gap down the middle for Double Bench
  if (style === 'double') {
    const mid = Math.round(cw / 2);
    for (let dx = -3; dx <= 3; dx++) {
      const x = mid + dx;
      if (x < 0 || x >= cw) continue;
      const s = 1 - Math.abs(dx) / 4;
      for (let y = 0; y < ch; y++) {
        const idx = y * cw + x;
        height[idx] -= s * 2.2;
        col[idx * 3] *= 1 - s * 0.72;
        col[idx * 3 + 1] *= 1 - s * 0.72;
        col[idx * 3 + 2] *= 1 - s * 0.72;
        rough[idx] = Math.min(0.95, rough[idx] + s * 0.35);
      }
    }
  }

  // Scratches
  const scratch = (sx, sy, len, ang, strength) => {
    const steps = Math.ceil(len);
    let x = sx;
    let y = sy;
    let a = ang;
    for (let i = 0; i < steps; i++) {
      a += (rnd() - 0.5) * 0.04;
      x += Math.cos(a);
      y += Math.sin(a);
      const ix = x | 0;
      const iy = y | 0;
      if (ix < 1 || iy < 1 || ix >= cw - 1 || iy >= ch - 1) break;
      const idx = iy * cw + ix;
      height[idx] -= strength;
      rough[idx] = Math.min(0.9, rough[idx] + (style === 'library' ? 0.18 : 0.25));
      if (style === 'library') {
        col[idx * 3] -= 16 * strength;
        col[idx * 3 + 1] -= 17 * strength;
        col[idx * 3 + 2] -= 15 * strength;
      } else {
        col[idx * 3] += 18 * strength;
        col[idx * 3 + 1] += 16 * strength;
        col[idx * 3 + 2] += 12 * strength;
      }
    }
  };
  const scratchCount = style === 'library' ? 24 : style === 'staffroom' ? 8 : style === 'exam' ? 35 : style === 'double' ? 190 : 160;
  for (let i = 0; i < scratchCount; i++) {
    scratch(rnd() * cw, rnd() * ch, 16 + rnd() * (style === 'library' ? 75 : 210), rnd() * Math.PI * 2, (style === 'library' || style === 'staffroom' ? 0.2 : 0.3) + rnd() * 0.45);
  }

  const makeCanvas = draw => {
    const c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(cw, ch);
    draw(img.data);
    ctx.putImageData(img, 0, 0);
    return c;
  };

  const colorCanvas = makeCanvas(data => {
    for (let i = 0; i < cw * ch; i++) {
      data[i * 4] = Math.min(255, col[i * 3] * tone[2][0]);
      data[i * 4 + 1] = Math.min(255, col[i * 3 + 1] * tone[2][1]);
      data[i * 4 + 2] = Math.min(255, col[i * 3 + 2] * tone[2][2]);
      data[i * 4 + 3] = 255;
    }
  });

  const carveCanvas = document.createElement('canvas');
  carveCanvas.width = cw;
  carveCanvas.height = ch;
  const carveCtx = carveCanvas.getContext('2d');
  carveCtx.fillStyle = '#000';
  carveCtx.fillRect(0, 0, cw, ch);

  const colorCtx = colorCanvas.getContext('2d');
  const roughCanvas = makeCanvas(data => {
    for (let i = 0; i < cw * ch; i++) {
      const v = Math.min(255, rough[i] * 255);
      data[i * 4] = v;
      data[i * 4 + 1] = v;
      data[i * 4 + 2] = v;
      data[i * 4 + 3] = 255;
    }
  });
  const roughCtx = roughCanvas.getContext('2d');

  const CARVE_GLYPHS = {
    A: [[[0, 1], [0.5, 0], [1, 1]], [[0.18, 0.64], [0.82, 0.64]]],
    B: [[[0, 0], [0, 1]], [[0, 0], [0.68, 0], [0.88, 0.16], [0.82, 0.42], [0, 0.48], [0.86, 0.56], [0.92, 0.82], [0.7, 1], [0, 1]]],
    C: [[[0.92, 0.18], [0.58, 0], [0.2, 0.12], [0, 0.5], [0.2, 0.88], [0.58, 1], [0.92, 0.82]]],
    D: [[[0, 0], [0, 1]], [[0, 0], [0.62, 0.04], [0.92, 0.28], [0.92, 0.72], [0.62, 0.96], [0, 1]]],
    E: [[[0.9, 0], [0, 0], [0, 1], [0.9, 1]], [[0, 0.48], [0.68, 0.48]]],
    F: [[[0.9, 0], [0, 0], [0, 1]], [[0, 0.48], [0.7, 0.48]]],
    G: [[[0.88, 0.2], [0.56, 0], [0.18, 0.12], [0, 0.5], [0.18, 0.88], [0.62, 1], [0.92, 0.82], [0.92, 0.52], [0.54, 0.52]]],
    H: [[[0, 0], [0, 1]], [[0.92, 0], [0.92, 1]], [[0, 0.48], [0.92, 0.48]]],
    I: [[[0.2, 0], [0.8, 0]], [[0.5, 0], [0.5, 1]], [[0.2, 1], [0.8, 1]]],
    K: [[[0, 0], [0, 1]], [[0.9, 0], [0.02, 0.52], [0.92, 1]]],
    L: [[[0, 0], [0, 1], [0.88, 1]]],
    M: [[[0, 1], [0, 0], [0.5, 0.62], [1, 0], [1, 1]]],
    N: [[[0, 1], [0, 0], [0.92, 1], [0.92, 0]]],
    O: [[[0.5, 0], [0.14, 0.16], [0, 0.5], [0.14, 0.86], [0.5, 1], [0.86, 0.86], [1, 0.5], [0.86, 0.16], [0.5, 0]]],
    R: [[[0, 1], [0, 0], [0.7, 0], [0.9, 0.18], [0.8, 0.46], [0, 0.5]], [[0.38, 0.48], [0.92, 1]]],
    S: [[[0.88, 0.16], [0.56, 0], [0.16, 0.08], [0.1, 0.34], [0.5, 0.48], [0.88, 0.62], [0.86, 0.88], [0.48, 1], [0.08, 0.85]]],
    U: [[[0, 0], [0, 0.78], [0.24, 1], [0.72, 1], [0.94, 0.78], [0.94, 0]]],
    V: [[[0, 0], [0.5, 1], [1, 0]]],
    X: [[[0, 0], [0.94, 1]], [[0.94, 0], [0, 1]]],
    a: [[[0.2, 0.44], [0.65, 0.38], [0.85, 0.58], [0.85, 1]], [[0.85, 0.68], [0.24, 0.65], [0.1, 0.82], [0.28, 1], [0.82, 0.92]]],
    l: [[[0.45, 0], [0.45, 0.92], [0.68, 1]]],
    m: [[[0, 0.42], [0, 1]], [[0, 0.54], [0.26, 0.38], [0.5, 0.56], [0.5, 1]], [[0.5, 0.54], [0.76, 0.38], [1, 0.56], [1, 1]]],
    o: [[[0.5, 0.4], [0.16, 0.52], [0.12, 0.74], [0.28, 0.98], [0.72, 0.98], [0.88, 0.74], [0.84, 0.52], [0.5, 0.4]]],
    '0': [[[0.5, 0], [0.16, 0.16], [0.1, 0.5], [0.16, 0.86], [0.5, 1], [0.84, 0.86], [0.9, 0.5], [0.84, 0.16], [0.5, 0]]],
    '1': [[[0.26, 0.2], [0.56, 0], [0.56, 1]], [[0.22, 1], [0.86, 1]]],
    '2': [[[0.14, 0.22], [0.46, 0], [0.84, 0.12], [0.86, 0.38], [0.1, 1], [0.9, 1]]],
    '6': [[[0.8, 0.06], [0.4, 0], [0.14, 0.3], [0.12, 0.82], [0.44, 1], [0.84, 0.88], [0.86, 0.58], [0.46, 0.46], [0.14, 0.62]]],
    '7': [[[0.08, 0], [0.9, 0], [0.34, 1]]],
    '9': [[[0.86, 0.38], [0.52, 0.52], [0.14, 0.4], [0.14, 0.12], [0.5, 0], [0.86, 0.14], [0.88, 0.72], [0.52, 1], [0.18, 0.9]]],
    '.': [[[0.42, 0.88], [0.52, 0.98], [0.38, 0.98]]],
    '*': [[[0.5, 0.06], [0.5, 0.56]], [[0.2, 0.2], [0.8, 0.42]], [[0.8, 0.2], [0.2, 0.42]]],
    '+': [[[0.5, 0.2], [0.5, 0.8]], [[0.2, 0.5], [0.8, 0.5]]],
    '-': [[[0.2, 0.5], [0.8, 0.5]]],
    '♥': [[[0.5, 0.92], [0.08, 0.48], [0.08, 0.2], [0.3, 0.06], [0.5, 0.28], [0.7, 0.06], [0.92, 0.2], [0.92, 0.48], [0.5, 0.92]]],
    ' ': []
  };

  const carveText = (txt, tx, ty, size, rot) => {
    const chW = size * 0.62;
    const chH = size * 0.95;
    const gap = size * 0.24;
    const step = chW + gap;
    const totalW = Math.max(0, txt.length * step - gap);
    const cosR = Math.cos(rot);
    const sinR = Math.sin(rot);

    const toDeskPx = (lx, ly) => [
      (tx + lx * cosR - ly * sinR) * pxPerCm,
      (ty + lx * sinR + ly * cosR) * pxPerCm
    ];

    const tracePath = (ctx, pts) => {
      ctx.beginPath();
      pts.forEach(([x, y], idx) => (idx ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    };

    for (let ci = 0; ci < txt.length; ci++) {
      const ch = txt[ci];
      const strokes = CARVE_GLYPHS[ch] || CARVE_GLYPHS[ch.toUpperCase()] || [];
      if (!strokes.length) continue;

      const ox = -totalW / 2 + ci * step;
      const oy = -chH / 2 + (rnd() - 0.5) * size * 0.1;
      const tilt = (rnd() - 0.5) * 0.14;
      const scaleW = chW * (0.9 + rnd() * 0.2);

      for (const poly of strokes) {
        const passes = rnd() < 0.48 ? 2 : 1;
        for (let pass = 0; pass < passes; pass++) {
          const jitterOff = pass === 0 ? 0 : (rnd() - 0.5) * 0.05 * size;
          const pts = [];
          for (let i = 0; i < poly.length; i++) {
            const [nx, ny] = poly[i];
            const over = i === poly.length - 1 ? (rnd() - 0.5) * 0.08 : 0;
            const prev = i > 0 ? poly[i - 1] : null;
            if (prev) {
              // Subdivide straight strokes so wood grain slightly wobbles the rounder point
              const subs = 3;
              for (let s = 1; s < subs; s++) {
                const t = s / subs;
                const mx = prev[0] + (nx - prev[0]) * t + (rnd() - 0.5) * 0.045;
                const my = prev[1] + (ny - prev[1]) * t + (rnd() - 0.5) * 0.045;
                pts.push(
                  toDeskPx(
                    ox + mx * scaleW + (my - 0.5) * size * tilt + jitterOff,
                    oy + my * chH + jitterOff * 0.6
                  )
                );
              }
            }
            pts.push(
              toDeskPx(
                ox + (nx + over) * scaleW + (ny - 0.5) * size * tilt + jitterOff,
                oy + (ny + over * 0.5) * chH + jitterOff * 0.6
              )
            );
          }

          // Needle gouge depth (carve heightmap)
          carveCtx.save();
          carveCtx.lineCap = 'round';
          carveCtx.lineJoin = 'round';
          carveCtx.lineWidth = 0.072 * pxPerCm;
          carveCtx.strokeStyle = 'rgba(255,255,255,0.34)';
          tracePath(carveCtx, pts);
          carveCtx.lineWidth = 0.036 * pxPerCm;
          carveCtx.strokeStyle = '#ffffff';
          tracePath(carveCtx, pts);
          carveCtx.restore();

          // Torn varnish pale-wood lip + deep scratched shadow groove
          colorCtx.save();
          colorCtx.lineCap = 'round';
          colorCtx.lineJoin = 'round';
          colorCtx.translate(0.024 * pxPerCm, 0.024 * pxPerCm);
          colorCtx.lineWidth = 0.032 * pxPerCm;
          colorCtx.strokeStyle = 'rgba(232,190,136,0.48)';
          tracePath(colorCtx, pts);
          colorCtx.restore();

          colorCtx.save();
          colorCtx.lineCap = 'round';
          colorCtx.lineJoin = 'round';
          colorCtx.lineWidth = 0.04 * pxPerCm;
          colorCtx.strokeStyle = pass === 0 ? 'rgba(34,16,6,0.62)' : 'rgba(54,28,12,0.42)';
          tracePath(colorCtx, pts);
          colorCtx.restore();

          // Matte raw wood roughness inside the needle scratch
          roughCtx.save();
          roughCtx.lineCap = 'round';
          roughCtx.lineJoin = 'round';
          roughCtx.lineWidth = 0.056 * pxPerCm;
          roughCtx.strokeStyle = '#ececec';
          tracePath(roughCtx, pts);
          roughCtx.restore();

          // Tiny rounder needle stab dot where the compass starts a stroke
          if (pass === 0 && rnd() < 0.35 && pts.length) {
            const [sx, sy] = pts[0];
            carveCtx.fillStyle = '#fff';
            carveCtx.beginPath();
            carveCtx.arc(sx, sy, 0.032 * pxPerCm, 0, Math.PI * 2);
            carveCtx.fill();
            colorCtx.fillStyle = 'rgba(28,12,4,0.65)';
            colorCtx.beginPath();
            colorCtx.arc(sx, sy, 0.026 * pxPerCm, 0, Math.PI * 2);
            colorCtx.fill();
          }
        }
      }
    }
  };

  const drawInkPath = (pts, stroke, lw) => {
    colorCtx.save();
    colorCtx.strokeStyle = stroke;
    colorCtx.lineWidth = lw * pxPerCm;
    colorCtx.lineCap = 'round';
    colorCtx.lineJoin = 'round';
    colorCtx.globalAlpha = 0.55;
    colorCtx.beginPath();
    pts.forEach(([x, y], i) => (i ? colorCtx.lineTo(x * pxPerCm, y * pxPerCm) : colorCtx.moveTo(x * pxPerCm, y * pxPerCm)));
    colorCtx.stroke();
    colorCtx.restore();

    roughCtx.save();
    roughCtx.strokeStyle = '#555';
    roughCtx.lineWidth = lw * pxPerCm;
    roughCtx.globalAlpha = 0.5;
    roughCtx.beginPath();
    pts.forEach(([x, y], i) => (i ? roughCtx.lineTo(x * pxPerCm, y * pxPerCm) : roughCtx.moveTo(x * pxPerCm, y * pxPerCm)));
    roughCtx.stroke();
    roughCtx.restore();
  };

  const inkBlot = (bx, by, rad, tint) => {
    for (let i = 0; i < 18; i++) {
      const a = rnd() * Math.PI * 2;
      const d = rnd() * rad;
      colorCtx.fillStyle = tint;
      colorCtx.globalAlpha = 0.18 + rnd() * 0.2;
      colorCtx.beginPath();
      colorCtx.ellipse(
        (bx + Math.cos(a) * d) * pxPerCm,
        (by + Math.sin(a) * d) * pxPerCm,
        (0.2 + rnd() * rad * 0.5) * pxPerCm,
        (0.2 + rnd() * rad * 0.4) * pxPerCm,
        rnd() * 3, 0, 7
      );
      colorCtx.fill();
    }
    colorCtx.globalAlpha = 1;
    roughCtx.fillStyle = '#3a3a3a';
    roughCtx.globalAlpha = 0.6;
    roughCtx.beginPath();
    roughCtx.arc(bx * pxPerCm, by * pxPerCm, rad * 0.9 * pxPerCm, 0, 7);
    roughCtx.fill();
    roughCtx.globalAlpha = 1;
  };

  if (style === 'library') {
    // Small handwritten blue-pen debate in the corner
    colorCtx.save();
    colorCtx.translate(W * 0.78 * pxPerCm, H * 0.84 * pxPerCm);
    colorCtx.rotate(-0.07);
    colorCtx.font = `italic 600 ${Math.round(1.65 * pxPerCm)}px "Kalam", "Comic Sans MS", cursive`;
    colorCtx.fillStyle = 'rgba(22, 54, 158, 0.78)';
    colorCtx.textAlign = 'center';
    colorCtx.textBaseline = 'middle';
    colorCtx.fillText('Rolando or messi ?', 0, 0);
    colorCtx.strokeStyle = 'rgba(22, 54, 158, 0.45)';
    colorCtx.lineWidth = 0.055 * pxPerCm;
    colorCtx.beginPath();
    colorCtx.moveTo(-6.2 * pxPerCm, 1.05 * pxPerCm);
    colorCtx.quadraticCurveTo(0, 0.8 * pxPerCm, 6.2 * pxPerCm, 1.0 * pxPerCm);
    colorCtx.stroke();
    colorCtx.restore();
  } else if (style === 'staffroom') {
    // Attendance ruling lines & red-ink correction ticks
    colorCtx.save();
    colorCtx.strokeStyle = 'rgba(130, 138, 150, 0.22)';
    colorCtx.lineWidth = 0.04 * pxPerCm;
    for (let r = 0; r < 5; r++) {
      const y = (H * 0.7 + r * 1.4) * pxPerCm;
      colorCtx.beginPath();
      colorCtx.moveTo(W * 0.1 * pxPerCm, y);
      colorCtx.lineTo(W * 0.28 * pxPerCm, y);
      colorCtx.stroke();
    }
    colorCtx.restore();
    drawInkPath([[W * 0.14, H * 0.72], [W * 0.155, H * 0.745], [W * 0.19, H * 0.69]], '#b82520', 0.12);
    drawInkPath([[W * 0.21, H * 0.75], [W * 0.225, H * 0.775], [W * 0.255, H * 0.72]], '#b82520', 0.12);

    // Two overlapping chai cup rings
    for (const [cx, cy, rad, al] of [[W * 0.82, H * 0.26, 2.9, 0.24], [W * 0.78, H * 0.31, 2.7, 0.17]]) {
      colorCtx.strokeStyle = `rgba(112, 62, 24, ${al})`;
      colorCtx.lineWidth = 0.28 * pxPerCm;
      colorCtx.beginPath();
      colorCtx.arc(cx * pxPerCm, cy * pxPerCm, rad * pxPerCm, 0, 7);
      colorCtx.stroke();
      roughCtx.strokeStyle = 'rgba(140,140,140,0.45)';
      roughCtx.lineWidth = 0.28 * pxPerCm;
      roughCtx.beginPath();
      roughCtx.arc(cx * pxPerCm, cy * pxPerCm, rad * pxPerCm, 0, 7);
      roughCtx.stroke();
    }

    // Light chalk smudge
    const g = colorCtx.createRadialGradient(W * 0.18 * pxPerCm, H * 0.22 * pxPerCm, 0.2 * pxPerCm, W * 0.18 * pxPerCm, H * 0.22 * pxPerCm, 3.8 * pxPerCm);
    g.addColorStop(0, 'rgba(255,255,255,0.38)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    colorCtx.fillStyle = g;
    colorCtx.beginPath();
    colorCtx.arc(W * 0.18 * pxPerCm, H * 0.22 * pxPerCm, 3.8 * pxPerCm, 0, 7);
    colorCtx.fill();
  } else if (style === 'exam') {
    // Masking-tape seat sticker in top corner + faint wiped pencil notes
    colorCtx.save();
    colorCtx.translate(W * 0.84 * pxPerCm, H * 0.14 * pxPerCm);
    colorCtx.rotate(0.04);
    colorCtx.fillStyle = 'rgba(244, 238, 218, 0.9)';
    colorCtx.fillRect(-5.4 * pxPerCm, -1.7 * pxPerCm, 10.8 * pxPerCm, 3.4 * pxPerCm);
    colorCtx.strokeStyle = 'rgba(120, 105, 80, 0.28)';
    colorCtx.lineWidth = 0.05 * pxPerCm;
    colorCtx.strokeRect(-5.4 * pxPerCm, -1.7 * pxPerCm, 10.8 * pxPerCm, 3.4 * pxPerCm);
    colorCtx.font = `700 ${Math.round(1.2 * pxPerCm)}px "IBM Plex Mono", monospace`;
    colorCtx.fillStyle = 'rgba(30, 30, 32, 0.82)';
    colorCtx.textAlign = 'center';
    colorCtx.textBaseline = 'middle';
    colorCtx.fillText('SEAT NO. 14', 0, 0);
    colorCtx.restore();

    colorCtx.save();
    colorCtx.translate(W * 0.18 * pxPerCm, H * 0.82 * pxPerCm);
    colorCtx.rotate(-0.05);
    colorCtx.font = `${Math.round(1.05 * pxPerCm)}px "Kalam", cursive`;
    colorCtx.fillStyle = 'rgba(65, 65, 70, 0.26)';
    colorCtx.fillText('F = ma   v² - u² = 2as', 0, 0);
    colorCtx.restore();
  } else {
    const labels = ['BFF GOURAV', 'KDU mama', 'Roll No. 69', '10 B', 'EXAM KAB HAI', 'SACHIN 100*', 'BOARDS 2027', 'A ♥ S'];
    const spots = [[0.16, 0.2], [0.81, 0.82], [0.84, 0.18], [0.18, 0.86], [0.56, 0.12], [0.45, 0.9], [0.11, 0.52], [0.91, 0.5]];
    labels.forEach((txt, i) => {
      const [u, v] = spots[i];
      carveText(txt, u * W, v * H, 1.5 + rnd() * 0.85, (rnd() - 0.5) * 0.52);
    });

    // Compass gouge arcs
    for (let i = 0; i < 3; i++) {
      const cx = (0.15 + rnd() * 0.7) * W;
      const cy = (0.15 + rnd() * 0.7) * H;
      const rad = 1.2 + rnd() * 2.5;
      carveCtx.strokeStyle = '#999';
      carveCtx.lineWidth = 0.05 * pxPerCm;
      carveCtx.beginPath();
      carveCtx.arc(cx * pxPerCm, cy * pxPerCm, rad * pxPerCm, 0, Math.PI * (1.2 + rnd()));
      carveCtx.stroke();

      colorCtx.strokeStyle = 'rgba(220,175,125,0.4)';
      colorCtx.lineWidth = 0.04 * pxPerCm;
      colorCtx.beginPath();
      colorCtx.arc(cx * pxPerCm, cy * pxPerCm, rad * pxPerCm, 0, Math.PI * (1.2 + rnd()));
      colorCtx.stroke();

      carveCtx.fillStyle = '#fff';
      carveCtx.beginPath();
      carveCtx.arc(cx * pxPerCm, cy * pxPerCm, 0.08 * pxPerCm, 0, 7);
      carveCtx.fill();

      colorCtx.fillStyle = 'rgba(20,10,4,0.8)';
      colorCtx.beginPath();
      colorCtx.arc(cx * pxPerCm, cy * pxPerCm, 0.07 * pxPerCm, 0, 7);
      colorCtx.fill();
    }

    // Tic-tac-toe grid
    const gx = W * 0.66;
    const gy = H * 0.3;
    for (let k = 1; k < 3; k++) {
      drawInkPath([[gx + k * 1.4, gy], [gx + k * 1.4 + 0.1, gy + 4.2]], '#1d3c9c', 0.06);
      drawInkPath([[gx, gy + k * 1.4], [gx + 4.2, gy + k * 1.4 - 0.1]], '#1d3c9c', 0.06);
    }
    drawInkPath([[gx + 0.3, gy + 0.3], [gx + 1.1, gy + 1.1]], '#1d3c9c', 0.06);
    drawInkPath([[gx + 1.1, gy + 0.3], [gx + 0.3, gy + 1.1]], '#1d3c9c', 0.06);

    // Pen scribble test
    const scribble = [];
    let sx = W * 0.3;
    let sy = H * 0.35;
    for (let i = 0; i < 40; i++) {
      sx += Math.cos(i * 0.7) * 0.5 + 0.15;
      sy += Math.sin(i * 1.3) * 0.35;
      scribble.push([sx, sy]);
    }
    drawInkPath(scribble, '#16307a', 0.05);

    inkBlot(W * (0.35 + rnd() * 0.3), H * (0.68 + rnd() * 0.15), 1.1, '#162a75');
    inkBlot(W * 0.9, H * 0.38, 0.6, '#0d1a4a');

    colorCtx.strokeStyle = 'rgba(255,240,220,0.12)';
    colorCtx.lineWidth = 0.35 * pxPerCm;
    colorCtx.beginPath();
    colorCtx.arc(W * 0.9 * pxPerCm, H * 0.75 * pxPerCm, 3.4 * pxPerCm, 0, 7);
    colorCtx.stroke();

    roughCtx.strokeStyle = 'rgba(200,200,200,0.5)';
    roughCtx.lineWidth = 0.35 * pxPerCm;
    roughCtx.beginPath();
    roughCtx.arc(W * 0.9 * pxPerCm, H * 0.75 * pxPerCm, 3.4 * pxPerCm, 0, 7);
    roughCtx.stroke();
  }

  const carveData = carveCtx.getImageData(0, 0, cw, ch).data;
  for (let i = 0; i < cw * ch; i++) {
    height[i] -= (carveData[i * 4] / 255) * 2.2;
  }

  const normalCanvas = makeCanvas(data => {
    const strength = 2.2;
    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        const idx = y * cw + x;
        const hL = height[y * cw + Math.max(0, x - 1)];
        const hR = height[y * cw + Math.min(cw - 1, x + 1)];
        const hU = height[Math.max(0, y - 1) * cw + x];
        const hD = height[Math.min(ch - 1, y + 1) * cw + x];
        const dx = (hL - hR) * strength;
        const dy = (hD - hU) * strength;
        const len = Math.hypot(dx, dy, 1);
        data[idx * 4] = ((dx / len) * 0.5 + 0.5) * 255;
        data[idx * 4 + 1] = ((dy / len) * 0.5 + 0.5) * 255;
        data[idx * 4 + 2] = ((1 / len) * 0.5 + 0.5) * 255;
        data[idx * 4 + 3] = 255;
      }
    }
  });

  const toTex = (canvas, isSRGB) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = 8;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  };

  return {
    map: toTex(colorCanvas, true),
    roughnessMap: toTex(roughCanvas, false),
    normalMap: toTex(normalCanvas, false)
  };
}

export function makeFloorTextures() {
  const size = 1024;
  const noise = makeNoise(99);
  const rnd = noise.rnd;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const v = noise.fbm(x * 0.01, y * 0.01, 4) * 18 + noise.n2(x * 0.3, y * 0.3) * 6;
      const idx = (y * size + x) * 4;
      img.data[idx] = 150 + v;
      img.data[idx + 1] = 146 + v;
      img.data[idx + 2] = 138 + v;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const chips = ['#e8e2d6', '#3b3936', '#8e8172', '#b9a48a', '#d9d4cb', '#6a5d50', '#a7743f'];
  for (let i = 0; i < 9000; i++) {
    const cx = rnd() * size;
    const cy = rnd() * size;
    const rad = 0.6 + rnd() * rnd() * 4.5;
    ctx.fillStyle = chips[(rnd() * chips.length) | 0];
    ctx.beginPath();
    const sides = 5 + ((rnd() * 4) | 0);
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      const r = rad * (0.6 + rnd() * 0.5);
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      k ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#9a7a3c';
  ctx.fillRect(0, 0, size, 3);
  ctx.fillRect(0, 0, 3, size);

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;

  const rc = document.createElement('canvas');
  rc.width = rc.height = 256;
  const rctx = rc.getContext('2d');
  const rimg = rctx.createImageData(256, 256);
  for (let i = 0; i < 65536; i++) {
    const v = 55 + noise.n2((i % 256) * 0.05, Math.floor(i / 256) * 0.05) * 40;
    rimg.data[i * 4] = rimg.data[i * 4 + 1] = rimg.data[i * 4 + 2] = v;
    rimg.data[i * 4 + 3] = 255;
  }
  rctx.putImageData(rimg, 0, 0);
  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  return { map, roughnessMap };
}

export function makeWallTexture(lowerHex, upperHex) {
  const noise = makeNoise(5);
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(512, 512);
  const cLow = new THREE.Color(lowerHex);
  const cHigh = new THREE.Color(upperHex);

  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const n = noise.fbm(x * 0.02, y * 0.02, 4) * 0.08 + noise.n2(x * 0.4, y * 0.4) * 0.02;
      const base = y > 317.44 ? cLow : cHigh;
      const idx = (y * 512 + x) * 4;
      img.data[idx] = Math.min(255, (base.r + n) * 255);
      img.data[idx + 1] = Math.min(255, (base.g + n) * 255);
      img.data[idx + 2] = Math.min(255, (base.b + n) * 255);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  ctx.fillStyle = 'rgba(30,30,30,0.5)';
  ctx.fillRect(0, 315.44, 512, 3);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

export function makeChalkboardTexture() {
  const w = 2048;
  const h = 820;
  const noise = makeNoise(77);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const g = noise.fbm(x * 0.004, y * 0.006, 4);
      const smear = Math.max(0, noise.fbm(x * 0.0015 + 3, y * 0.004, 3)) * 50;
      const idx = (y * w + x) * 4;
      img.data[idx] = 30 + g * 10 + smear * 0.8;
      img.data[idx + 1] = 52 + g * 12 + smear;
      img.data[idx + 2] = 42 + g * 10 + smear * 0.85;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  ctx.fillStyle = 'rgba(235,235,225,0.82)';
  ctx.font = '64px Kalam, cursive';
  ctx.fillText('Date: 30/11/2026', 1408, 110);
  ctx.font = '84px Kalam, cursive';
  ctx.fillText('PHYSICS — Rotational Motion', 120, 150);
  ctx.font = '62px Kalam, cursive';
  ctx.fillText('Torque  τ = r × F', 160, 300);
  ctx.fillText('I (rod) = mL² / 12', 160, 400);
  ctx.fillText('Friction  f = μ N', 160, 500);
  ctx.fillStyle = 'rgba(235,235,225,0.5)';
  ctx.fillText('Homework: Ex 7.2 Q1–Q14', 160, 640);
  ctx.fillStyle = 'rgba(240,210,120,0.8)';
  ctx.fillText('SILENCE', 1528, 640);

  ctx.strokeStyle = 'rgba(235,235,225,0.75)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(1250, 420);
  ctx.lineTo(1700, 340);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(1475, 380, 10, 0, 7);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(1680, 344);
  ctx.lineTo(1730, 240);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(1730, 240);
  ctx.lineTo(1705, 270);
  ctx.moveTo(1730, 240);
  ctx.lineTo(1735, 278);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makePrintTexture(text, color, opts = {}) {
  const flat = !!opts.flat;
  const w = flat ? 1024 : 512;
  const h = flat ? 256 : 2048;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.save();
  if (flat) {
    ctx.translate(w / 2, h / 2);
  } else {
    ctx.translate(w * (opts.u ?? 0.75), h / 2);
    ctx.rotate(-Math.PI / 2);
  }
  if (opts.flip) ctx.scale(-1, 1);

  const fontSize = flat ? 150 : opts.ring ? 34 : opts.big || opts.short ? 120 : 44;
  ctx.font = `${opts.italic ? 'italic ' : ''}${opts.ring ? 600 : 700} ${fontSize}px "Inter", "Helvetica Neue", Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (opts.bg) {
    const bw = ctx.measureText(text).width + fontSize * 0.9;
    const bh = fontSize * 1.35;
    ctx.fillStyle = opts.bg;
    ctx.beginPath();
    ctx.roundRect(-bw / 2, -bh / 2, bw, bh, opts.pill ? bh / 2 : bh * 0.18);
    ctx.fill();
  }
  ctx.fillStyle = color;
  if (opts.engraved) ctx.globalAlpha = 0.85;
  ctx.fillText(text, 0, fontSize * 0.04);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function makeBarrelPatternTexture(kind) {
  const h = 1024;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = h;
  const ctx = c.getContext('2d');
  const rnd = makeNoise(kind.length * 97 + 7).rnd;

  const drawLabel = (txt, u, v, size, color, opts = {}) => {
    ctx.save();
    ctx.translate(512 * u, h * (1 - v));
    ctx.rotate(-Math.PI / 2);
    ctx.font = `${opts.italic ? 'italic ' : ''}${opts.weight || 800} ${size}px "Inter", Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (opts.bg) {
      const bw = ctx.measureText(txt).width + size * 0.8;
      const bh = size * 1.3;
      ctx.fillStyle = opts.bg;
      ctx.beginPath();
      ctx.roundRect(-bw / 2, -bh / 2, bw, bh, bh * 0.2);
      ctx.fill();
    }
    ctx.fillStyle = color;
    ctx.fillText(txt, 0, 0);
    ctx.restore();
  };

  if (kind === 'trimax') {
    ctx.fillStyle = '#0f1013';
    ctx.fillRect(0, 0, 512, h);
    const palette = ['#2b5fd9', '#7fb3ff', '#e9eef7', '#5f6670', '#1c3f9e', '#a9c8ff'];
    for (let i = 0; i < 140; i++) {
      const py = h * (0.08 + rnd() * 0.62);
      const px = rnd() * 512;
      const rad = 14 + rnd() * 34;
      const rot = rnd() * Math.PI * 2;
      ctx.fillStyle = palette[(rnd() * palette.length) | 0];
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      for (let k = 0; k < 3; k++) {
        const a = rot + (k * Math.PI * 2) / 3;
        const x = px + Math.cos(a) * rad;
        const y = py + Math.sin(a) * rad;
        k ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    drawLabel('Reynolds', 0.75, 0.62, 46, '#ffffff', { italic: true, bg: '#d9262c' });
    drawLabel('TRIMAX', 0.75, 0.38, 50, '#f1f3f6', { weight: 900, italic: true });
    drawLabel('REFILLABLE  ·  FLUID INK SYSTEM', 0.25, 0.42, 22, '#9fa6b0', { weight: 600 });
  } else if (kind === 'butterflow') {
    ctx.fillStyle = '#58b6ec';
    ctx.fillRect(0, 0, 512, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 10;
    for (let s = 0; s < 4; s++) {
      ctx.beginPath();
      for (let y = 0; y <= h; y += 8) {
        const x = 512 * (0.15 + s * 0.22) + Math.sin(y * 0.012 + s) * 40;
        y ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(29,95,208,0.35)';
    ctx.fillRect(0, h * 0.82, 512, h * 0.18);
  } else if (kind === 'writometer') {
    const img = ctx.createImageData(512, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < 512; x++) {
        const v = 1 - y / h;
        const wave = 0.55 + Math.sin((x / 512) * Math.PI * 2) * 0.12;
        const t = Math.max(0, Math.min(1, (v - wave) / 0.22));
        const idx = (y * 512 + x) * 4;
        const base = 196 + Math.sin(x * 0.05) * 6;
        img.data[idx] = base * (1 - t) + 31 * t;
        img.data[idx + 1] = (base + 2) * (1 - t) + 79 * t;
        img.data[idx + 2] = (base + 8) * (1 - t) + 214 * t;
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 4;
    for (let s = 0; s < 3; s++) {
      ctx.beginPath();
      ctx.moveTo(0, h * (0.3 + s * 0.03));
      ctx.bezierCurveTo(153.6, h * (0.42 + s * 0.03), 358.4, h * (0.2 + s * 0.03), 512, h * (0.34 + s * 0.03));
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function makeInkWindowTexture(inkHex) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = inkHex;
  ctx.fillRect(0, 0, 64, 512);
  for (let y = 0; y < 512; y += 22) {
    ctx.fillStyle = 'rgba(200,205,212,0.85)';
    ctx.fillRect(0, y, 64, 5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function paintDistressedTinBase(ctx, size, noise, rnd, cleanCenter = false) {
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const edge = Math.min(u, v, 1 - u, 1 - v);
      const grain = noise.n2(x * 0.42, y * 0.42) * 8 + noise.n2(x * 0.14, y * 0.14) * 6;
      const macro = noise.fbm(x * 0.015, y * 0.015, 3) * 8;
      const borderWear = Math.max(0, 1 - edge / 0.055) * Math.max(0, noise.fbm(x * 0.055 + 7, y * 0.055 + 3, 3) + 0.38);
      const chipField = noise.fbm(x * 0.065 + 19, y * 0.065 + 11, 3);
      const chip = cleanCenter
        ? Math.max(0, chipField - 0.32) * 1.45
        : Math.max(0, chipField - 0.24) * 1.6;
      const wear = Math.min(0.95, borderWear * 1.05 + chip);

      const baseR = 214 + macro + grain;
      const baseG = 93 + macro * 0.42 + grain * 0.38;
      const baseB = 22 + macro * 0.18 + grain * 0.18;
      // Worn bare steel / dark oxide mix
      const steelMix = Math.max(0, Math.min(1, noise.n2(x * 0.09 + 41, y * 0.09 + 29) * 0.8 + 0.55));
      const wearR = 72 * (1 - steelMix) + 106 * steelMix;
      const wearG = 52 * (1 - steelMix) + 108 * steelMix;
      const wearB = 44 * (1 - steelMix) + 112 * steelMix;

      const idx = (y * size + x) * 4;
      img.data[idx] = Math.max(0, Math.min(255, baseR * (1 - wear) + wearR * wear));
      img.data[idx + 1] = Math.max(0, Math.min(255, baseG * (1 - wear) + wearG * wear));
      img.data[idx + 2] = Math.max(0, Math.min(255, baseB * (1 - wear) + wearB * wear));
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Fine hairline metallic scratches across the enamel
  const scratchCount = cleanCenter ? 65 : 85;
  for (let i = 0; i < scratchCount; i++) {
    const sx = rnd() * size;
    const sy = rnd() * size;
    const len = (0.04 + rnd() * 0.14) * size;
    const ang = rnd() * Math.PI * 2;
    ctx.strokeStyle = rnd() < 0.72 ? 'rgba(116,118,122,0.58)' : 'rgba(68,46,36,0.45)';
    ctx.lineWidth = 0.6 + rnd() * 1.1;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
    ctx.stroke();
  }

  // Fine pitted paint specks & chipped steel flecks
  const speckCount = cleanCenter ? 1600 : 1400;
  for (let i = 0; i < speckCount; i++) {
    const px = rnd() * size;
    const py = rnd() * size;
    const r = 0.35 + rnd() * 1.25;
    ctx.fillStyle = rnd() < 0.55 ? 'rgba(108,110,114,0.46)' : 'rgba(64,38,24,0.34)';
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawScreenprintedPen(ctx, color, highlight) {
  // Horizontal pen centered vertically at y=0, from x=-150 to x=+150
  ctx.fillStyle = color;
  // Body
  ctx.beginPath();
  ctx.roundRect(-145, -16, 235, 32, 6);
  ctx.fill();
  // Cone tip
  ctx.beginPath();
  ctx.moveTo(90, -14);
  ctx.lineTo(148, -3);
  ctx.lineTo(148, 3);
  ctx.lineTo(90, 14);
  ctx.closePath();
  ctx.fill();
  // Cap
  ctx.beginPath();
  ctx.roundRect(-150, -19, 128, 38, 8);
  ctx.fill();
  // Clip on top
  ctx.beginPath();
  ctx.roundRect(-132, -29, 108, 9, 4);
  ctx.fill();
  ctx.fillRect(-126, -24, 10, 7);
  // Subtle highlight & ring cuts
  ctx.strokeStyle = highlight;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-22, -19);
  ctx.lineTo(-22, 19);
  ctx.moveTo(-14, -19);
  ctx.lineTo(-14, 19);
  ctx.moveTo(-132, -10);
  ctx.lineTo(80, -10);
  ctx.stroke();
}

export function makeGeometryBoxTextures(ownerName = 'YOU') {
  const size = 512;
  const noise = makeNoise(404);
  const rnd = noise.rnd;

  // 1. Distressed orange-rust tin shell texture
  const tinCanvas = document.createElement('canvas');
  tinCanvas.width = tinCanvas.height = size;
  const tinCtx = tinCanvas.getContext('2d');
  paintDistressedTinBase(tinCtx, size, noise, rnd);

  // Tin roughness map (matte rust vs semi-gloss enamel)
  const tinRoughCanvas = document.createElement('canvas');
  tinRoughCanvas.width = tinRoughCanvas.height = size;
  const trCtx = tinRoughCanvas.getContext('2d');
  const trImg = trCtx.createImageData(size, size);
  const tinPixels = tinCtx.getImageData(0, 0, size, size).data;
  for (let i = 0; i < size * size; i++) {
    const r = tinPixels[i * 4];
    const rough = r < 140 ? 210 : 105 + noise.n2((i % size) * 0.1, Math.floor(i / size) * 0.1) * 25;
    trImg.data[i * 4] = trImg.data[i * 4 + 1] = trImg.data[i * 4 + 2] = Math.max(0, Math.min(255, rough));
    trImg.data[i * 4 + 3] = 255;
  }
  trCtx.putImageData(trImg, 0, 0);

  // 2. Inside lid artwork ("PEN FIGHT" + desk + falling red pen)
  const lidSize = 1024;
  const lidCanvas = document.createElement('canvas');
  lidCanvas.width = lidCanvas.height = lidSize;
  const lidCtx = lidCanvas.getContext('2d');
  const lidNoise = makeNoise(405);
  paintDistressedTinBase(lidCtx, lidSize, lidNoise, lidNoise.rnd, true);

  const navy = '#182538';
  const red = '#b81e18';
  const orangeBg = 'rgba(216, 95, 24, 0.38)';

  // "PEN FIGHT" headline
  lidCtx.save();
  lidCtx.translate(lidSize / 2, 275);
  lidCtx.scale(0.95, 1.15);
  lidCtx.fillStyle = navy;
  lidCtx.font = '400 224px Anton, Impact, sans-serif';
  lidCtx.textAlign = 'center';
  lidCtx.textBaseline = 'middle';
  lidCtx.fillText('PEN FIGHT', 0, 0);
  lidCtx.restore();

  // Desk edge silhouette
  lidCtx.fillStyle = navy;
  lidCtx.fillRect(190, 540, 415, 26);
  lidCtx.fillRect(575, 540, 30, 132);

  // Horizontal navy pen on desk
  lidCtx.save();
  lidCtx.translate(388, 508);
  lidCtx.scale(0.96, 0.96);
  drawScreenprintedPen(lidCtx, navy, '#d8621c');
  lidCtx.restore();

  // Falling red pen off the right edge
  lidCtx.save();
  lidCtx.translate(742, 650);
  lidCtx.rotate(0.58);
  lidCtx.scale(0.94, 0.94);
  drawScreenprintedPen(lidCtx, red, '#e69458');
  lidCtx.restore();

  // Subtle screenprint distress micro-speckles over the graphic
  for (let i = 0; i < 1800; i++) {
    const px = lidNoise.rnd() * lidSize;
    const py = lidNoise.rnd() * lidSize;
    const r = 0.45 + lidNoise.rnd() * 1.2;
    lidCtx.fillStyle = lidNoise.rnd() < 0.78 ? orangeBg : 'rgba(65,34,18,0.28)';
    lidCtx.beginPath();
    lidCtx.arc(px, py, r, 0, Math.PI * 2);
    lidCtx.fill();
  }

  // 3. Dark charcoal EVA foam texture
  const foamSize = 512;
  const foamCanvas = document.createElement('canvas');
  foamCanvas.width = foamCanvas.height = foamSize;
  const fCtx = foamCanvas.getContext('2d');
  const fImg = fCtx.createImageData(foamSize, foamSize);
  for (let y = 0; y < foamSize; y++) {
    for (let x = 0; x < foamSize; x++) {
      const cell = noise.n2(x * 0.55, y * 0.55) * 14 + noise.fbm(x * 0.04, y * 0.04, 3) * 10;
      const v = Math.max(24, Math.min(72, 46 + cell));
      const idx = (y * foamSize + x) * 4;
      fImg.data[idx] = v;
      fImg.data[idx + 1] = v + 1;
      fImg.data[idx + 2] = v + 4;
      fImg.data[idx + 3] = 255;
    }
  }
  fCtx.putImageData(fImg, 0, 0);

  // 4. Rolled rim & hinge texture (burnt-orange enamel scraped to bare grey steel)
  const rimSize = 512;
  const rimCanvas = document.createElement('canvas');
  rimCanvas.width = rimCanvas.height = rimSize;
  const rCtx = rimCanvas.getContext('2d');
  const rImg = rCtx.createImageData(rimSize, rimSize);
  const rimRoughCanvas = document.createElement('canvas');
  rimRoughCanvas.width = rimRoughCanvas.height = rimSize;
  const rrCtx = rimRoughCanvas.getContext('2d');
  const rrImg = rrCtx.createImageData(rimSize, rimSize);

  for (let y = 0; y < rimSize; y++) {
    const v = y / rimSize;
    const crest = Math.sin(v * Math.PI); // brightest wear along the outer bead crest
    for (let x = 0; x < rimSize; x++) {
      const nChip = noise.fbm(x * 0.045 + 13, y * 0.06 + 5, 4) + crest * 0.22;
      const bare = Math.max(0, Math.min(1, (nChip - 0.04) * 3.4));
      const grain = noise.n2(x * 0.35, y * 0.35) * 10;
      const idx = (y * rimSize + x) * 4;
      const oR = 208 + grain;
      const oG = 92 + grain * 0.4;
      const oB = 24 + grain * 0.2;
      const sR = 92 + grain * 0.8;
      const sG = 94 + grain * 0.8;
      const sB = 98 + grain * 0.8;
      rImg.data[idx] = Math.max(0, Math.min(255, oR * (1 - bare) + sR * bare));
      rImg.data[idx + 1] = Math.max(0, Math.min(255, oG * (1 - bare) + sG * bare));
      rImg.data[idx + 2] = Math.max(0, Math.min(255, oB * (1 - bare) + sB * bare));
      rImg.data[idx + 3] = 255;

      const rr = Math.max(45, Math.min(210, 128 * (1 - bare) + 68 * bare + grain * 1.4));
      rrImg.data[idx] = rrImg.data[idx + 1] = rrImg.data[idx + 2] = rr;
      rrImg.data[idx + 3] = 255;
    }
  }
  rCtx.putImageData(rImg, 0, 0);
  rrCtx.putImageData(rrImg, 0, 0);

  // 5. Fine powder-coat orange-peel micro-bump map
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');
  const bImg = bCtx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const pebble = noise.n2(x * 0.48, y * 0.48) * 34 + noise.n2(x * 0.16, y * 0.16) * 18;
      const v = Math.max(0, Math.min(255, 136 + pebble));
      const idx = (y * size + x) * 4;
      bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = v;
      bImg.data[idx + 3] = 255;
    }
  }
  bCtx.putImageData(bImg, 0, 0);

  // 6. Outer closed-lid Geometry Box cover art ("LAST BENCH · PEN FIGHT · GEOMETRY BOX")
  const outerSize = 1024;
  const outerCanvas = document.createElement('canvas');
  outerCanvas.width = outerCanvas.height = outerSize;
  const oCtx = outerCanvas.getContext('2d');
  const outerNoise = makeNoise(406);
  paintDistressedTinBase(oCtx, outerSize, outerNoise, outerNoise.rnd, true);

  const oNavy = '#182538';
  const oRed = '#b81e18';
  const oCream = '#efe5cf';

  // Double vintage tin border with corner brackets
  oCtx.strokeStyle = oNavy;
  oCtx.lineWidth = 10;
  oCtx.beginPath();
  oCtx.roundRect(52, 52, outerSize - 104, outerSize - 104, 48);
  oCtx.stroke();

  oCtx.lineWidth = 4;
  oCtx.beginPath();
  oCtx.roundRect(74, 74, outerSize - 148, outerSize - 148, 36);
  oCtx.stroke();

  // Top header stamp
  oCtx.fillStyle = oNavy;
  oCtx.font = '700 32px "IBM Plex Mono", monospace';
  oCtx.textAlign = 'center';
  oCtx.textBaseline = 'middle';
  oCtx.fillText('DELUXE PRESSED STEEL · CLASS VIII', outerSize / 2, 148);

  // Main cover title: "PEN FIGHT" + crimson "GEOMETRY BOX" banner
  oCtx.save();
  oCtx.translate(outerSize / 2, 340);
  oCtx.scale(0.96, 1.16);
  oCtx.fillStyle = oNavy;
  oCtx.font = '400 205px Anton, Impact, sans-serif';
  oCtx.fillText('PEN FIGHT', 0, 0);
  oCtx.restore();

  // Crimson stamped ribbon
  oCtx.fillStyle = oRed;
  oCtx.fillRect(156, 468, outerSize - 312, 88);
  oCtx.strokeStyle = oNavy;
  oCtx.lineWidth = 6;
  oCtx.strokeRect(156, 468, outerSize - 312, 88);

  oCtx.fillStyle = oCream;
  oCtx.font = '400 58px Anton, Impact, sans-serif';
  oCtx.fillText('GEOMETRY BOX', outerSize / 2, 515);

  // Divider rule + school slogan
  oCtx.fillStyle = oNavy;
  oCtx.font = '700 26px "IBM Plex Mono", monospace';
  oCtx.fillText('LAST BENCH EDITION  ·  MATHEMATICAL & DUELING SET', outerSize / 2, 628);

  // Personalized cream tin nameplate at bottom
  const cleanOwner = (ownerName || 'YOU').toUpperCase().slice(0, 14);
  oCtx.fillStyle = oCream;
  oCtx.strokeStyle = oNavy;
  oCtx.lineWidth = 6;
  oCtx.beginPath();
  oCtx.roundRect(190, 718, outerSize - 380, 138, 14);
  oCtx.fill();
  oCtx.stroke();

  oCtx.fillStyle = oRed;
  oCtx.font = '700 24px "IBM Plex Mono", monospace';
  oCtx.fillText('PROPERTY OF', outerSize / 2, 756);

  oCtx.fillStyle = oNavy;
  oCtx.font = '400 54px Anton, Impact, sans-serif';
  oCtx.fillText(cleanOwner, outerSize / 2, 812);

  // Light distress speckles over outer cover ink
  for (let i = 0; i < 1600; i++) {
    const px = outerNoise.rnd() * outerSize;
    const py = outerNoise.rnd() * outerSize;
    const r = 0.45 + outerNoise.rnd() * 1.25;
    oCtx.fillStyle = outerNoise.rnd() < 0.65 ? 'rgba(214,93,22,0.34)' : 'rgba(95,98,102,0.3)';
    oCtx.beginPath();
    oCtx.arc(px, py, r, 0, Math.PI * 2);
    oCtx.fill();
  }

  const toTex = (canvas, isSRGB, repeat = false) => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 8;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  };

  return {
    tinMap: toTex(tinCanvas, true),
    tinRoughMap: toTex(tinRoughCanvas, false),
    tinBumpMap: toTex(bumpCanvas, false, true),
    tinRimMap: toTex(rimCanvas, true, true),
    tinRimRoughMap: toTex(rimRoughCanvas, false, true),
    lidArtMap: toTex(lidCanvas, true),
    lidOuterArtMap: toTex(outerCanvas, true),
    foamMap: toTex(foamCanvas, true, true)
  };
}
