// Makes the README's banner, light and dark, and the picture a link to the website shows in chats:
//
//   docs/images/banner-*.png          the banner
//   website/public/og.png             the link picture
//
// Run `node scripts/readme-images/build.mjs`. Needs Chrome or Edge.
//
// The demo and member-page pictures came from the memory server, which is no longer developed
// here; their builder is at the clonaar-memory@0.1.0 tag.

import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BANNER, bannerHtml, SOCIAL, socialHtml } from './banner.mjs';
import { screenshot } from './browser.mjs';

const images = fileURLToPath(new URL('../../docs/images/', import.meta.url));

screenshot(socialHtml(), fileURLToPath(new URL('../../website/public/og.png', import.meta.url)), {
  ...SOCIAL,
  scale: 1,
  dark: true,
});
for (const theme of ['light', 'dark']) {
  screenshot(bannerHtml(theme), join(images, `banner-${theme}.png`), {
    ...BANNER,
    scale: 2,
    dark: theme === 'dark',
  });
}
console.log('Done.');
