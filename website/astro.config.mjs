// @ts-check
import starlight from '@astrojs/starlight';
import { defineConfig } from 'astro/config';

const repository = 'https://github.com/sowmithreddy-th/clonaar-memory';

// The site is served from GitHub Pages under /clonaar until it has a domain of its own.
const site = process.env.CLONAAR_SITE_URL ?? 'https://sowmithreddy-th.github.io';
const base = process.env.CLONAAR_SITE_BASE ?? '/clonaar-memory';

export default defineConfig({
  site,
  base,
  trailingSlash: 'always',
  integrations: [
    starlight({
      title: 'Clonaar Memory',
      description:
        'Your AI knows you. Clonaar Memory lets it know your people: it draws on what your family and friends chose to share to plan, decide and get things right for each of them, while their private facts stay private.',
      logo: { src: './src/assets/logo.svg' },
      favicon: '/favicon.svg',
      social: [{ icon: 'github', label: 'GitHub', href: repository }],
      editLink: { baseUrl: `${repository}/edit/main/website/` },
      lastUpdated: true,
      customCss: [
        '@fontsource-variable/inter',
        '@fontsource-variable/jetbrains-mono',
        './src/styles/theme.css',
      ],
      head: [
        { tag: 'meta', attrs: { property: 'og:image', content: `${site}${base}/og.png` } },
        { tag: 'meta', attrs: { name: 'twitter:card', content: 'summary_large_image' } },
      ],
      sidebar: [
        {
          label: 'Start here',
          items: [
            { label: 'Introduction', slug: 'start/introduction' },
            { label: 'Quick start', slug: 'start/quick-start' },
            { label: 'Try the filter', slug: 'start/playground' },
            { label: 'How it works', slug: 'start/how-it-works' },
          ],
        },
        {
          label: 'Guides',
          items: [{ label: 'Choose a model', slug: 'guides/choose-a-model' }],
        },
        {
          label: 'Reference',
          items: [
            { label: 'Privacy filter', slug: 'reference/filter' },
            { label: 'Memory tools', slug: 'reference/tools' },
            { label: 'Python', slug: 'reference/python' },
          ],
        },
        {
          label: 'Research',
          items: [
            { label: 'Paper', slug: 'research/technical-report' },
            { label: 'Dataset and leaderboard', slug: 'research/dataset' },
            { label: 'Security model', slug: 'research/security-model' },
            { label: 'Placement benchmark', slug: 'research/placement-benchmark' },
            { label: 'Leak benchmark', slug: 'research/leak-benchmark' },
            { label: 'Tool-calling evals', slug: 'research/tool-evals' },
          ],
        },
        {
          label: 'Project',
          items: [
            { label: 'Roadmap', slug: 'project/roadmap' },
            { label: 'Releasing', slug: 'project/releasing' },
            {
              label: 'Contributing',
              link: `${repository}/blob/main/CONTRIBUTING.md`,
              attrs: { target: '_blank' },
            },
            { label: 'License', slug: 'project/license' },
          ],
        },
      ],
    }),
  ],
});
