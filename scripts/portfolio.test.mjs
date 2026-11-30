import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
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

test('opening a direct case study delays the scene until the visitor returns to the hero', async (t) => {
  const page = await pageFor(t);
  const requests = [];
  page.on('request', (request) => { if (sceneRequest(request)) requests.push(request.url()); });
  await page.goto(`${origin}/#/p/halo`, { waitUntil: 'domcontentloaded' });
  const dialog = '[role="dialog"][aria-label="HALO case study"]';
  await page.waitForSelector(dialog);
  await page.$eval(`${dialog} .cs-hero img`, (image) => image.decode());
  assert.deepEqual(requests, []);
  await page.keyboard.press('Escape');
  await page.waitForSelector(dialog, { hidden: true });
  await page.waitForSelector('.stage.is-ready');
  assert.equal(requests.length, 1);
});

test('3D drawing pauses outside the hero, in a hidden tab and behind a case study', async (t) => {
  const page = await pageFor(t, phone);
  await page.evaluateOnNewDocument(() => {
    window.portfolioDrawCalls = 0;
    const prototype = WebGL2RenderingContext.prototype;
    const draw = prototype.drawElements;
    prototype.drawElements = function (...args) {
      window.portfolioDrawCalls++;
      return draw.apply(this, args);
    };
  });
  const draws = () => page.evaluate(() => window.portfolioDrawCalls);
  const resumed = (count) => page.waitForFunction((previous) => window.portfolioDrawCalls > previous, {}, count);
  const paused = async () => {
    await delay(120);
    const count = await draws();
    await delay(250);
    assert.equal(await draws(), count);
    return count;
  };

  await page.goto(origin, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.stage.is-ready');
  await resumed(await draws());

  await page.$eval('#work', (work) => work.scrollIntoView());
  await page.waitForSelector('.stage.is-ready', { hidden: true });
  const offscreen = await paused();
  assert.ok(await page.$('.stage canvas'));
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForSelector('.stage.is-ready');
  await resumed(offscreen);

  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const hidden = await paused();
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await resumed(hidden);

  await page.click('.focus-card button');
  await page.waitForSelector('[role="dialog"]');
  const modal = await paused();
  await page.keyboard.press('Escape');
  await page.waitForSelector('[role="dialog"]', { hidden: true });
  await resumed(modal);

  const before = await page.$eval('.count b', (count) => count.textContent);
  await page.click('.ring-ctl button[aria-label="Next project"]');
  await page.waitForFunction((count) => document.querySelector('.count b').textContent !== count, {}, before);

  await page.$eval('.stage canvas', (canvas) => {
    canvas.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext();
  });
  await page.waitForSelector('.stage', { hidden: true });
  assert.ok(await page.$('.hero-preview:not(.is-hidden)'));
});
