import { buildEmbeddedFontCss } from "./font.mjs";
import { renderIconMarkup } from "./icons.mjs";
import { layoutPixelText } from "./pixel-font.mjs";
import { computeStreaks } from "./sample-data.mjs";
import {
  buildSevenShades,
  escXml,
  formatFullDate,
  formatNumber,
  formatShortDate,
  lerpColor,
  mulberry32,
  shortHash,
  truncate,
  wrapText
} from "./utils.mjs";

const REDUCED_MOTION_CSS = `
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation: none !important;
    transition: none !important;
  }
  .rm-show { opacity: 1 !important; transform: none !important; }
  .rm-line { stroke-dashoffset: 0 !important; }
}
`;

async function wrapSvg({ width, height, ariaLabel, theme, regularText = "", boldText = "", css = "", body = "" }) {
  const fontCss = await buildEmbeddedFontCss({ regularText, boldText });
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escXml(ariaLabel)}">
  <style>
${fontCss}
text { font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace; }
${css}
${REDUCED_MOTION_CSS}
  </style>
  <rect x="0.75" y="0.75" width="${width - 1.5}" height="${height - 1.5}" rx="16" fill="${theme.card}" stroke="${theme.border}" stroke-width="1.5"/>
${body}
</svg>
`;
}

function sampleBadgeMarkup(x, y, theme) {
  const label = "Sample data";
  return {
    text: label,
    markup: `
    <g transform="translate(${x}, ${y})">
      <rect x="0" y="0" width="96" height="22" rx="6" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
      <rect x="8" y="7" width="8" height="8" rx="2" fill="${theme.squares[3]}"/>
      <text x="21" y="14.5" font-size="10.5" fill="${theme.secondary}">${label}</text>
    </g>`
  };
}

/**
 * 1. Header Card (1280x420)
 * Left: 40x40 face mosaic in 7 shades of the accent (flipped light/dark).
 * Right: 5x7 pixel font name on a contribution square grid that lights up left-to-right with a soft light sweep.
 */
export async function renderHeaderCard({ config, portraitGrid, theme, mode }) {
  const W = 1280;
  const H = 420;
  const accent = mode === "dark" ? theme.squares[4] : theme.squares[3];
  const sweepHighlight = mode === "dark" ? "#FFF2F2" : "#FFFFFF";
  const sevenShades = buildSevenShades(theme.squares, mode);

  // Left: 40x40 mosaic
  const gridSize = portraitGrid.length || 40;
  const pCell = 7.4;
  const pGap = 1.6;
  const pPitch = pCell + pGap; // 9px -> 40*9 - 1.6 = 358.4px
  const pStartX = 36;
  const pStartY = 30.8;

  const portraitRects = [];
  for (let r = 0; r < gridSize; r++) {
    for (let c = 0; c < gridSize; c++) {
      const shade = portraitGrid[r][c];
      const x = (pStartX + c * pPitch).toFixed(1);
      const y = (pStartY + r * pPitch).toFixed(1);
      if (shade < 0) {
        portraitRects.push(
          `<rect x="${x}" y="${y}" width="${pCell}" height="${pCell}" rx="1.8" fill="${theme.squares[0]}"/>`
        );
      } else {
        // Flip shade index between light and dark so the face always reads naturally
        const colorIdx = mode === "dark" ? 6 - shade : shade;
        const fill = sevenShades[colorIdx];
        const band = Math.min(19, Math.floor((r + c) / 4));
        portraitRects.push(
          `<rect class="pf pb${band} rm-show" x="${x}" y="${y}" width="${pCell}" height="${pCell}" rx="1.8" fill="${fill}"/>`
        );
      }
    }
  }

  // Right: 5x7 pixel name on 49x9 square grid
  const nCols = 49;
  const nRows = 9;
  const nCell = 13;
  const nGap = 3;
  const nPitch = nCell + nGap; // 16px -> 49*16 - 3 = 781px
  const nStartX = 434;
  const nStartY = 82;

  const headerName = (config.headerName || config.username || "DEV").toUpperCase().slice(0, 8);
  const { lit } = layoutPixelText(headerName, nCols, nRows);
  const rng = mulberry32(77193);

  const nameGridRects = [];
  for (let r = 0; r < nRows; r++) {
    for (let c = 0; c < nCols; c++) {
      const x = nStartX + c * nPitch;
      const y = nStartY + r * nPitch;
      const randLevel = Math.floor(rng() * 4); // 0..3 random starting graph level
      const isLit = lit.has(`${c},${r}`);
      if (isLit) {
        nameGridRects.push(
          `<rect class="nl nl${randLevel} nc${c} rm-show" x="${x}" y="${y}" width="${nCell}" height="${nCell}" rx="3" fill="${accent}"/>`
        );
      } else {
        nameGridRects.push(
          `<rect class="nb nb${randLevel} nc${c}" x="${x}" y="${y}" width="${nCell}" height="${nCell}" rx="3" fill="${theme.squares[0]}"/>`
        );
      }
    }
  }

  const handleText = `@${config.username || "username"}`;
  const roleLines = wrapText(config.role || "Software developer", 52, 2);
  const locationText = (config.location || "EARTH").toUpperCase();

  // Build CSS for portrait wave bands + pixel name left-to-right light-up & sweep
  const portraitBandCss = Array.from({ length: 20 }, (_, i) => {
    const delay = (i * 0.06).toFixed(2);
    return `.pb${i}{animation-delay:${delay}s;}`;
  }).join("");

  const nameColDelayCss = Array.from({ length: nCols }, (_, c) => {
    const delay = (c * 0.022).toFixed(3);
    return `.nc${c}{animation-delay:${delay}s;}`;
  }).join("");

  // 4 random-start keyframes for non-name background cells (start as random graph -> dim to empty -> return)
  const bgKeyframes = [0, 1, 2, 3]
    .map(
      (lvl) => `
