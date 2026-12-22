import crypto from "node:crypto";

export function escXml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function shortHash(text) {
  return crypto.createHash("sha256").update(String(text)).digest("hex").slice(0, 7);
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hexToRgb(hex) {
  const clean = hex.replace("#", "").trim();
  const num = parseInt(clean, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255
  };
}

export function rgbToHex({ r, g, b }) {
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    "#" +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
  );
}

export function lerpColor(hexA, hexB, t) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return rgbToHex({
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t
  });
}

/**
 * Derive a 7-shade accent ramp from the 5-color square palette (index 1..4 are active shades).
 * Returns 7 hex colors ordered from lightest/softest to strongest/deepest (or vice versa per theme).
 */
export function buildSevenShades(squares, mode) {
  // squares = [empty, s1, s2, s3, s4]
  const stops = squares.slice(1); // 4 active stops
  const out = [];
  for (let i = 0; i < 7; i++) {
    const pos = (i / 6) * (stops.length - 1);
    const lo = Math.floor(pos);
    const hi = Math.min(stops.length - 1, lo + 1);
    const frac = pos - lo;
    out.push(lerpColor(stops[lo], stops[hi], frac));
  }
  // In light mode: out[0] is softest tint, out[6] is deepest dark accent.
  // In dark mode: out[0] is darkest red, out[6] is brightest highlight accent.
  // Add a touch more contrast at the extremes for crisp facial features.
  if (mode === "light") {
    out[6] = lerpColor(out[6], "#1E0B0C", 0.35);
  } else {
    out[6] = lerpColor(out[6], "#FBF3EC", 0.25);
  }
  return out;
}

export function formatNumber(n) {
  return Number(n || 0).toLocaleString("en-US");
}

export function formatShortDate(isoDate) {
  if (!isoDate) return "";
  const d = new Date(isoDate + "T00:00:00Z");
  if (Number.isNaN(d.getTime())) return isoDate;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${months[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

export function formatFullDate(isoDate) {
  if (!isoDate) return "";
  const d = new Date(isoDate + "T00:00:00Z");
  if (Number.isNaN(d.getTime())) return isoDate;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${months[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

export function truncate(str, maxLen) {
  const s = String(str ?? "");
  if (s.length <= maxLen) return s;
  return s.slice(0, maxLen - 1).trimEnd() + "…";
}

export function wrapText(str, maxCharsPerLine, maxLines = 2) {
  const words = String(str ?? "").trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let current = "";
  let i = 0;

  while (i < words.length) {
    const w = words[i];
    const candidate = current ? `${current} ${w}` : w;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
      i++;
    } else if (lines.length < maxLines - 1) {
      if (current) lines.push(current);
      current = w;
      i++;
    } else {
      // On the last allowed line and remaining words don't fit
      const remaining = [current, ...words.slice(i)].filter(Boolean).join(" ");
      lines.push(truncate(remaining, maxCharsPerLine));
      current = "";
      break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}
