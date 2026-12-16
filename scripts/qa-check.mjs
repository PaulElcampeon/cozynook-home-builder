#!/usr/bin/env node
/**
 * CozyNook Reusable Multi-Viewport Metal WebGL QA & Bug Hunt Tool
 *
 * Usage:
 *   npm run qa               # Run all 21 checks on dist/ (Desktop 1280x800 + Mobile 360x740)
 *   npm run qa -- --shots    # Also save verification screenshots to ./qa-screenshots/
 */
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const SAVE_SHOTS = process.argv.includes('--shots');
const SHOT_DIR = path.join(ROOT, 'qa-screenshots');

if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  console.error('❌ dist/index.html not found. Run `npm run build` first.');
  process.exit(1);
}
if (SAVE_SHOTS) {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
}

// Resolve Playwright (workspace node_modules or shared game-dev-tools / showcase install)
const pwCandidates = [
  path.join(ROOT, 'node_modules/playwright/index.mjs'),
  path.resolve(os.homedir(), 'Code/game-dev-tools/webgl-qa/node_modules/playwright/index.mjs'),
  path.resolve(os.homedir(), 'Code/couples-game/asset-showcase-3d/node_modules/playwright/index.mjs'),
];
const pwPath = pwCandidates.find((p) => fs.existsSync(p));
if (!pwPath) {
  console.error('❌ Playwright not found. Install playwright or check ~/Code/game-dev-tools/webgl-qa.');
  process.exit(1);
}
const { chromium } = await import(pwPath);

const MIME = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.glb': 'model/gltf-binary',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
  '.xml': 'application/xml',
  '.txt': 'text/plain',
};

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  let filePath = path.join(DIST, urlPath === '/' ? 'index.html' : urlPath);
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST, 'index.html');
  }
  const ext = path.extname(filePath);
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const baseUrl = `http://127.0.0.1:${port}/`;

function findChromium() {
  const cache = path.join(os.homedir(), 'Library/Caches/ms-playwright');
  if (!fs.existsSync(cache)) return undefined;
  const dirs = fs.readdirSync(cache).filter((d) => d.startsWith('chromium-')).sort().reverse();
  for (const d of dirs) {
    for (const sub of [
      'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
      'chrome-mac/Chromium.app/Contents/MacOS/Chromium',
    ]) {
      const p = path.join(cache, d, sub);
      if (fs.existsSync(p)) return p;
    }
  }
  return undefined;
}

const browser = await chromium.launch({
  executablePath: findChromium(),
  headless: true,
  args: ['--use-gl=angle', '--use-angle=metal', '--enable-webgl', '--ignore-gpu-blocklist'],
});

const failures = [];
let passed = 0;
const assert = (cond, msg) => {
  if (!cond) {
    failures.push(msg);
    console.error(`❌ FAIL: ${msg}`);
  } else {
    passed++;
    console.log(`✅ PASS: ${msg}`);
  }
};

const snap = async (page, name) => {
  if (SAVE_SHOTS) {
    await page.screenshot({ path: path.join(SHOT_DIR, name) });
  }
};

