import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const CARDS_DIR = path.join(__dirname, "cards");
const README_PATH = path.join(ROOT_DIR, "README.md");

function checkXmlBalance(svg, filename) {
  const errors = [];
  // Strip XML declaration, comments, and style block contents
  const stripped = svg
    .replace(/<\?xml[\s\S]*?\?>/g, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<style>[\s\S]*?<\/style>/g, "<style></style>");

  // Check for raw unescaped ampersands outside entities
  const badAmp = stripped.match(/&(?!amp;|lt;|gt;|quot;|apos;|#\d+;|#x[0-9a-fA-F]+;)/);
  if (badAmp) {
    errors.push(`${filename}: unescaped '&' found`);
  }

  // Simple tag stack balance check
  const tagRe = /<\/?([a-zA-Z][\w:-]*)(\s[^<>]*?)?(\/?)>/g;
  const stack = [];
  let match;
  while ((match = tagRe.exec(stripped)) !== null) {
    const [full, tagName, , selfClose] = match;
    if (full.startsWith("</")) {
      const top = stack.pop();
      if (top !== tagName) {
        errors.push(`${filename}: mismatched closing tag </${tagName}> (expected </${top ?? "none"}>)`);
        break;
      }
    } else if (selfClose !== "/") {
      stack.push(tagName);
    }
  }
  if (stack.length > 0) {
    errors.push(`${filename}: unclosed tag(s): ${stack.join(", ")}`);
  }
  return errors;
}

async function main() {
  const files = (await fs.readdir(CARDS_DIR)).filter((f) => f.endsWith(".svg")).sort();
  if (files.length === 0) {
    throw new Error("No SVG files found in profile/cards/");
  }

  const errors = [];
  let totalBytes = 0;

  for (const file of files) {
    const fullPath = path.join(CARDS_DIR, file);
    const svg = await fs.readFile(fullPath, "utf8");
    totalBytes += Buffer.byteLength(svg, "utf8");

    if (!svg.includes('xmlns="http://www.w3.org/2000/svg"')) {
      errors.push(`${file}: missing SVG xmlns`);
    }
    if (!svg.includes("data:font/woff2;base64,")) {
      errors.push(`${file}: missing embedded base64 JetBrains Mono font`);
    }
    if (!svg.includes("prefers-reduced-motion: reduce")) {
      errors.push(`${file}: missing prefers-reduced-motion media query`);
    }
    if (/<script\b/i.test(svg)) {
      errors.push(`${file}: contains forbidden <script> tag`);
    }
    if (/:hover\b/i.test(svg)) {
      errors.push(`${file}: contains forbidden :hover rule`);
    }
    if (/https?:\/\//i.test(svg.replace(/http:\/\/www\.w3\.org\/2000\/svg/g, ""))) {
      errors.push(`${file}: contains external URL`);
    }
    if (/<image\b/i.test(svg)) {
      errors.push(`${file}: contains forbidden <image> element`);
    }

    errors.push(...checkXmlBalance(svg, file));
  }

  // Validate README.md references
  const readme = await fs.readFile(README_PATH, "utf8");
  const srcMatches = [...readme.matchAll(/(?:src|srcset)="\.\/profile\/cards\/([^"]+)"/g)];
  for (const m of srcMatches) {
    const cardFile = m[1];
    if (!files.includes(cardFile)) {
      errors.push(`README.md references missing card: ${cardFile}`);
    }
  }
  const imgTags = [...readme.matchAll(/<img\b[^>]*>/g)];
  for (const m of imgTags) {
    if (!/\balt="[^"]+"/.test(m[0])) {
      errors.push(`README.md <img> missing alt text: ${m[0]}`);
    }
  }

  if (errors.length > 0) {
    console.error("Validation failed:");
    for (const err of errors) console.error("  -", err);
    process.exit(1);
  }

  const avgKb = (totalBytes / files.length / 1024).toFixed(1);
  console.log(`Validated ${files.length} SVGs + README.md — all checks passed (avg ${avgKb} KB/card).`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
