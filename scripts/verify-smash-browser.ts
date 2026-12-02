import {completePhoneTutorial} from './phone-tutorial';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { enterPlaza } from './enter-plaza';
import type { WorldStatePacket } from '../src/lib/types';

const url = process.env.TEST_URL ?? 'http://localhost:3002';

async function verifyTouchSpin() {
  const browser = await puppeteer.launch({
    executablePath:
      process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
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
    const errors: string[] = [];
    for (const page of [tv, phone]) page.on('pageerror', (error) => errors.push(String(error)));
    await phone.setViewport({ width: 320, height: 568, isMobile: true, hasTouch: true });
    await tv.bringToFront();
    await tv.goto(url + '/tv', { waitUntil: 'networkidle2' });
    await enterPlaza(tv);
    const room = await tv.$eval('span.tracking-widest', (e) => e.textContent.trim());
    await phone.goto(url + '/play?room=' + room, { waitUntil: 'networkidle2' });
    const network = await phone.createCDPSession();
    await network.send('Network.enable');
    await phone.type('#join-name', 'SPIN');
    await phone.click('button[type=submit]');
    await phone.waitForSelector('.remote-shell');
    await tv.click('[aria-label="Launch SMASH COURT"]');
    await completePhoneTutorial(phone);
    await phone.waitForSelector('.smash-deck');
    const fits = await phone.$eval('.smash-deck', (deck) => {
      const bottom = deck.getBoundingClientRect().bottom;
      return (
        deck.scrollHeight <= deck.clientHeight + 1 &&
        [...deck.querySelectorAll('button')].every((button) => {
          const rect = button.getBoundingClientRect();
          return rect.bottom <= bottom + 1 && rect.left >= 0 && rect.right <= innerWidth;
        })
      );
    });
    assert(fits, 'Small portrait screens must show the entire warmup deck, including READY TO PLAY');
    await phone.$eval('.smash-primary', (b) => (b as HTMLButtonElement).click());

    // Keep delivering real orientation events while the player uses touch controls.
    await phone.evaluate(() => {
      window.setInterval(() => {
        window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { beta: 65, gamma: 0 }));
      }, 25);
    });
    await phone.waitForFunction(
      () => document.querySelector('.smash-grip strong')?.textContent?.includes('YOUR SERVE'),
      { polling: 50 },
    );
    await phone.$eval('.smash-model', (b) => (b as HTMLButtonElement).click());
    await phone.waitForFunction(
      () => document.querySelector('.smash-grip strong')?.textContent?.includes('TOPSPIN'),
      { polling: 50, timeout: 3000 },
    );

    const contact = new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('The touch serve did not make contact')), 6000);
      network.on('Network.webSocketFrameReceived', ({ response }) => {
        if (!response.payloadData.startsWith('42["world:state",')) return;
        const [, packet] = JSON.parse(response.payloadData.slice(2)) as [string, WorldStatePacket];
        const s = packet.smashCourtState;
        if (s?.contactSerial === 1 && s.players.some((p) => !p.isBot && p.id === s.ball.lastHitterId)) {
          clearTimeout(timer);
          resolve(s.shotSpin);
        }
      });
    });
    await Promise.all([
      contact.then((spin) => assert.equal(spin, 'topspin')),
      (async () => {
        await phone.$eval('.smash-pair button:first-child', (b) => (b as HTMLButtonElement).click());
        await phone.waitForFunction(
          () => !document.querySelector<HTMLButtonElement>('.smash-primary')?.disabled,
          { polling: 30 },
        );
        await new Promise((resolve) => setTimeout(resolve, 160));
        await phone.$eval('.smash-primary', (b) => (b as HTMLButtonElement).click());
      })(),
    ]);
    assert.deepEqual(errors, []);
    console.log('PASS paired touch serve preserves selected spin through continuous orientation samples');
  } finally {
    await browser.close();
  }
}
verifyTouchSpin().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
