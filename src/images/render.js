// Renders post images (JPEG — Instagram's API only accepts JPEG) with Playwright.
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { templates } from './templates.js';

const RTL = new Set(['ur', 'ar']);
const SQUARE = new Set(['question', 'occasion']);

const dataUrl = (file) => {
  const ext = file.toLowerCase().endsWith('.png') ? 'png' : 'jpeg';
  return `data:image/${ext};base64,${readFileSync(file).toString('base64')}`;
};

const FONT_FILES = {
  sans400: 'noto-sans-latin-400-normal', sans700: 'noto-sans-latin-700-normal', sans800: 'noto-sans-latin-800-normal',
  naskh400: 'noto-naskh-arabic-arabic-400-normal', naskh700: 'noto-naskh-arabic-arabic-700-normal',
  nastaliq400: 'noto-nastaliq-urdu-arabic-400-normal', nastaliq700: 'noto-nastaliq-urdu-arabic-700-normal',
};
let fontCache;
// Fonts as data URLs: a page loaded with setContent may not read file:// fonts.
function fonts() {
  fontCache ??= Object.fromEntries(Object.entries(FONT_FILES).map(([k, f]) =>
    [k, `data:font/woff2;base64,${readFileSync(`fonts/${f}.woff2`).toString('base64')}`]));
  return fontCache;
}

export async function openRenderer() {
  const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
  return {
    async render(post, app, settings) {
      const [fw, fh] = settings.images.sizes.feed;
      const [sw, sh] = settings.images.sizes.square;
      const [W, H] = SQUARE.has(post.image_template) ? [sw, sh] : [fw, fh];
      const iconFile = `assets/${app.id}/icon.png`;
      const shotUrls = (post.screenshots || [])
        .map((s) => `assets/${app.id}/screenshots/${s}`)
        .filter((f) => existsSync(f))
        .map(dataUrl);
      const ctxBase = {
        app, post, W, H, shotUrls,
        lang: post.language,
        rtl: RTL.has(post.language),
        fonts: fonts(),
        iconUrl: existsSync(iconFile) ? dataUrl(iconFile) : '',
      };
      const tpl = templates[post.image_template] || templates.hero;
      const slides = post.image_template === 'carousel' ? Math.max(shotUrls.length, 1) : 1;
      const date = post.scheduled_at.slice(0, 10);
      mkdirSync('content/images', { recursive: true });
      const files = [];
      const page = await browser.newPage({ viewport: { width: W, height: H } });
      try {
        for (let i = 0; i < slides; i++) {
          const html = tpl({ ...ctxBase, slide: i, slides });
          await page.setContent(html, { waitUntil: 'load' });
          await page.evaluate(() => document.fonts.ready);
          const file = `content/images/${date}-${post.id}${slides > 1 ? `-${i + 1}` : ''}.jpg`;
          await page.screenshot({ path: file, type: 'jpeg', quality: 88 });
          files.push(file);
        }
      } finally {
        await page.close();
      }
      return files;
    },
    close: () => browser.close(),
  };
}