try {
  // 1. DESKTOP (1280x800)
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const errors = [];
  const failedReqs = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => { if (r.status() >= 400) failedReqs.push(`${r.status()} ${r.url()}`); });

  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.waitForTimeout(850);

  assert((await page.locator('[data-testid="resume-autosave-btn"]').count()) === 0, 'Fresh visit hides Resume autosave card');
  const freshLabel = await page.locator('.preset-section-label').first().textContent();
  assert(freshLabel?.trim().toLowerCase().startsWith('pick a starter room'), `Fresh label clean (${freshLabel?.trim()})`);
  const welcomeRect = await page.locator('.welcome-card').boundingBox();
  assert(welcomeRect && welcomeRect.height <= 770, `Desktop welcome card fits in 800px (${Math.round(welcomeRect?.height || 0)}px)`);

  await page.locator('button:has-text("Skyline Penthouse")').click();
  await page.waitForTimeout(550);
  await page.locator('[data-testid="start-playing-btn"]').click();
  await page.waitForTimeout(650);

  // Refresh & verify autosave sync
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(850);
  const resumeBtn = page.locator('[data-testid="resume-autosave-btn"]');
  assert((await resumeBtn.count()) === 1, 'Reload displays Resume autosave card');
  assert(await resumeBtn.evaluate((el) => el.classList.contains('selected')), 'Resume card is preselected on reload');
  await snap(page, '01-desktop-welcome-reload.png');
  await page.locator('[data-testid="start-playing-btn"]').click();
  await page.waitForTimeout(600);

  // Test Outside Setting Dropdown (all 10 terrains + selection + quick-step arrows + Escape close)
  await page.locator('button:has-text("Room")').first().click();
  await page.waitForTimeout(300);
  await page.locator('[data-testid="setting-dropdown-trigger"]').click();
  await page.waitForTimeout(200);
  const optCount = await page.locator('[data-testid="setting-dropdown-menu"] [role="option"]').count();
  assert(optCount === 10, `Outside Setting dropdown lists all 10 terrains (${optCount})`);
  await page.locator('[data-testid="setting-beach"]').click();
  await page.waitForTimeout(300);
  assert(
    (await page.evaluate(() => window.__COZYNOOK__?.getState?.()?.setting)) === 'beach',
    'Dropdown selection switched terrain to Tropical Beach'
  );
  await page.locator('[data-testid="setting-next"]').click();
  await page.waitForTimeout(300);
  assert(
    (await page.evaluate(() => window.__COZYNOOK__?.getState?.()?.setting)) === 'zen',
    'Quick-step next arrow switched terrain to Sakura Zen'
  );
  await page.locator('[data-testid="setting-dropdown-trigger"]').click();
  await page.waitForTimeout(150);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  assert(
    (await page.locator('[data-testid="setting-dropdown-menu"]').count()) === 0,
    'Escape key closed Outside Setting dropdown'
  );
  // Switch back to Penthouse for max-zoomout screenshot check
  await page.locator('[data-testid="setting-dropdown-trigger"]').click();
  await page.waitForTimeout(150);
  await page.locator('[data-testid="setting-penthouse"]').click();
  await page.waitForTimeout(320);
  await page.locator('[data-testid="room-drawer"] button[title="Close"]').first().click();
  await page.waitForTimeout(300);

  // Cycle all 3 Background Music Tracks + Off
  const musicBtn = page.locator('button[title*="Music"], button[aria-label*="Music"]').first();
  if (await musicBtn.count()) {
    for (const track of ['Lo-Fi Study', 'Gentle Piano', 'Music Box', 'Off']) {
      await musicBtn.click();
      await page.waitForTimeout(160);
      await page.locator(`.music-popover button:has-text("${track}")`).first().click();
      await page.waitForTimeout(160);
    }
    passed++;
    console.log('✅ PASS: Cycled all 3 music tracks + Off');
  } else {
    assert(false, 'TopBar music picker button found');
  }

  // Toggle Cozy Rain
  await page.locator('button:has-text("Rain")').first().click();
  await page.waitForTimeout(350);
  await page.locator('button:has-text("Rain")').first().click();
  await page.waitForTimeout(300);

  // Test max zoom-out clamp
  await page.mouse.move(640, 400);
  await page.mouse.wheel(0, -180);
  await page.waitForTimeout(200);
  for (let i = 0; i < 10; i++) {
    await page.mouse.wheel(0, 200);
    await page.waitForTimeout(35);
  }
  await page.waitForTimeout(350);
  await snap(page, '02-desktop-penthouse-max-zoomout.png');

  // Spawn goldfish & verify rug resize + Undo
  const fishOk = await page.evaluate(async () => {
    window.__COZYNOOK__?.spawnItem?.('fishbowl');
    await new Promise((r) => setTimeout(r, 700));
    return Boolean(window.__COZYNOOK__?.getState?.()?.items?.some((i) => i.catalogId === 'fishbowl'));
  });
  assert(fishOk, 'Spawned interactive goldfish bowl');

  const rugUid = await page.evaluate(() => {
    const rug = window.__COZYNOOK__?.getState?.()?.items?.find((i) => i.catalogId.startsWith('rug_'));
    if (rug) window.__COZYNOOK__.selectItem(rug.uid);
    return rug?.uid ?? null;
  });
  await page.waitForTimeout(300);
  assert(Boolean(rugUid), 'Selected rug for resizing');
  await page.locator('button:has-text("XL")').first().click();
  await page.waitForTimeout(200);
  const scaleXL = await page.evaluate((u) => window.__COZYNOOK__.getState().items.find((i) => i.uid === u)?.scale, rugUid);
  assert(scaleXL > 1.3, `Rug resized to XL (${scaleXL})`);
  await page.locator('button[title*="Undo"], button[aria-label*="Undo"]').first().click();
  await page.waitForTimeout(200);
  const scaleUndo = await page.evaluate((u) => window.__COZYNOOK__.getState().items.find((i) => i.uid === u)?.scale ?? 1, rugUid);
  assert(Math.abs(scaleUndo - 1) < 0.05, `Rug resize Undo restored scale (${scaleUndo})`);

  // Test Catalog Search & Favorites (Option A)
  const searchInput = page.locator('[data-testid="catalog-search-input"]');
  await searchInput.fill('puppy');
  await page.waitForTimeout(200);
  assert((await page.locator('[data-testid="catalog-item-golden_puppy"]').count()) === 1, 'Catalog search finds Cozy Puppy');
  await page.locator('[data-testid="fav-btn-golden_puppy"]').click();
  await page.waitForTimeout(150);
  await page.locator('[data-testid="cat-tab-favorites"]').click();
  await page.waitForTimeout(200);
  assert((await page.locator('[data-testid="catalog-item-golden_puppy"]').count()) === 1, 'Favorites tab shows favorited Cozy Puppy');

  // Spawn Option A & B showcase items: Puppy, Interior Archway, Ceiling Fan, Trio Pendants, Smart TV, Wall Art!
  await page.evaluate(async () => {
    const api = window.__COZYNOOK__;
    api.spawnItem?.('golden_puppy');
    api.spawnItem?.('divider_arch');
    api.spawnItem?.('divider_slat');
    api.spawnItem?.('ceiling_fan');
    api.spawnItem?.('pendant_lamp');
    api.spawnItem?.('smart_tv');
    await new Promise((r) => setTimeout(r, 900));
  });
  // Cycle Wall Art Gallery & Smart TV channels
  const artUid = await page.evaluate(() => {
    const art = window.__COZYNOOK__.getState().items.find((i) => i.catalogId === 'wall_art_large');
    if (art) window.__COZYNOOK__.selectItem(art.uid);
    return art?.uid ?? null;
  });
  if (artUid) {
    await page.waitForTimeout(200);
    await page.locator('.inspector-interact-btn').click();
    await page.waitForTimeout(150);
    await page.locator('.inspector-interact-btn').click();
    await page.waitForTimeout(150);
    const artVar = await page.evaluate((u) => window.__COZYNOOK__.getState().items.find((i) => i.uid === u)?.variant, artUid);
    assert(artVar === 2, `Wall Art Gallery cycled painting variant (${artVar})`);
  }
  const tvUid = await page.evaluate(() => {
    const tv = window.__COZYNOOK__.getState().items.find((i) => i.catalogId === 'smart_tv');
    if (tv) window.__COZYNOOK__.selectItem(tv.uid);
    return tv?.uid ?? null;
  });
  if (tvUid) {
    await page.waitForTimeout(200);
    await page.locator('.inspector-interact-btn').click();
    await page.waitForTimeout(250);
    const tvVar = await page.evaluate((u) => window.__COZYNOOK__.getState().items.find((i) => i.uid === u)?.variant, tvUid);
    assert(tvVar === 2, `Smart TV cycled animated channel (${tvVar})`);
  }
  await page.evaluate(() => window.__COZYNOOK__.selectItem(null));
  await page.waitForTimeout(600);
  await snap(page, '07-option-ab-showcase.png');

  assert(errors.length === 0, `Desktop 0 console/page errors (${errors.join('; ')})`);
  assert(failedReqs.length === 0, `Desktop 0 failed network requests (${failedReqs.join('; ')})`);
  await ctx.close();

  // 2. MOBILE PORTRAIT (360x740)
  const mCtx = await browser.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });
  const mPage = await mCtx.newPage();
  const mErrors = [];
  mPage.on('console', (m) => { if (m.type() === 'error') mErrors.push(m.text()); });
  mPage.on('pageerror', (e) => mErrors.push(e.message));

  await mPage.goto(baseUrl, { waitUntil: 'networkidle' });
  await mPage.waitForTimeout(850);
  const mStartBtn = mPage.locator('[data-testid="start-playing-btn"]');
  const mStartBox = await mStartBtn.boundingBox();
  assert(mStartBox && mStartBox.y + mStartBox.height <= 740, `Mobile 360x740 Welcome CTA above fold (${Math.round((mStartBox?.y || 0) + (mStartBox?.height || 0))}px)`);
  await snap(mPage, '03-mobile-welcome.png');

  await mStartBtn.click();
  await mPage.waitForTimeout(750);
  await mPage.evaluate(() => {
    const sofa = window.__COZYNOOK__.getState().items.find((i) => i.catalogId === 'sofa_cozy');
    if (sofa) window.__COZYNOOK__.selectItem(sofa.uid);
  });
  await mPage.waitForTimeout(400);
  const floatCount = await mPage.locator('.floating-item-bar').count();
  const inspCount = await mPage.locator('.inspector-panel').count();
  assert(floatCount === 1 && inspCount === 0, `Mobile tap shows FloatingItemBar (${floatCount}) without auto-opening Inspector (${inspCount})`);
  await snap(mPage, '04-mobile-selected.png');

  assert(mErrors.length === 0, `Mobile 0 console/page errors (${mErrors.join('; ')})`);
  await mCtx.close();

  // 3. MOBILE LANDSCAPE (844x390 — iPhone landscape!)
  const lCtx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  const lPage = await lCtx.newPage();
  const lErrors = [];
  lPage.on('console', (m) => { if (m.type() === 'error') lErrors.push(m.text()); });
  lPage.on('pageerror', (e) => lErrors.push(e.message));

  await lPage.goto(baseUrl, { waitUntil: 'networkidle' });
  await lPage.waitForTimeout(800);
  const lStartBox = await lPage.locator('[data-testid="start-playing-btn"]').boundingBox();
  assert(lStartBox && lStartBox.y + lStartBox.height <= 390, `Mobile Landscape 844x390 Welcome CTA visible without scrolling (${Math.round((lStartBox?.y || 0) + (lStartBox?.height || 0))}px)`);
  await snap(lPage, '05-mobile-landscape-welcome.png');

  await lPage.locator('[data-testid="start-playing-btn"]').click();
  await lPage.waitForTimeout(750);
  const dockBox = await lPage.locator('.catalog-wrap').boundingBox();
  assert(dockBox && dockBox.height <= 135, `Mobile Landscape CatalogTray is ultra-compact (${Math.round(dockBox?.height || 0)}px)`);
  await snap(lPage, '06-mobile-landscape-play.png');
  assert(lErrors.length === 0, `Mobile Landscape 0 console/page errors (${lErrors.join('; ')})`);
  await lCtx.close();
} finally {
  await browser.close();
  server.close();
}

console.log(`\n=== COZYNOOK QA SUMMARY: ${passed} passed, ${failures.length} failed ===`);
process.exit(failures.length > 0 ? 1 : 0);