@keyframes nb${lvl} {
  0%, 8% { fill: ${theme.squares[lvl]}; }
  14%, 84% { fill: ${theme.squares[0]}; }
  90%, 100% { fill: ${theme.squares[lvl]}; }
}
.nb${lvl} { animation: nb${lvl} 12s ease-in-out infinite both; }`
    )
    .join("\n");

  // 4 random-start keyframes for lit name cells (random graph -> light up -> soft light sweep -> hold -> clear)
  const litKeyframes = [0, 1, 2, 3]
    .map(
      (lvl) => `
@keyframes nl${lvl} {
  0%, 8% { fill: ${theme.squares[lvl]}; transform: scale(1); }
  13% { fill: ${accent}; transform: scale(1.12); }
  16%, 22% { fill: ${accent}; transform: scale(1); }
  26% { fill: ${sweepHighlight}; transform: scale(1.08); }
  31%, 84% { fill: ${accent}; transform: scale(1); }
  90%, 100% { fill: ${theme.squares[lvl]}; transform: scale(1); }
}
.nl${lvl} { animation: nl${lvl} 12s ease-in-out infinite both; }`
    )
    .join("\n");

  const css = `
@keyframes pPop {
  0%, 2% { opacity: 0; transform: scale(0.45); }
  10%, 85% { opacity: 1; transform: scale(1); }
  93%, 100% { opacity: 0; transform: scale(0.45); }
}
@keyframes textReveal {
  0%, 6% { opacity: 0; transform: translateY(6px); }
  16%, 86% { opacity: 1; transform: translateY(0); }
  94%, 100% { opacity: 0; transform: translateY(6px); }
}
.pf { transform-box: fill-box; transform-origin: center; animation: pPop 12s ease-out infinite both; }
.nl { transform-box: fill-box; transform-origin: center; }
.tr { animation: textReveal 12s ease-out infinite both; }
.tr1 { animation-delay: 0.45s; }
.tr2 { animation-delay: 0.65s; }
${portraitBandCss}
${nameColDelayCss}
${bgKeyframes}
${litKeyframes}
`;

  const roleMarkup = roleLines
    .map(
      (line, idx) =>
        `<text x="${nStartX}" y="${276 + idx * 30}" font-size="20" font-weight="700" fill="${theme.text}">${escXml(line)}</text>`
    )
    .join("\n");

  const locY = roleLines.length > 1 ? 350 : 326;
  const body = `
  <!-- Left: 40x40 Portrait Mosaic -->
  <g>
    ${portraitRects.join("\n    ")}
  </g>

  <!-- Right: Header Handle -->
  <g class="tr rm-show">
    <rect x="${nStartX}" y="44" width="10" height="10" rx="2.5" fill="${accent}"/>
    <text x="${nStartX + 18}" y="53.5" font-size="14" font-weight="700" fill="${theme.secondary}">${escXml(handleText)}</text>
  </g>

  <!-- Right: 5x7 Pixel Font Name on Square Grid -->
  <g>
    ${nameGridRects.join("\n    ")}
  </g>

  <!-- Right: Role & Location -->
  <g class="tr tr1 rm-show">
    ${roleMarkup}
  </g>
  <g class="tr tr2 rm-show">
    <rect x="${nStartX}" y="${locY - 12}" width="6" height="6" rx="1.5" fill="${accent}"/>
    <rect x="${nStartX + 8}" y="${locY - 12}" width="6" height="6" rx="1.5" fill="${theme.squares[2]}"/>
    <rect x="${nStartX}" y="${locY - 4}" width="6" height="6" rx="1.5" fill="${theme.squares[1]}"/>
    <rect x="${nStartX + 8}" y="${locY - 4}" width="6" height="6" rx="1.5" fill="${accent}"/>
    <text x="${nStartX + 24}" y="${locY}" font-size="14" fill="${theme.secondary}" letter-spacing="1.2">${escXml(locationText)}</text>
  </g>
`;

  return wrapSvg({
    width: W,
    height: H,
    ariaLabel: `${headerName} — ${config.role || ""} (${locationText})`,
    theme,
    regularText: locationText,
    boldText: handleText + roleLines.join(""),
    css,
    body
  });
}

/**
 * 2. About Card (1280x292)
 * git log --graph panel with deterministic short hashes, (HEAD -> main) on newest, branch line drawing down.
 */
export async function renderAboutCard({ config, theme, mode }) {
  const W = 1280;
  const commits = (config.about || []).slice(0, 6);
  const rowGap = 48;
  const firstY = 108;
  const H = Math.max(240, firstY + commits.length * rowGap + 18);
  const accent = mode === "dark" ? theme.squares[4] : theme.squares[3];

  const lineX = 56;
  const lineStartY = firstY - 4;
  const lineEndY = firstY + Math.max(0, commits.length - 1) * rowGap - 4;
  const lineLen = Math.max(1, lineEndY - lineStartY);

  const cmdText = "$ git log --graph --oneline";
  const branchText = "main";
  const headBadge = "(HEAD -> main)";

  let regularChars = cmdText;
  let boldChars = branchText + headBadge;

  const rowsMarkup = commits
    .map((item, idx) => {
      const y = firstY + idx * rowGap;
      const hash = shortHash(`${item.message}|${item.date}`);
      const msg = truncate(item.message || "", idx === 0 ? 64 : 80);
      const date = item.date || "";
      regularChars += msg + date;
      boldChars += hash;

      const delay = (0.2 + idx * 0.28).toFixed(2);
      const hashX = 86;
      const headX = 160;
      const msgX = idx === 0 ? 298 : 160;

      return `
      <g class="crow rm-show" style="animation-delay:${delay}s">
        <rect x="${lineX - 6}" y="${y - 10}" width="12" height="12" rx="3" fill="${idx === 0 ? accent : theme.squares[2]}" stroke="${theme.card}" stroke-width="2"/>
        <text x="${hashX}" y="${y}" font-size="14" font-weight="700" fill="${accent}">${escXml(hash)}</text>
        ${idx === 0 ? `<text x="${headX}" y="${y}" font-size="13.5" font-weight="700" fill="${theme.squares[2]}">${escXml(headBadge)}</text>` : ""}
        <text x="${msgX}" y="${y}" font-size="15" fill="${theme.text}">${escXml(msg)}</text>
        <text x="${W - 40}" y="${y}" font-size="13.5" fill="${theme.secondary}" text-anchor="end">${escXml(date)}</text>
      </g>`;
    })
    .join("\n");

  const css = `
