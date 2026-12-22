import fs from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import subsetFont from "subset-font";

const require = createRequire(import.meta.url);
const fontDir = path.dirname(require.resolve("@fontsource/jetbrains-mono/package.json"));

const FONT_PATHS = {
  "latin-400": path.join(fontDir, "files", "jetbrains-mono-latin-400-normal.woff2"),
  "latin-700": path.join(fontDir, "files", "jetbrains-mono-latin-700-normal.woff2"),
  "vietnamese-400": path.join(fontDir, "files", "jetbrains-mono-vietnamese-400-normal.woff2"),
  "vietnamese-700": path.join(fontDir, "files", "jetbrains-mono-vietnamese-700-normal.woff2")
};

const rawFontBuffers = new Map();
const subsetCache = new Map();

async function loadRawFont(key) {
  if (!rawFontBuffers.has(key)) {
    const buf = await fs.readFile(FONT_PATHS[key]);
    rawFontBuffers.set(key, buf);
  }
  return rawFontBuffers.get(key);
}

function uniqueSortedChars(text) {
  return [...new Set(String(text || ""))].sort().join("");
}

function hasNonAscii(text) {
  return /[^\x00-\x7F]/.test(text);
}

async function subsetRule(script, weight, chars) {
  const fontKey = `${script}-${weight}`;
  const cacheKey = `${fontKey}:${chars}`;
  let b64 = subsetCache.get(cacheKey);
  if (!b64) {
    const buf = await loadRawFont(fontKey);
    const sub = await subsetFont(buf, chars, { targetFormat: "woff2" });
    b64 = Buffer.from(sub).toString("base64");
    subsetCache.set(cacheKey, b64);
  }
  const unicodeRange =
    script === "vietnamese"
      ? "unicode-range:U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB;"
      : "";
  return `@font-face{font-family:'JetBrains Mono';font-style:normal;font-weight:${weight};${unicodeRange}src:url(data:font/woff2;base64,${b64}) format('woff2');}`;
}

/**
 * Generates @font-face CSS embedding JetBrains Mono (400 and 700, plus Vietnamese
 * diacritics when present) as base64 WOFF2, subsetted strictly to the characters
 * used in this SVG.
 */
export async function buildEmbeddedFontCss({ regularText = "", boldText = "" }) {
  const rules = [];

  const regChars = uniqueSortedChars(regularText);
  if (regChars.length > 0) {
    rules.push(await subsetRule("latin", 400, regChars));
    if (hasNonAscii(regChars)) {
      rules.push(await subsetRule("vietnamese", 400, regChars));
    }
  }

  const boldChars = uniqueSortedChars(boldText);
  if (boldChars.length > 0) {
    rules.push(await subsetRule("latin", 700, boldChars));
    if (hasNonAscii(boldChars)) {
      rules.push(await subsetRule("vietnamese", 700, boldChars));
    }
  }

  return rules.join("\n");
}
