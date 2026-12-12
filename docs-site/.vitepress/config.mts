import { defineConfig } from 'vitepress'

const LIVE = 'https://warbeck.vercel.app'
const REPO = 'https://github.com/levithefirst/warbeck-app'

export default defineConfig({
  title: 'Warbeck docs',
  titleTemplate: ':title · Warbeck docs',
  description: 'How Warbeck tells you if a famous coin or stock on Solana is the real one or a copy: how a check works, how to read the answer, the data behind it, and how to run it yourself.',
  lang: 'en',
  cleanUrls: true,
  srcExclude: ['ART-DIRECTION.md', 'README.md'],
  appearance: true,
  lastUpdated: false,
  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }],
    ['link', { rel: 'apple-touch-icon', href: '/icon-512.png' }],
    ['link', { rel: 'preload', href: '/fonts/instrument-serif-400.woff2', as: 'font', type: 'font/woff2', crossorigin: '' }],
    ['link', { rel: 'preload', href: '/fonts/instrument-sans-400.woff2', as: 'font', type: 'font/woff2', crossorigin: '' }],
    ['meta', { name: 'theme-color', content: '#F6F2E8' }],
    ['meta', { property: 'og:title', content: 'Warbeck docs' }],
    ['meta', { property: 'og:description', content: 'Every coin has a pretender. How Warbeck tells the real one from the copy on Solana.' }],
  ],
  themeConfig: {
    logo: { light: '/brand/warbeck-mark-ink.svg', dark: '/brand/warbeck-mark-paper.svg', alt: 'Warbeck' },
    siteTitle: 'warbeck docs',
    nav: [
      { text: 'Guide', link: '/guide/what-is-warbeck', activeMatch: '/guide/' },
      { text: 'How it works', link: '/concepts/how-a-check-works', activeMatch: '/concepts/' },
      { text: 'Developers', link: '/dev/run-locally', activeMatch: '/dev/' },
      { text: 'Open Warbeck ↗', link: LIVE },
    ],
    sidebar: [
      { text: 'Start here', items: [
        { text: 'What Warbeck does for you', link: '/guide/what-is-warbeck' },
        { text: 'Quick start', link: '/guide/quick-start' },
        { text: 'Name or mint, both work', link: '/guide/name-or-mint' },
      ]},
      { text: 'Using it', items: [
        { text: 'Reading a result', link: '/guide/reading-a-result' },
        { text: 'Did I buy the real one?', link: '/guide/check-a-buy-or-wallet' },
        { text: 'Tokenized stocks', link: '/guide/tokenized-stocks' },
        { text: 'The real address, and fake addresses', link: '/guide/real-address' },
        { text: 'Copy next to the real coin', link: '/guide/copy-next-to-the-real-coin' },
        { text: 'Paste a whole post', link: '/guide/paste-a-post' },
        { text: 'New copies', link: '/guide/new-copies' },
        { text: 'Telegram bot', link: '/guide/telegram-bot' },
        { text: 'Warn a friend', link: '/guide/warn-a-friend' },
      ]},
      { text: 'How it works', items: [
        { text: 'How a check works', link: '/concepts/how-a-check-works' },
        { text: 'What it reads on Solana', link: '/concepts/solana' },
        { text: 'Data and credits', link: '/concepts/data-and-credits' },
        { text: 'Known limits', link: '/concepts/limits' },
      ]},
      { text: 'Developers', items: [
        { text: 'Run it locally', link: '/dev/run-locally' },
        { text: 'JSON API and Blink', link: '/dev/api' },
      ]},
      { text: 'More', items: [
        { text: 'FAQ', link: '/faq' },
        { text: 'Hackathon and links', link: '/hackathon' },
      ]},
    ],
    outline: { level: [2, 3], label: 'On this page' },
    search: { provider: 'local' },
    socialLinks: [{ icon: 'github', link: REPO }],
    docFooter: { prev: 'Previous', next: 'Next' },
    footer: { message: 'Data provided by <a href="https://www.coingecko.com/en/api">CoinGecko</a>. On-chain pools from <a href="https://www.geckoterminal.com">GeckoTerminal</a>.', copyright: 'warbeck by levithefirst · every coin has a pretender' },
  },
})