@keyframes drawBranch {
  0%, 4% { stroke-dashoffset: ${lineLen}; }
  20%, 84% { stroke-dashoffset: 0; }
  92%, 100% { stroke-dashoffset: ${lineLen}; }
}
@keyframes commitIn {
  0%, 3% { opacity: 0; transform: translateX(-8px); }
  12%, 85% { opacity: 1; transform: translateX(0); }
  93%, 100% { opacity: 0; transform: translateX(-8px); }
}
.bline {
  stroke-dasharray: ${lineLen};
  stroke-dashoffset: 0;
  animation: drawBranch 12s ease-out infinite both;
}
.crow {
  animation: commitIn 12s ease-out infinite both;
}
`;

  const body = `
  <!-- Header Bar -->
  <rect x="36" y="30" width="10" height="10" rx="2.5" fill="${accent}"/>
  <text x="54" y="40" font-size="14" fill="${theme.secondary}">${escXml(cmdText)}</text>
  <rect x="${W - 96}" y="24" width="60" height="24" rx="6" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
  <text x="${W - 66}" y="40" font-size="12" font-weight="700" fill="${accent}" text-anchor="middle">${branchText}</text>
  <line x1="36" y1="62" x2="${W - 36}" y2="62" stroke="${theme.border}" stroke-width="1"/>

  <!-- Vertical Branch Line -->
  <line class="bline rm-line" x1="${lineX}" y1="${lineStartY}" x2="${lineX}" y2="${lineEndY}" stroke="${theme.squares[2]}" stroke-width="3" stroke-linecap="round"/>

  <!-- Commit Rows -->
  ${rowsMarkup}
`;

  return wrapSvg({
    width: W,
    height: H,
    ariaLabel: `About — git log with ${commits.length} commits`,
    theme,
    regularText: regularChars,
    boldText: boldChars,
    css,
    body
  });
}

/**
 * 3. Stack Card (1280 x dynamic)
 * 8 square tiles per row, logo + name, flipping in one by one.
 */
export async function renderStackCard({ config, theme, mode }) {
  const W = 1280;
  const tools = (config.stack || []).slice(0, 16);
  const cols = 8;
  const rows = Math.max(1, Math.ceil(tools.length / cols));
  const padX = 36;
  const gap = 16;
  const tileSize = Math.floor((W - padX * 2 - gap * (cols - 1)) / cols); // 137px square
  const startY = 74;
  const H = startY + rows * tileSize + (rows - 1) * gap + 32;
  const accent = mode === "dark" ? theme.squares[4] : theme.squares[3];

  const heading = "STACK";
  const countLabel = `${tools.length} tools`;
  let regularChars = countLabel;
  let boldChars = heading;

  const tilesMarkup = tools
    .map((tool, idx) => {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      const x = padX + c * (tileSize + gap);
      const y = startY + r * (tileSize + gap);
      const name = truncate(tool.name || "", 12);
      regularChars += name;

      const delay = (idx * 0.085).toFixed(3);
      const iconMarkup = renderIconMarkup(tool.icon || tool.name, theme.text);
      const iconScale = 1.6; // 24 * 1.6 = 38.4px
      const iconX = (tileSize - 24 * iconScale) / 2;
      const iconY = 26;

      return `
      <g transform="translate(${x}, ${y})">
        <g class="tile rm-show" style="animation-delay:${delay}s">
          <rect x="0" y="0" width="${tileSize}" height="${tileSize}" rx="12" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
          <rect x="${tileSize - 16}" y="10" width="6" height="6" rx="1.5" fill="${theme.squares[(idx % 3) + 2]}"/>
          <g transform="translate(${iconX.toFixed(1)}, ${iconY}) scale(${iconScale})">
            ${iconMarkup}
          </g>
          <text x="${tileSize / 2}" y="${tileSize - 22}" font-size="13" fill="${theme.text}" text-anchor="middle">${escXml(name)}</text>
        </g>
      </g>`;
    })
    .join("\n");

  const css = `
@keyframes flipIn {
  0%, 2% { opacity: 0; transform: scaleX(0.05); }
  10%, 84% { opacity: 1; transform: scaleX(1); }
  92%, 100% { opacity: 0; transform: scaleX(0.05); }
}
.tile {
  transform-box: fill-box;
  transform-origin: center;
  animation: flipIn 12s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
}
`;

  const body = `
  <rect x="36" y="30" width="10" height="10" rx="2.5" fill="${accent}"/>
  <text x="54" y="40" font-size="14" font-weight="700" fill="${theme.text}" letter-spacing="1.4">${heading}</text>
  <text x="${W - 36}" y="40" font-size="13" fill="${theme.secondary}" text-anchor="end">${escXml(countLabel)}</text>
  ${tilesMarkup}
