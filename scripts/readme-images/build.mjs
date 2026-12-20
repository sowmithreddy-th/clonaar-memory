// Makes the README's pictures, light and dark, and the picture a link to the website shows in chats:
//
//   docs/images/banner-*.png          the banner
//   docs/images/demo-*.gif            Arun, Sam and Lena share; Ravi asks two questions
//   website/public/og.png             the link picture
//   docs/images/social-preview.png    GitHub's social preview (set by hand in the repository settings)
//
// Run `pnpm build`, then `node scripts/readme-images/build.mjs`. Needs Chrome or Edge and Python
// with Pillow. The demo runs the real @clonaar/tools code (scene.mjs); with verdicts.json and
// replies.json in place no model is asked anything, and the pictures come out the same every time.

import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BANNER, bannerHtml, PREVIEW, SOCIAL, socialHtml } from './banner.mjs';
import { screenshot } from './browser.mjs';
import { demoFrames, STAGE } from './demo.mjs';
import { buildScene } from './scene.mjs';

const images = fileURLToPath(new URL('../../docs/images/', import.meta.url));
const here = fileURLToPath(new URL('.', import.meta.url));
const work = mkdtempSync(join(tmpdir(), 'clonaar-memory-readme-'));

try {
  console.log('Running the demo through the real memory tools (the first run asks the model)…');
  const scene = await buildScene();
  screenshot(socialHtml(), fileURLToPath(new URL('../../website/public/og.png', import.meta.url)), {
    ...SOCIAL,
    scale: 1,
    dark: true,
  });
  screenshot(socialHtml(), join(images, 'social-preview.png'), {
    ...PREVIEW,
    scale: 1,
    dark: true,
  });
  const jobs = [];
  for (const theme of ['light', 'dark']) {
    const dark = theme === 'dark';
    screenshot(bannerHtml(theme), join(images, `banner-${theme}.png`), {
      ...BANNER,
      scale: 2,
      dark,
    });
    const frames = demoFrames(theme, scene);
    const folder = join(work, `demo-${theme}`);
    mkdirSync(folder);
    console.log(`Drawing ${frames.length} ${theme} frames…`);
    const list = frames.map((frame, index) => {
      const file = join(folder, `${String(index).padStart(3, '0')}.png`);
      screenshot(frame.html, file, { ...STAGE, scale: 1, dark });
      return { file, ms: frame.ms };
    });
    jobs.push({ gif: join(images, `demo-${theme}.gif`), frames: list });
  }
  const manifest = join(work, 'jobs.json');
  writeFileSync(manifest, JSON.stringify(jobs));
  execFileSync('python', [join(here, 'finish.py'), manifest], { stdio: 'inherit' });
  console.log(`Done. Decided by ${scene.model}.`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
