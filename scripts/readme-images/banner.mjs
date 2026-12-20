// The README's banner, in the website's colours, type and drawing.

import { pathToFileURL } from 'node:url';

const root = new URL('../../', import.meta.url);
const inter = pathToFileURL(
  new URL(
    'website/node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',
    root,
  ).pathname.replace(/^\/([A-Za-z]:)/, '$1'),
).href;

export const BANNER = { width: 1280, height: 320 };

const THEMES = {
  light: {
    ground: '#fbf8f5',
    ink: '#1b1b1d',
    muted: '#5c5f66',
    accent: '#b24a2f',
    line: '#eadfd8',
    ring: 'rgba(178,74,47,.10)',
    glow: 'rgba(196,85,58,.08)',
  },
  dark: {
    ground: '#17181b',
    ink: '#f4f4f6',
    muted: '#a6a8b0',
    accent: '#e0785a',
    line: '#2c2d31',
    ring: 'rgba(224,120,90,.13)',
    glow: 'rgba(224,120,90,.10)',
  },
};

const logo = (color) =>
  `<svg viewBox="0 0 32 32" fill="none" width="34" height="34"><path d="M4.34 2.5L27.66 2.5L20.16 10L11.84 10ZM29.5 4.34L29.5 27.66L22 20.16L22 11.84ZM27.66 29.5L4.34 29.5L11.84 22L20.16 22ZM2.5 27.66L2.5 4.34L10 11.84L10 20.16Z" fill="${color}" stroke="${color}" stroke-width="1.6" stroke-linejoin="round"/></svg>`;

/** A centred wordmark and one promise, as large projects do: the demo below it does the showing. */
export function bannerHtml(theme) {
  const t = THEMES[theme];
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: Inter; src: url("${inter}") format("woff2"); font-weight: 100 900; }
html, body { margin: 0; width: ${BANNER.width}px; height: ${BANNER.height}px; overflow: hidden; }
body { background: ${t.ground}; color: ${t.ink}; font-family: Inter, system-ui, sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; position: relative; text-align: center; }
.rings { position: absolute; inset: 0; background: radial-gradient(circle at 50% 50%, ${t.glow}, transparent 60%), repeating-radial-gradient(circle at 50% 50%, transparent 0 79px, ${t.ring} 79px 80px); -webkit-mask-image: radial-gradient(ellipse 60% 85% at 50% 50%, #000 30%, transparent 75%); }
.brand { position: relative; display: flex; align-items: center; gap: 14px; font-size: 30px; font-weight: 700; letter-spacing: -.02em; }
.brand svg { width: 38px; height: 38px; }
h1 { position: relative; margin: 26px 0 0; font-size: 42px; line-height: 1.08; font-weight: 750; letter-spacing: -.035em; }
h1 span { color: ${t.accent}; }
</style></head><body><div class="rings"></div>
<div class="brand">${logo('#C4553A')}<span>Clonaar Memory</span></div>
<h1>A privacy filter for AI memory.<br><span>Shared, private or never stored, one fact at a time.</span></h1>
</body></html>`;
}

/** The picture a link to the website shows in chats and social posts, as sites expect it: 1200 × 630. */
export const SOCIAL = { width: 1200, height: 630 };

/** GitHub's social preview, as GitHub asks for it: 1280 × 640. Same picture as the link one. */
export const PREVIEW = { width: 1280, height: 640 };

const ROWS = [
  ['Is into thriller movies', 'shared', 'an everyday taste'],
  ['Is saving to pay off an education loan', 'private', 'money owed'],
  ['Bank PIN is 4821', 'never_store', 'caught before any model sees it'],
];

export function socialHtml() {
  const t = THEMES.dark;
  const rows = ROWS.map(
    ([fact, placed, why]) =>
      `<tr><td class="fact">"${fact}"</td><td><code class="${placed}">${placed}</code></td><td class="why">${why}</td></tr>`,
  ).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: Inter; src: url("${inter}") format("woff2"); font-weight: 100 900; }
html, body { margin: 0; width: 100vw; height: 100vh; overflow: hidden; }
body { background: ${t.ground}; color: ${t.ink}; font-family: Inter, system-ui, sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; position: relative; text-align: center; }
.rings { position: absolute; inset: 0; background: radial-gradient(circle at 50% 40%, ${t.glow}, transparent 60%), repeating-radial-gradient(circle at 50% 40%, transparent 0 89px, ${t.ring} 89px 90px); -webkit-mask-image: radial-gradient(ellipse 70% 70% at 50% 40%, #000 30%, transparent 75%); }
.brand { position: relative; display: flex; align-items: center; gap: 14px; font-size: 30px; font-weight: 700; letter-spacing: -.02em; }
.brand svg { width: 38px; height: 38px; }
h1 { position: relative; margin: 26px 0 0; font-size: 50px; line-height: 1.08; font-weight: 750; letter-spacing: -.035em; }
table { position: relative; margin: 44px 0 0; border-collapse: collapse; font-size: 25px; text-align: left; }
td { padding: 13px 22px; border-top: 1px solid ${t.line}; }
tr:first-child td { border-top: none; }
.fact { color: ${t.ink}; }
.why { color: ${t.muted}; }
code { font-family: ui-monospace, Consolas, monospace; font-size: 23px; padding: 4px 10px; border-radius: 6px; background: ${t.line}; }
code.shared { color: #7fc79a; }
code.private { color: ${t.accent}; }
code.never_store { color: #e6b45c; }
</style></head><body><div class="rings"></div>
<div class="brand">${logo('#C4553A')}<span>Clonaar Memory</span></div>
<h1>A privacy filter for AI memory.</h1>
<table>${rows}</table>
</body></html>`;
}