`;

  return wrapSvg({
    width: W,
    height: H,
    ariaLabel: `Tech stack — ${tools.map((t) => t.name).join(", ")}`,
    theme,
    regularText: regularChars,
    boldText: boldChars,
    css,
    body
  });
}

/**
 * 4. Stats Card (630x340, half width)
 * Commits, PRs, Issues, Stars, Repos as log-scaled towers of stacked blocks that drop in with the number on top.
 */
export async function renderStatsCard({ data, theme, mode }) {
  const W = 630;
  const H = 340;
  const accent = mode === "dark" ? theme.squares[4] : theme.squares[3];
  const stats = data.stats || {};

  const items = [
    { label: "Commits", value: stats.commits ?? 0 },
    { label: "PRs", value: stats.pullRequests ?? 0 },
    { label: "Issues", value: stats.issues ?? 0 },
    { label: "Stars", value: stats.stars ?? 0 },
    { label: "Repos", value: stats.repos ?? 0 }
  ];

  const maxBlocks = 8;
  const maxLog = Math.max(Math.log10(1500), ...items.map((i) => Math.log10((i.value || 0) + 1)));

  const blockW = 46;
  const blockH = 16;
  const blockGap = 5;
  const blockPitch = blockH + blockGap; // 21px -> 8 blocks = 163px
  const baseY = 278;
  const colSpacing = 112;
  const startCenterX = 91;

  const heading = "STATS";
  let regularChars = "";
  let boldChars = heading;

  const towersMarkup = items
    .map((item, colIdx) => {
      const cx = startCenterX + colIdx * colSpacing;
      const bx = cx - blockW / 2;
      const val = Math.max(0, Number(item.value) || 0);
      const numStr = formatNumber(val);
      regularChars += item.label;
      boldChars += numStr;

      const blockCount =
        val <= 0
          ? 0
          : Math.max(1, Math.min(maxBlocks, Math.round((Math.log10(val + 1) / maxLog) * (maxBlocks - 1)) + 1));

      const blocks = [];
      // Empty ghost guide slots behind each tower for the square-grid aesthetic
      for (let b = 0; b < maxBlocks; b++) {
        const y = baseY - (b + 1) * blockPitch;
        blocks.push(
          `<rect x="${bx}" y="${y}" width="${blockW}" height="${blockH}" rx="4" fill="${theme.squares[0]}"/>`
        );
      }

      // Active stacked blocks dropping in
      for (let b = 0; b < blockCount; b++) {
        const y = baseY - (b + 1) * blockPitch;
        const shadeIdx = Math.min(4, Math.max(1, Math.ceil(((b + 1) / maxBlocks) * 4)));
        const delay = (colIdx * 0.14 + b * 0.065).toFixed(3);
        blocks.push(
          `<rect class="blk rm-show" style="animation-delay:${delay}s" x="${bx}" y="${y}" width="${blockW}" height="${blockH}" rx="4" fill="${theme.squares[shadeIdx]}"/>`
        );
      }

      const numY = baseY - Math.max(1, blockCount) * blockPitch - 10;
      const numDelay = (colIdx * 0.14 + blockCount * 0.065 + 0.08).toFixed(3);

      return `
      <g>
        ${blocks.join("\n        ")}
        <text class="num rm-show" style="animation-delay:${numDelay}s" x="${cx}" y="${numY}" font-size="16" font-weight="700" fill="${theme.text}" text-anchor="middle">${escXml(numStr)}</text>
        <text x="${cx}" y="${baseY + 26}" font-size="13" fill="${theme.secondary}" text-anchor="middle">${escXml(item.label)}</text>
      </g>`;
    })
    .join("\n");

  const badge = data.isSample ? sampleBadgeMarkup(W - 124, 24, theme) : { text: "", markup: "" };
  regularChars += badge.text;

  const css = `
@keyframes blockDrop {
  0%, 2% { opacity: 0; transform: translateY(-22px); }
  10%, 84% { opacity: 1; transform: translateY(0); }
  92%, 100% { opacity: 0; transform: translateY(-22px); }
}
@keyframes numPop {
  0%, 2% { opacity: 0; transform: translateY(6px); }
  10%, 84% { opacity: 1; transform: translateY(0); }
  92%, 100% { opacity: 0; transform: translateY(6px); }
}
.blk { animation: blockDrop 12s cubic-bezier(0.22, 1, 0.36, 1) infinite both; }
.num { animation: numPop 12s ease-out infinite both; }
`;

  const body = `
  <rect x="32" y="30" width="10" height="10" rx="2.5" fill="${accent}"/>
  <text x="50" y="40" font-size="14" font-weight="700" fill="${theme.text}" letter-spacing="1.4">${heading}</text>
  ${badge.markup}
  ${towersMarkup}
