import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { enterPlaza } from './enter-plaza';
import { completePhoneTutorial } from './phone-tutorial';
import type { WorldStatePacket } from '../src/lib/types';

async function run() {
  const url = process.env.TEST_URL ?? 'http://localhost:3000';
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: true,
    args: [
      '--ignore-gpu-blocklist',
      '--use-angle=metal',
      '--disable-renderer-backgrounding',
      '--disable-background-timer-throttling',
    ],
  });
  try {
    const tv = await browser.newPage();
    const phone = await (await browser.createBrowserContext()).newPage();
    const guest = await (await browser.createBrowserContext()).newPage();
    const errors: string[] = [];
    for (const page of [tv, phone, guest]) page.on('pageerror', (error) => errors.push(String(error)));
    await tv.goto(url + '/tv');
    await enterPlaza(tv);
    const room = await tv.$eval('span.tracking-widest', (el) => el.textContent.trim());
    for (const [i, page] of [phone, guest].entries()) {
      await page.setViewport({ width: 320, height: 568, isMobile: true, hasTouch: true });
      await page.goto(url + '/play?room=' + room);
      await page.type('#join-name', i ? 'GUEST' : 'HOST');
      await page.click('button[type=submit]');
      await page.waitForSelector('.remote-shell');
    }
    await tv.keyboard.press('m');
    await tv.waitForSelector('[aria-label="Game Library"]');
    await tv.click('[data-cartridge="TILT_GAUNTLET"]');
    await completePhoneTutorial(phone);
    await phone.waitForSelector('[aria-label="Player readiness"]');
    assert.match(await tv.$eval('[aria-label="Player readiness"]', (e) => e.textContent), /1\/2 READY/);
    // Exercise the actual server start handler even though the TV overlay covers the button.
    await tv.$eval('.tilt-board button', (e) => (e as HTMLButtonElement).click());
    assert(await guest.$('[aria-label="Controller practice"]'));
    await completePhoneTutorial(guest);
    await tv.waitForSelector('[aria-label="Player readiness"]', { hidden: true });
    await tv.click('.tilt-board button');
    await phone.waitForFunction(() =>
      document.querySelector('.tilt-readout')?.textContent.includes('CHECKPOINT'),
    );
    const network = await phone.createCDPSession();
    await network.send('Network.enable');
    const movement = new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('Gyro did not move racer forward')), 10000);
      network.on('Network.webSocketFrameReceived', ({ response }) => {
        if (!response.payloadData.startsWith('42["world:state",')) return;
        const world = JSON.parse(response.payloadData.slice(2))[1] as WorldStatePacket;
        if ((world.tiltGauntletState?.marbles.find((m) => !m.isBot)?.z ?? 0) < -2) {
          clearTimeout(timer);
          resolve();
        }
      });
    });
    await phone.evaluate(() => {
      window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { beta: 0, gamma: 0 }));
      window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { beta: 24, gamma: 0 }));
    });
    await movement;
    assert.deepEqual(errors, []);
    console.log('PASS Game Library, two phone tutorials, early start blocked, countdown and gyro racing');
  } finally {
    await browser.close();
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
