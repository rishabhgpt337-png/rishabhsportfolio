import { chromium } from 'playwright';

const targets = [
  { name: 'luxora', url: 'https://luxorafinale.vercel.app/' },
  { name: 'kourage', url: 'https://kouragefitness.in/' },
  { name: 'kuro', url: 'https://kuro-agency-website.vercel.app/' },
];

const browser = await chromium.launch();

for (const t of targets) {
  const ctx = await browser.newContext({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1.5,
    reducedMotion: 'reduce',
  });
  const page = await ctx.newPage();
  try {
    await page.goto(t.url, { waitUntil: 'networkidle', timeout: 60000 });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(4500);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(500);
    await page.screenshot({ path: `assets/cover-${t.name}.jpg`, type: 'jpeg', quality: 88 });
    console.log(`captured ${t.name}`);
  } catch (err) {
    console.error(`FAILED ${t.name}: ${err.message}`);
    process.exitCode = 1;
  } finally {
    await ctx.close();
  }
}

await browser.close();