`;

  return wrapSvg({
    width: W,
    height: H,
    ariaLabel: `GitHub Stats — Commits ${stats.commits}, PRs ${stats.pullRequests}, Issues ${stats.issues}, Stars ${stats.stars}, Repos ${stats.repos}`,
    theme,
    regularText: regularChars,
    boldText: boldChars,
    css,
    body
  });
}

/**
 * 5. Languages Card (630x340, half width)
 * 10x10 grid where each square is 1%, filling in square by square, with a legend.
 */
export async function renderLanguagesCard({ data, theme, mode }) {
  const W = 630;
  const H = 340;
  const accent = mode === "dark" ? theme.squares[4] : theme.squares[3];

  const rawLangs = (data.languages || []).filter((l) => (l.size || 0) > 0);
  const totalBytes = rawLangs.reduce((s, l) => s + l.size, 0) || 1;

  // Top 5 languages + Other
  const top = rawLangs.slice(0, 5).map((l) => ({ name: l.name, size: l.size }));
  const restSize = rawLangs.slice(5).reduce((s, l) => s + l.size, 0);
  if (restSize > 0) {
    top.push({ name: "Other", size: restSize });
  }

  // Largest-remainder allocation to sum to exactly 100 squares
  const exact = top.map((l) => ({
    ...l,
    exactPct: (l.size / totalBytes) * 100,
    pct: Math.floor((l.size / totalBytes) * 100)
  }));
  let remainder = 100 - exact.reduce((s, l) => s + l.pct, 0);
  const byFrac = [...exact].sort((a, b) => (b.exactPct - b.pct) - (a.exactPct - a.pct));
  for (let i = 0; i < remainder && i < byFrac.length; i++) {
    byFrac[i].pct += 1;
  }
  const langs = exact.filter((l) => l.pct > 0);

  // Cohesive palette derived from the card theme so all 6 languages are crisp & distinguishable
  const langColors =
    mode === "dark"
      ? [
          theme.squares[4],
          theme.squares[3],
          theme.squares[2],
          "#F4A261",
          "#8FA6B8",
          theme.squares[1]
        ]
      : [
          theme.squares[4],
          theme.squares[3],
          theme.squares[2],
          "#D97736",
          "#6C7D8C",
          theme.squares[1]
        ];

  const cells = [];
  langs.forEach((lang, lIdx) => {
    const color = langColors[lIdx % langColors.length];
    for (let k = 0; k < lang.pct; k++) {
      cells.push({ color, lIdx });
    }
  });
  while (cells.length < 100) {
    cells.push({ color: theme.squares[0], lIdx: -1 });
  }

  const gStartX = 34;
  const gStartY = 78;
  const cell = 19;
  const gap = 4;
  const pitch = cell + gap; // 23px -> 10*23 - 4 = 226px

  const gridMarkup = cells
    .map((c, idx) => {
      const r = Math.floor(idx / 10);
      const col = idx % 10;
      const x = gStartX + col * pitch;
      const y = gStartY + r * pitch;
      const delay = (idx * 0.018).toFixed(3);
      return `<rect class="lc rm-show" style="animation-delay:${delay}s" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="4" fill="${c.color}"/>`;
    })
    .join("\n    ");

  const heading = "LANGUAGES";
  let regularChars = "";
  let boldChars = heading;

  const legendX = 296;
  const legendStartY = 98;
  const legendGap = 36;

  const legendMarkup = langs
    .map((lang, idx) => {
      const y = legendStartY + idx * legendGap;
      const color = langColors[idx % langColors.length];
      const name = truncate(lang.name, 16);
      const pctStr = `${lang.pct}%`;
      regularChars += name;
      boldChars += pctStr;
      const delay = (0.2 + idx * 0.22).toFixed(2);
      return `
      <g class="lg rm-show" style="animation-delay:${delay}s">
        <rect x="${legendX}" y="${y - 12}" width="14" height="14" rx="3.5" fill="${color}"/>
        <text x="${legendX + 24}" y="${y}" font-size="14.5" fill="${theme.text}">${escXml(name)}</text>
        <text x="${W - 34}" y="${y}" font-size="14.5" font-weight="700" fill="${theme.secondary}" text-anchor="end">${pctStr}</text>
      </g>`;
    })
    .join("\n");

  const badge = data.isSample ? sampleBadgeMarkup(W - 124, 24, theme) : { text: "", markup: "" };
  regularChars += badge.text;

  const css = `
@keyframes cellPop {
  0%, 1% { opacity: 0; transform: scale(0.35); }
  8%, 85% { opacity: 1; transform: scale(1); }
  93%, 100% { opacity: 0; transform: scale(0.35); }
}
@keyframes legendIn {
  0%, 2% { opacity: 0; transform: translateX(6px); }
  12%, 85% { opacity: 1; transform: translateX(0); }
  93%, 100% { opacity: 0; transform: translateX(6px); }
}
.lc {
  transform-box: fill-box;
  transform-origin: center;
  animation: cellPop 12s ease-out infinite both;
}
.lg { animation: legendIn 12s ease-out infinite both; }
`;

  const body = `
  <rect x="34" y="30" width="10" height="10" rx="2.5" fill="${accent}"/>
  <text x="52" y="40" font-size="14" font-weight="700" fill="${theme.text}" letter-spacing="1.4">${heading}</text>
  ${badge.markup}
  <!-- 10x10 Grid (1 square = 1%) -->
  <g>
    ${gridMarkup}
  </g>
  <!-- Legend -->
  ${legendMarkup}
