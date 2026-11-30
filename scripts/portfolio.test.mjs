import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import puppeteer from 'puppeteer-core';
import { preview } from 'vite';

const desktop = { width: 1280, height: 800 };
const phone = { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const sceneRequest = (request) => /\/assets\/Scene-[^/]+\.js$/.test(new URL(request.url()).pathname);
let server, browser, origin;

before(async () => {
  server = await preview({ logLevel: 'error', preview: { host: '127.0.0.1', port: 0 } });
  origin = `http://127.0.0.1:${server.httpServer.address().port}`;
  const chrome = process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' };
  browser = await puppeteer.launch({
    ...chrome,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
});

after(async () => {
  await browser?.close();
  await server?.close();
});

async function pageFor(t, viewport = desktop) {
  const context = await browser.createBrowserContext();
  t.after(() => context.close());
  const page = await context.newPage();
  await page.setViewport(viewport);
  return page;
}

test('the grid and case studies work while the scene chunk is pending or fails', async (t) => {
  const page = await pageFor(t);
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await page.setRequestInterception(true);
  page.on('request', (request) => {
    if (!sceneRequest(request)) return request.continue();
  });
  const pending = page.waitForRequest(sceneRequest);
  await page.goto(origin, { waitUntil: 'domcontentloaded' });
  const scene = await pending;

  const browse = '.hero-actions a';
  assert.equal(await page.$eval(browse, (link) => {
    const { x, y, width, height } = link.getBoundingClientRect();
    return link === document.elementFromPoint(x + width / 2, y + height / 2);
  }), true);
  await page.click(browse);
  await page.click('#work .card');
  await page.waitForSelector('[role="dialog"] h2', { visible: true });
  await scene.abort();
  await page.waitForSelector('.stage', { hidden: true });
  await page.keyboard.press('Escape');
  await page.waitForSelector('[role="dialog"]', { hidden: true });
  assert.equal(await page.$eval('#work .grid', (grid) => grid.querySelectorAll('.card').length), 19);
});

test('a phone without WebGL keeps the thumbnail, arrows and direct case study links', async (t) => {
  const page = await pageFor(t, phone);
  const sceneRequests = [];
  page.on('request', (request) => { if (sceneRequest(request)) sceneRequests.push(request.url()); });
  await page.evaluateOnNewDocument(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...options) {
      return kind === 'webgl2' ? null : getContext.call(this, kind, ...options);
    };
  });
  await page.goto(origin, { waitUntil: 'domcontentloaded' });
  await page.$eval('.hero-preview img', (image) => image.decode());
  await page.click('.ring-ctl button[aria-label="Next project"]');
  await page.waitForFunction(() => document.querySelector('.count b')?.textContent === '02');
  await page.keyboard.press('ArrowLeft');
  await page.waitForFunction(() => document.querySelector('.count b')?.textContent === '01');
  assert.equal(await page.$('.drag-layer'), null);
  await page.setViewport({ ...phone, width: 320, height: 568 });
  assert.equal(await page.$eval('.hero-preview img', (image) => {
    const preview = image.getBoundingClientRect();
    return preview.height > 0
      && document.querySelector('.hero-top').getBoundingClientRect().bottom <= preview.top
      && preview.bottom <= document.querySelector('.focus-card').getBoundingClientRect().top;
  }), true);

  await page.goto(`${origin}/#/p/halo`);
  await page.waitForSelector('[role="dialog"][aria-label="HALO case study"]');
  assert.deepEqual(sceneRequests, []);
});
