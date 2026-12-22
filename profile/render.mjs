import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildPortraitGrid } from "./lib/portrait.mjs";
import { buildSampleGithubData } from "./lib/sample-data.mjs";
import {
  renderAboutCard,
  renderFooterCard,
  renderHeaderCard,
  renderLanguagesCard,
  renderLinkCard,
  renderProjectCard,
  renderProjectsHeadingCard,
  renderStackCard,
  renderStatsCard,
  renderStreakCard
} from "./lib/cards.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const CONFIG_PATH = path.join(__dirname, "config.json");
const DATA_PATH = path.join(__dirname, "data", "github.json");
const CARDS_DIR = path.join(__dirname, "cards");
const README_PATH = path.join(ROOT_DIR, "README.md");

async function loadGithubData(username) {
  try {
    const raw = await fs.readFile(DATA_PATH, "utf8");
    const parsed = JSON.parse(raw);
    return { ...parsed, isSample: false };
  } catch {
    console.log("profile/data/github.json not found — using clearly labeled sample data.");
    return buildSampleGithubData(username);
  }
}

function pictureTag({ name, alt, width }) {
  return [
    `<picture>`,
    `  <source media="(prefers-color-scheme: dark)" srcset="./profile/cards/${name}-dark.svg">`,
    `  <source media="(prefers-color-scheme: light)" srcset="./profile/cards/${name}-light.svg">`,
    `  <img alt="${alt.replace(/"/g, "&quot;")}" src="./profile/cards/${name}-light.svg" width="${width}">`,
    `</picture>`
  ].join("\n");
}

function linkedPictureTag({ href, name, alt, width }) {
  return `<a href="${href}">\n${pictureTag({ name, alt, width })}\n</a>`;
}

function buildReadme(config) {
  const headerName = config.headerName || config.username || "Profile";
  const projects = (config.projects || []).slice(0, 4);
  const links = (config.links || []).slice(0, 4);

  const projectPair1 = projects
    .slice(0, 2)
    .map((p, i) =>
      linkedPictureTag({
        href: p.url,
        name: `project-${i + 1}`,
        alt: `${p.name}: ${p.description}`,
        width: "49%"
      })
    )
    .join("\n");

  const projectPair2 = projects
    .slice(2, 4)
    .map((p, i) =>
      linkedPictureTag({
        href: p.url,
        name: `project-${i + 3}`,
        alt: `${p.name}: ${p.description}`,
        width: "49%"
      })
    )
    .join("\n");

  const linkRow = links
    .map((l, i) =>
      linkedPictureTag({
        href: l.url,
        name: `link-${i + 1}`,
        alt: `${l.name} (${l.handle})`,
        width: "23%"
      })
    )
    .join("\n");

  return `<p align="center">
${pictureTag({
  name: "header",
  alt: `${headerName} — ${config.role || ""} (${config.location || ""})`,
  width: "100%"
})}
</p>

<p align="center">
${pictureTag({
  name: "about",
  alt: `About ${headerName} as a git log`,
  width: "100%"
})}
</p>

<p align="center">
${pictureTag({
  name: "stack",
  alt: `Tech stack: ${(config.stack || []).map((t) => t.name).join(", ")}`,
  width: "100%"
})}
</p>

<p align="center">
${pictureTag({
  name: "stats",
  alt: `GitHub statistics for @${config.username}`,
  width: "49%"
})}
${pictureTag({
  name: "languages",
  alt: `Top programming languages for @${config.username}`,
  width: "49%"
})}
</p>

<p align="center">
${pictureTag({
  name: "streak",
  alt: `GitHub contribution calendar and streak for @${config.username}`,
  width: "100%"
})}
</p>

<p align="center">
${pictureTag({
  name: "projects-heading",
  alt: "Selected projects",
  width: "100%"
})}
</p>

<p align="center">
${projectPair1}
</p>

<p align="center">
${projectPair2}
</p>

<p align="center">
${linkRow}
</p>

<p align="center">
${pictureTag({
  name: "footer",
  alt: "git push origin main — Everything up-to-date",
  width: "100%"
})}
</p>
`;
}

async function main() {
  const config = JSON.parse(await fs.readFile(CONFIG_PATH, "utf8"));
  const data = await loadGithubData(config.username);

  const photoPath = path.resolve(ROOT_DIR, config.photo || "profile/avatar.png");
  const portraitGrid = await buildPortraitGrid(photoPath, 40);

  await fs.mkdir(CARDS_DIR, { recursive: true });
  for (const file of await fs.readdir(CARDS_DIR)) {
    if (file.endsWith(".svg")) {
      await fs.unlink(path.join(CARDS_DIR, file));
    }
  }

  const projects = (config.projects || []).slice(0, 4);
  const links = (config.links || []).slice(0, 4);

  let renderedCount = 0;

  for (const mode of ["light", "dark"]) {
    const theme = config.colors[mode];
    const jobs = [
      ["header", () => renderHeaderCard({ config, portraitGrid, theme, mode })],
      ["about", () => renderAboutCard({ config, theme, mode })],
      ["stack", () => renderStackCard({ config, theme, mode })],
      ["stats", () => renderStatsCard({ data, theme, mode })],
      ["languages", () => renderLanguagesCard({ data, theme, mode })],
      ["streak", () => renderStreakCard({ data, theme, mode })],
      ["projects-heading", () => renderProjectsHeadingCard({ config, theme, mode })],
      ...projects.map((project, index) => [
        `project-${index + 1}`,
        () => renderProjectCard({ project, index, theme, mode })
      ]),
      ...links.map((link, index) => [
        `link-${index + 1}`,
        () => renderLinkCard({ link, index, theme, mode })
      ]),
      ["footer", () => renderFooterCard({ theme, mode })]
    ];

    for (const [name, renderFn] of jobs) {
      const svg = await renderFn();
      const outPath = path.join(CARDS_DIR, `${name}-${mode}.svg`);
      await fs.writeFile(outPath, svg, "utf8");
      renderedCount++;
    }
  }

  const readme = buildReadme(config);
  await fs.writeFile(README_PATH, readme, "utf8");

  console.log(`Rendered ${renderedCount} SVG cards into profile/cards/ and updated README.md.`);
}

main().catch((err) => {
  console.error("Render failed:", err);
  process.exit(1);
});