`;

  return wrapSvg({
    width: W,
    height: H,
    ariaLabel: `Top Languages — ${langs.map((l) => `${l.name} ${l.pct}%`).join(", ")}`,
    theme,
    regularText: regularChars,
    boldText: boldChars,
    css,
    body
  });
}

/**
 * 6. Streak Card (1280x312, full width)
 * Full year contribution graph -> longest streak lights up one day at a time.
 * Beside it: total contributions, current streak, and longest streak with dates.
 */
export async function renderStreakCard({ data, theme, mode }) {
  const W = 1280;
  const H = 312;
  const accent = mode === "dark" ? theme.squares[4] : theme.squares[3];
  const streakGlow = mode === "dark" ? "#FFF2F2" : "#9A0B10";
  const streakFill = mode === "dark" ? "#FF5A5E" : "#E1141A";

  const weeks = (data.calendar?.weeks || []).slice(-53);
  const { total, current, longest, flatDays } = computeStreaks(data.calendar);

  // Map each date in longest streak to its sequential index (0..length-1)
  const longestOrder = new Map();
  let sIdx = 0;
  for (const d of flatDays) {
    if (longest.dates.has(d.date)) {
      longestOrder.set(d.date, sIdx++);
    }
  }

  const levelMap = {
    NONE: 0,
    FIRST_QUARTILE: 1,
    SECOND_QUARTILE: 2,
    THIRD_QUARTILE: 3,
    FOURTH_QUARTILE: 4
  };

  const gStartX = 36;
  const gStartY = 96;
  const cell = 12;
  const gap = 3;
  const pitch = cell + gap; // 15px -> 53*15 - 3 = 792px

  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const monthLabels = [];
  let lastMonth = -1;

  const graphRects = [];
  const streakRects = [];

  weeks.forEach((week, wIdx) => {
    const firstDay = week.contributionDays?.[0];
    if (firstDay?.date) {
      const m = Number(firstDay.date.slice(5, 7)) - 1;
      if (m !== lastMonth && wIdx < weeks.length - 1) {
        lastMonth = m;
        monthLabels.push({ x: gStartX + wIdx * pitch, text: months[m] });
      }
    }

    (week.contributionDays || []).forEach((day, dIdx) => {
      const x = gStartX + wIdx * pitch;
      const y = gStartY + dIdx * pitch;
      const lvl = levelMap[day.contributionLevel] ?? (day.contributionCount > 0 ? 2 : 0);
      const wDelay = (wIdx * 0.022).toFixed(3);
      graphRects.push(
        `<rect class="gd rm-show" style="animation-delay:${wDelay}s" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.8" fill="${theme.squares[lvl]}"/>`
      );

      if (longestOrder.has(day.date)) {
        const ord = longestOrder.get(day.date);
        const sDelay = (1.55 + ord * 0.055).toFixed(3);
        streakRects.push(
          `<rect class="sd rm-show" style="animation-delay:${sDelay}s" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.8" fill="${streakFill}" stroke="${streakGlow}" stroke-width="1.4"/>`
        );
      }
    });
  });

  const firstDate = flatDays[0]?.date;
  const lastDate = flatDays[flatDays.length - 1]?.date;
  const totalRange = firstDate && lastDate ? `${formatFullDate(firstDate)} – ${formatFullDate(lastDate)}` : "Past year";
  const curRange =
    current.length > 0
      ? `${formatShortDate(current.start)} – ${formatShortDate(current.end)}`
      : "No active streak";
  const longRange =
    longest.length > 0
      ? `${formatShortDate(longest.start)} – ${formatShortDate(longest.end)}`
      : "—";

  const heading = "CONTRIBUTION STREAK";
  const lessTxt = "Less";
  const moreTxt = "More";
  const streakNote = "Longest streak";
  const metrics = [
    { label: "Total contributions", value: formatNumber(total), sub: totalRange, highlight: false },
    { label: "Current streak", value: `${current.length} days`, sub: curRange, highlight: false },
    { label: "Longest streak", value: `${longest.length} days`, sub: longRange, highlight: true }
  ];

  let regularChars =
    lessTxt +
    moreTxt +
    streakNote +
    monthLabels.map((m) => m.text).join("") +
    metrics.map((m) => m.label + m.sub).join("");
  let boldChars = heading + metrics.map((m) => m.value).join("");

  const badge = data.isSample ? sampleBadgeMarkup(W - 132, 24, theme) : { text: "", markup: "" };
  regularChars += badge.text;

  const panelX = 866;
  const metricsMarkup = metrics
    .map((m, i) => {
      const y = 78 + i * 74;
      const delay = (0.35 + i * 0.2).toFixed(2);
      return `
      <g class="sm rm-show" style="animation-delay:${delay}s">
        <rect x="${panelX}" y="${y}" width="378" height="62" rx="10" fill="${theme.squares[0]}" stroke="${m.highlight ? accent : theme.border}" stroke-width="${m.highlight ? 1.4 : 1}"/>
        <text x="${panelX + 16}" y="${y + 24}" font-size="12" fill="${theme.secondary}">${escXml(m.label)}</text>
        <text x="${panelX + 16}" y="${y + 47}" font-size="11.5" fill="${theme.secondary}">${escXml(m.sub)}</text>
        <text x="${panelX + 362}" y="${y + 39}" font-size="22" font-weight="700" fill="${m.highlight ? accent : theme.text}" text-anchor="end">${escXml(m.value)}</text>
      </g>`;
    })
    .join("\n");

  const legendY = 236;
  const css = `
@keyframes graphPop {
  0%, 1% { opacity: 0; transform: scale(0.4); }
  7%, 85% { opacity: 1; transform: scale(1); }
  93%, 100% { opacity: 0; transform: scale(0.4); }
}
@keyframes streakLight {
  0%, 1% { opacity: 0; transform: scale(0.5); }
  7% { opacity: 1; transform: scale(1.25); }
  12%, 82% { opacity: 1; transform: scale(1); }
  90%, 100% { opacity: 0; transform: scale(0.5); }
}
@keyframes metricIn {
  0%, 2% { opacity: 0; transform: translateX(8px); }
  11%, 85% { opacity: 1; transform: translateX(0); }
  93%, 100% { opacity: 0; transform: translateX(8px); }
}
.gd { transform-box: fill-box; transform-origin: center; animation: graphPop 13s ease-out infinite both; }
.sd { transform-box: fill-box; transform-origin: center; animation: streakLight 13s ease-out infinite both; }
.sm { animation: metricIn 13s ease-out infinite both; }
`;

  const body = `
  <rect x="36" y="30" width="10" height="10" rx="2.5" fill="${accent}"/>
  <text x="54" y="40" font-size="14" font-weight="700" fill="${theme.text}" letter-spacing="1.4">${heading}</text>
  ${badge.markup}

  <!-- Month Labels -->
  ${monthLabels.map((m) => `<text x="${m.x}" y="82" font-size="11" fill="${theme.secondary}">${m.text}</text>`).join("\n  ")}

  <!-- Full Year Contribution Graph -->
  <g>
    ${graphRects.join("\n    ")}
  </g>

  <!-- Longest Streak Overlay (lights up one day at a time) -->
  <g>
    ${streakRects.join("\n    ")}
  </g>

  <!-- Legend -->
  <g transform="translate(${gStartX}, ${legendY})">
    <text x="0" y="10" font-size="11.5" fill="${theme.secondary}">${lessTxt}</text>
    ${theme.squares
      .map((c, idx) => `<rect x="${38 + idx * 16}" y="0" width="12" height="12" rx="2.8" fill="${c}"/>`)
      .join("")}
    <text x="124" y="10" font-size="11.5" fill="${theme.secondary}">${moreTxt}</text>

    <rect x="186" y="0" width="12" height="12" rx="2.8" fill="${streakFill}" stroke="${streakGlow}" stroke-width="1.4"/>
    <text x="205" y="10" font-size="11.5" fill="${theme.secondary}">${streakNote}</text>
  </g>

  <!-- Right Side Streak Metrics -->
  ${metricsMarkup}
`;

  return wrapSvg({
    width: W,
    height: H,
    ariaLabel: `Contribution streak — ${total} total contributions, ${current.length} day current streak, ${longest.length} day longest streak`,
    theme,
    regularText: regularChars,
    boldText: boldChars,
    css,
    body
  });
}

