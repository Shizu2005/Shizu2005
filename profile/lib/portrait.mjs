import sharp from "sharp";

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

function colorDist(r1, g1, b1, r2, g2, b2) {
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
}

/**
 * Reads a photo with sharp, crops to the face/subject as a 40x40 grid,
 * detects connected exterior plain background as empty (-1),
 * and quantizes foreground pixels into 7 shades (0 = lightest, 6 = darkest).
 */
export async function buildPortraitGrid(photoPath, size = 40) {
  const { data, info } = await sharp(photoPath)
    .resize(size, size, {
      fit: "cover",
      position: "attention"
    })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;
  const ch = info.channels;

  // Estimate plain background color from top & upper-side border pixels
  const sampleR = [];
  const sampleG = [];
  const sampleB = [];
  for (let x = 0; x < w; x++) {
    const i = x * ch;
    if (data[i + 3] >= 128) {
      sampleR.push(data[i]);
      sampleG.push(data[i + 1]);
      sampleB.push(data[i + 2]);
    }
  }
  for (let y = 0; y < Math.floor(h * 0.65); y++) {
    for (const x of [0, w - 1]) {
      const i = (y * w + x) * ch;
      if (data[i + 3] >= 128) {
        sampleR.push(data[i]);
        sampleG.push(data[i + 1]);
        sampleB.push(data[i + 2]);
      }
    }
  }

  const bgR = median(sampleR);
  const bgG = median(sampleG);
  const bgB = median(sampleB);

  // Flood-fill exterior plain background from image borders
  const isBg = new Uint8Array(w * h);
  const queue = [];
  const bgThreshold = 34;

  const trySeed = (x, y) => {
    const idx = y * w + x;
    if (isBg[idx]) return;
    const p = idx * ch;
    const a = data[p + 3];
    if (a < 128 || colorDist(data[p], data[p + 1], data[p + 2], bgR, bgG, bgB) <= bgThreshold) {
      isBg[idx] = 1;
      queue.push(idx);
    }
  };

  for (let x = 0; x < w; x++) {
    trySeed(x, 0);
    trySeed(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    trySeed(0, y);
    trySeed(w - 1, y);
  }

  let head = 0;
  while (head < queue.length) {
    const idx = queue[head++];
    const x = idx % w;
    const y = (idx - x) / w;
    const neighbors = [
      [x - 1, y],
      [x + 1, y],
      [x, y - 1],
      [x, y + 1]
    ];
    for (const [nx, ny] of neighbors) {
      if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
      const nIdx = ny * w + nx;
      if (isBg[nIdx]) continue;
      const p = nIdx * ch;
      const a = data[p + 3];
      if (a < 128 || colorDist(data[p], data[p + 1], data[p + 2], bgR, bgG, bgB) <= bgThreshold) {
        isBg[nIdx] = 1;
        queue.push(nIdx);
      }
    }
  }

  // Compute luminance for foreground pixels
  const lum = new Float32Array(w * h);
  const fgLums = [];
  for (let i = 0; i < w * h; i++) {
    if (isBg[i]) continue;
    const p = i * ch;
    const l = 0.2126 * data[p] + 0.7152 * data[p + 1] + 0.0722 * data[p + 2];
    lum[i] = l;
    fgLums.push(l);
  }

  fgLums.sort((a, b) => a - b);
  const lo = fgLums[Math.floor(fgLums.length * 0.04)] ?? 0;
  const hi = fgLums[Math.floor(fgLums.length * 0.96)] ?? 255;
  const span = Math.max(1, hi - lo);

  // Return 2D array [row][col] of -1 (empty bg) or 0..6 (0=lightest face highlight, 6=darkest shadow/hair)
  const grid = [];
  for (let y = 0; y < h; y++) {
    const row = [];
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      if (isBg[idx]) {
        row.push(-1);
      } else {
        const norm = Math.max(0, Math.min(1, (lum[idx] - lo) / span));
        // 0 = lightest, 6 = darkest
        const shade = Math.min(6, Math.max(0, Math.round((1 - norm) * 6)));
        row.push(shade);
      }
    }
    grid.push(row);
  }

  return grid;
}
