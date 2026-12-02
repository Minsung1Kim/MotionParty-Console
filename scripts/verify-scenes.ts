import { enterPlaza } from './enter-plaza';
import puppeteer from 'puppeteer-core';
import { spawn, ChildProcess } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SCREENSHOT_DIR = path.join(process.cwd(), 'public', 'screenshots');

async function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForServer(url: string, maxAttempts = 30): Promise<boolean> {
  for (let i = 0; i < maxAttempts; i++) {
    try {
      const res = await fetch(url);
      if (res.ok || res.status === 200 || res.status === 304) {
        return true;
      }
    } catch {
      // ignore connection refused while server boots
    }
    await sleep(500);
  }
  return false;
}

async function main() {
  if (!fs.existsSync(SCREENSHOT_DIR)) {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  }

  let serverProcess: ChildProcess | null = null;
  const isServerRunning = await waitForServer('http://localhost:3000/tv', 2);

  if (!isServerRunning) {
    console.log('Starting production server via tsx server.ts...');
    serverProcess = spawn('npx', ['tsx', 'server.ts'], {
      env: { ...process.env, NODE_ENV: 'production', PORT: '3000' },
      stdio: 'pipe',
    });

    serverProcess.stdout?.on('data', (data) => {
      const msg = data.toString();
      if (msg.includes('Listening') || msg.includes('Ready') || msg.includes('3000')) {
        console.log('[Server]:', msg.trim());
      }
    });

    const ready = await waitForServer('http://localhost:3000/tv', 25);
    if (!ready) {
      console.error('Server failed to start in time');
      serverProcess.kill('SIGTERM');
      process.exit(1);
    }
    console.log('Server is ready on http://localhost:3000');
  } else {
    console.log('Server is already running on http://localhost:3000');
  }

  console.log('Launching headless Chrome via puppeteer-core...');
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--ignore-gpu-blocklist',
      '--enable-gpu-rasterization',
      '--enable-webgl',
      '--use-gl=angle',
      '--use-angle=metal',
      '--window-size=1280,720',
      '--autoplay-policy=no-user-gesture-required',
    ],
    defaultViewport: {
      width: 1280,
      height: 720,
    },
  });

  const page = await browser.newPage();

  page.on('console', (msg) => {
    console.log('[BROWSER LOG]', msg.type(), msg.text());
  });

  page.on('pageerror', (err: unknown) => {
    const error = err as Error;
    console.error('[BROWSER EXCEPTION]', error?.message, error?.stack);
  });

  try {
    console.log('Navigating to http://localhost:3000/tv ...');
    await page.goto('http://localhost:3000/tv', { waitUntil: 'networkidle0', timeout: 30000 });
    await enterPlaza(page);
    await sleep(2500); // Allow Three.js canvas & WebGL models to hydrate and render frames

    // 1. PLAZA Hub Screenshot
    console.log('1. Capturing PLAZA Hub screenshot...');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '1_plaza_hub.png') });
    console.log('Saved 1_plaza_hub.png');

    // 2. DRIFT_GP Smart Broadcast Screenshot
    console.log('2. Launching DRIFT GP...');
    // Click button with text DRIFT GP
    await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      const btn = buttons.find((b) => b.textContent?.includes('DRIFT GP'));
      btn?.click();
    });
    await sleep(3500); // Allow track, karts, and lighting rig to initialize
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '2_drift_gp_broadcast.png') });
    console.log('Saved 2_drift_gp_broadcast.png');

    // 3. DRIFT_GP 4-Way Split-Screen Screenshot (Key 'V')
    console.log('3. Toggling 4-Way Split-Screen via Key [V]...');
    await page.keyboard.press('KeyV');
    await sleep(1500); // Allow split-screen scissor viewports to render
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '3_drift_gp_splitscreen.png') });
    console.log('Saved 3_drift_gp_splitscreen.png');

    // Return to Plaza
    console.log('Returning to Plaza...');
    await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      const btn = buttons.find((b) => b.textContent?.includes('PLAZA') || b.textContent?.includes('LEAVE'));
      btn?.click();
    });
    await sleep(1500);

    // 4. SUMO_ISLAND Screenshot
    console.log('4. Launching SUMO ISLAND...');
    await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      const btn = buttons.find((b) => b.textContent?.includes('SUMO ISLAND'));
      btn?.click();
    });
    await sleep(3500); // Allow arena, sweeper, karts, and ocean to render
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '4_sumo_island.png') });
    console.log('Saved 4_sumo_island.png');

    // Return to Plaza
    console.log('Returning to Plaza...');
    await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      const btn = buttons.find((b) => b.textContent?.includes('PLAZA') || b.textContent?.includes('LEAVE'));
      btn?.click();
    });
    await sleep(1500);

    // 5. BASS_DERBY Screenshot
    console.log('5. Launching BASS DERBY...');
    await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      const btn = buttons.find((b) => b.textContent?.includes('BASS DERBY'));
      btn?.click();
    });
    await sleep(3500); // Allow lagoon, pier, fish, and water shader to render
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '5_bass_derby.png') });
    console.log('Saved 5_bass_derby.png');

    console.log('ALL SCREENSHOTS CAPTURED SUCCESSFULLY!');
  } catch (err) {
    console.error('Error during browser verification:', err);
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    if (serverProcess) {
      console.log('Terminating server process...');
      serverProcess.kill('SIGTERM');
    }
    // Give 500ms for child process cleanup, then exit
    setTimeout(() => {
      process.exit(0);
    }, 500);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