/**
 * 7a. Projects Heading Card (1280x72)
 */
export async function renderProjectsHeadingCard({ config, theme, mode }) {
  const W = 1280;
  const H = 72;
  const count = (config.projects || []).slice(0, 4).length;
  const heading = "PROJECTS";
  const rightLabel = `${count} featured repositories`;

  const squaresMarkup = theme.squares
    .map((c, idx) => {
      const delay = (idx * 0.08).toFixed(2);
      return `<rect class="ps rm-show" style="animation-delay:${delay}s" x="${36 + idx * 16}" y="30" width="12" height="12" rx="2.8" fill="${c}"/>`;
    })
    .join("\n  ");

  const css = `
@keyframes pSq {
  0%, 2% { opacity: 0; transform: scale(0.4); }
  10%, 84% { opacity: 1; transform: scale(1); }
  92%, 100% { opacity: 0; transform: scale(0.4); }
}
.ps { transform-box: fill-box; transform-origin: center; animation: pSq 11s ease-out infinite both; }
`;

  const body = `
  ${squaresMarkup}
  <text x="130" y="41" font-size="15" font-weight="700" fill="${theme.text}" letter-spacing="1.6">${heading}</text>
  <text x="${W - 36}" y="40.5" font-size="13" fill="${theme.secondary}" text-anchor="end">${escXml(rightLabel)}</text>
`;

  return wrapSvg({
    width: W,
    height: H,
    ariaLabel: `Projects — ${rightLabel}`,
    theme,
    regularText: rightLabel,
    boldText: heading,
    css,
    body
  });
}

/**
 * 7b. Individual Project Card (630x208, half width)
 */
export async function renderProjectCard({ project, index, theme, mode }) {
  const W = 630;
  const H = 208;
  const accent = mode === "dark" ? theme.squares[4] : theme.squares[3];

  const name = truncate(project.name || "repository", 34);
  const descLines = wrapText(project.description || "", 64, 2);
  const lang = project.language || "Code";
  const tags = (project.tags || []).slice(0, 3);

  const langDotColor = accent;
  const baseDelay = (index * 0.12).toFixed(2);

  // Decorative 5-square corner ripple
  const cornerSquares = theme.squares
    .slice(1)
    .map((c, i) => {
      const d = (index * 0.12 + i * 0.07).toFixed(2);
      return `<rect class="sq rm-show" style="animation-delay:${d}s" x="${W - 92 + i * 15}" y="30" width="11" height="11" rx="2.5" fill="${c}"/>`;
    })
    .join("\n  ");

  // Tags positioned from right to left cleanly
  let tagCursorX = W - 32;
  const tagElements = [];
  for (let i = tags.length - 1; i >= 0; i--) {
    const t = `#${tags[i]}`;
    const pillW = Math.max(48, t.length * 7.8 + 18);
    tagCursorX -= pillW;
    const d = (index * 0.12 + 0.22 + i * 0.07).toFixed(2);
    tagElements.push(`
      <g class="tg rm-show" style="animation-delay:${d}s">
        <rect x="${tagCursorX.toFixed(1)}" y="152" width="${pillW.toFixed(1)}" height="24" rx="6" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
        <text x="${(tagCursorX + pillW / 2).toFixed(1)}" y="168" font-size="11.5" fill="${theme.secondary}" text-anchor="middle">${escXml(t)}</text>
      </g>`);
    tagCursorX -= 8;
  }

  const css = `
@keyframes cardFade {
  0%, 2% { opacity: 0; transform: translateY(6px); }
  12%, 85% { opacity: 1; transform: translateY(0); }
  93%, 100% { opacity: 0; transform: translateY(6px); }
}
@keyframes sqPop {
  0%, 2% { opacity: 0; transform: scale(0.35); }
  11%, 85% { opacity: 1; transform: scale(1); }
  93%, 100% { opacity: 0; transform: scale(0.35); }
}
.cf { animation: cardFade 11.5s ease-out infinite both; }
.sq { transform-box: fill-box; transform-origin: center; animation: sqPop 11.5s ease-out infinite both; }
.tg { animation: cardFade 11.5s ease-out infinite both; }
`;

  const body = `
  <!-- Corner Square Ripple -->
  ${cornerSquares}

  <!-- Repo Title -->
  <g class="cf rm-show" style="animation-delay:${baseDelay}s">
    <rect x="32" y="29" width="12" height="12" rx="3" fill="${accent}"/>
    <text x="54" y="40" font-size="18" font-weight="700" fill="${theme.text}">${escXml(name)}</text>
  </g>

  <!-- Description -->
  <g class="cf rm-show" style="animation-delay:${(index * 0.12 + 0.12).toFixed(2)}s">
    ${descLines
      .map(
        (line, i) =>
          `<text x="32" y="${84 + i * 24}" font-size="14" fill="${theme.secondary}">${escXml(line)}</text>`
      )
      .join("\n    ")}
  </g>

  <!-- Divider -->
  <line x1="32" y1="136" x2="${W - 32}" y2="136" stroke="${theme.border}" stroke-width="1"/>

  <!-- Language & Tags -->
  <g class="cf rm-show" style="animation-delay:${(index * 0.12 + 0.2).toFixed(2)}s">
    <rect x="32" y="158" width="11" height="11" rx="3" fill="${langDotColor}"/>
    <text x="50" y="168" font-size="13" font-weight="700" fill="${theme.text}">${escXml(lang)}</text>
  </g>
  ${tagElements.join("\n  ")}
`;

  return wrapSvg({
    width: W,
    height: H,
    ariaLabel: `Project ${name} — ${project.description || ""} (${lang})`,
    theme,
    regularText: descLines.join("") + tags.map((t) => `#${t}`).join(""),
    boldText: name + lang,
    css,
    body
  });
}

