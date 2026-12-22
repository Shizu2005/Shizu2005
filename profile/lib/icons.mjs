import * as simpleIcons from "simple-icons";

const bySlug = new Map();
const byTitle = new Map();

for (const icon of Object.values(simpleIcons)) {
  if (icon && typeof icon === "object" && icon.slug && icon.path) {
    bySlug.set(icon.slug.toLowerCase(), icon);
    byTitle.set(icon.title.toLowerCase(), icon);
  }
}

const SLUG_ALIASES = {
  nextjs: "nextdotjs",
  "next.js": "nextdotjs",
  nodejs: "nodedotjs",
  "node.js": "nodedotjs",
  threejs: "threedotjs",
  "three.js": "threedotjs",
  tailwind: "tailwindcss",
  postgres: "postgresql",
  ts: "typescript",
  js: "javascript"
};

/**
 * Fallback simple line icons (24x24 viewBox, stroke-based) when simple-icons
 * does not ship a brand logo (e.g. LinkedIn, Email, or custom tools).
 */
const LINE_ICONS = {
  linkedin: (color) => `
    <rect x="3" y="3" width="18" height="18" rx="3" fill="none" stroke="${color}" stroke-width="1.8"/>
    <line x1="8" y1="11" x2="8" y2="16.5" stroke="${color}" stroke-width="1.8" stroke-linecap="round"/>
    <circle cx="8" cy="8" r="1" fill="${color}"/>
    <path d="M12 16.5V11.5C12 10.6 12.8 10 13.8 10C15.1 10 16 10.9 16 12.3V16.5" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  mail: (color) => `
    <rect x="2.5" y="5" width="19" height="14" rx="2.5" fill="none" stroke="${color}" stroke-width="1.8"/>
    <path d="M3.5 6.5L12 13L20.5 6.5" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  email: (color) => LINE_ICONS.mail(color),
  globe: (color) => `
    <circle cx="12" cy="12" r="9" fill="none" stroke="${color}" stroke-width="1.8"/>
    <ellipse cx="12" cy="12" rx="4" ry="9" fill="none" stroke="${color}" stroke-width="1.6"/>
    <line x1="3.5" y1="12" x2="20.5" y2="12" stroke="${color}" stroke-width="1.6"/>
  `,
  default: (color) => `
    <rect x="3" y="4" width="18" height="16" rx="2.5" fill="none" stroke="${color}" stroke-width="1.8"/>
    <path d="M8 10L11 12.5L8 15" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
    <line x1="13" y1="15" x2="16.5" y2="15" stroke="${color}" stroke-width="1.8" stroke-linecap="round"/>
  `
};

/**
 * Returns inner SVG markup (24x24 coordinate space) for a logo.
 */
export function renderIconMarkup(iconKey, color) {
  const key = String(iconKey || "").toLowerCase().trim();
  const normalized = SLUG_ALIASES[key] || key;

  const found = bySlug.get(normalized) || byTitle.get(normalized);
  if (found) {
    return `<path d="${found.path}" fill="${color}"/>`;
  }

  const lineFn = LINE_ICONS[normalized] || LINE_ICONS.default;
  return lineFn(color);
}