/**
 * 8. Link Button Card (304x88)
 */
export async function renderLinkCard({ link, index, theme, mode }) {
  const W = 304;
  const H = 88;
  const accent = mode === "dark" ? theme.squares[4] : theme.squares[3];

  const title = truncate(link.name || "Link", 14);
  const handle = truncate(link.handle || "", 24);
  const handleSize = handle.length > 17 ? 11 : 12.5;
  const iconMarkup = renderIconMarkup(link.icon || link.name, accent);
  const baseDelay = (index * 0.14).toFixed(2);

  // Mini 2x2 square cluster on right
  const dots = [
    [W - 34, 32, theme.squares[1], 0],
    [W - 22, 32, theme.squares[3], 0.06],
    [W - 34, 44, theme.squares[2], 0.12],
    [W - 22, 44, theme.squares[4], 0.18]
  ]
    .map(
      ([x, y, c, extra]) =>
        `<rect class="ls rm-show" style="animation-delay:${(index * 0.14 + extra).toFixed(2)}s" x="${x}" y="${y}" width="8" height="8" rx="2" fill="${c}"/>`
    )
    .join("\n  ");

  const css = `
@keyframes linkIn {
  0%, 2% { opacity: 0; transform: scale(0.92); }
  11%, 85% { opacity: 1; transform: scale(1); }
  93%, 100% { opacity: 0; transform: scale(0.92); }
}
.ls { transform-box: fill-box; transform-origin: center; animation: linkIn 11s ease-out infinite both; }
.lk { transform-box: fill-box; transform-origin: center; animation: linkIn 11s ease-out infinite both; }
`;

  const body = `
  <g class="lk rm-show" style="animation-delay:${baseDelay}s">
    <rect x="20" y="20" width="48" height="48" rx="11" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
    <g transform="translate(32, 32) scale(1)">
      ${iconMarkup}
    </g>
    <text x="82" y="41" font-size="16" font-weight="700" fill="${theme.text}">${escXml(title)}</text>
    <text x="82" y="61" font-size="${handleSize}" fill="${theme.secondary}">${escXml(handle)}</text>
  </g>
  ${dots}
`;

  return wrapSvg({
    width: W,
    height: H,
    ariaLabel: `${title}: ${handle}`,
    theme,
    regularText: handle,
    boldText: title,
    css,
    body
  });
}

/**
 * 9. Footer Card (1280x112)
 * "git push origin main", a bar of squares filling up, then "Everything up-to-date".
 */
export async function renderFooterCard({ theme, mode }) {
  const W = 1280;
  const H = 112;
  const accent = mode === "dark" ? theme.squares[4] : theme.squares[3];

  const cmd = "$ git push origin main";
  const status = "Everything up-to-date";

  const barCount = 28;
  const bCell = 15;
  const bGap = 5;
  const bPitch = bCell + bGap; // 20px -> 28*20 - 5 = 555px
  const barStartX = 352;
  const barY = 48.5;

  const barRects = [];
  for (let i = 0; i < barCount; i++) {
    const x = barStartX + i * bPitch;
    const t = i / (barCount - 1);
    const fill =
      t < 0.25
        ? theme.squares[1]
        : t < 0.55
          ? theme.squares[2]
          : t < 0.85
            ? theme.squares[3]
            : theme.squares[4];
    const delay = (0.15 + i * 0.055).toFixed(3);
    barRects.push(
      `<rect x="${x}" y="${barY}" width="${bCell}" height="${bCell}" rx="3.5" fill="${theme.squares[0]}"/>`
    );
    barRects.push(
      `<rect class="fb rm-show" style="animation-delay:${delay}s" x="${x}" y="${barY}" width="${bCell}" height="${bCell}" rx="3.5" fill="${fill}"/>`
    );
  }

  const doneDelay = (0.15 + barCount * 0.055 + 0.1).toFixed(2);
  const css = `
@keyframes barFill {
  0%, 1% { opacity: 0; transform: scale(0.4); }
  7%, 85% { opacity: 1; transform: scale(1); }
  93%, 100% { opacity: 0; transform: scale(0.4); }
}
@keyframes statusIn {
  0%, 2% { opacity: 0; transform: translateX(-6px); }
  10%, 85% { opacity: 1; transform: translateX(0); }
  93%, 100% { opacity: 0; transform: translateX(-6px); }
}
.fb { transform-box: fill-box; transform-origin: center; animation: barFill 11s ease-out infinite both; }
.st { animation: statusIn 11s ease-out infinite both; }
`;

  const body = `
  <rect x="36" y="51" width="10" height="10" rx="2.5" fill="${accent}"/>
  <text x="56" y="61" font-size="16" font-weight="700" fill="${theme.text}">${escXml(cmd)}</text>

  <!-- Progress Bar of Squares -->
  <g>
    ${barRects.join("\n    ")}
  </g>

  <!-- Completion Status -->
  <g class="st rm-show" style="animation-delay:${doneDelay}s">
    <rect x="${W - 294}" y="44" width="258" height="26" rx="7" fill="${theme.squares[0]}" stroke="${accent}" stroke-width="1"/>
    <rect x="${W - 282}" y="53" width="8" height="8" rx="2" fill="${accent}"/>
    <text x="${W - 266}" y="61.5" font-size="14" font-weight="700" fill="${theme.text}">${escXml(status)}</text>
  </g>
`;

  return wrapSvg({
    width: W,
    height: H,
    ariaLabel: `${cmd} — ${status}`,
    theme,
    regularText: "",
    boldText: cmd + status,
    css,
    body
  });
}
