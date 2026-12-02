import type { Page } from 'puppeteer-core';
import assert from 'node:assert/strict';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function click(p: Page, text: string, scope = '') {
  await p.evaluate(
    ({ text, scope }) => {
      const root = scope ? document.querySelector(scope)! : document;
      const b = Array.from(root.querySelectorAll('button')).find(
        (b) => b.textContent?.trim() === text,
      ) as HTMLButtonElement;
      if (!b) throw Error('Missing button ' + text);
      b.click();
    },
    { text, scope },
  );
}
async function hold(p: Page) {
  const b = await p.$('[aria-label="Controller practice"] .practice-button');
  const r = await b!.boundingBox();
  assert(r);
  await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  await p.mouse.down();
  await sleep(750);
  await p.mouse.up();
  await sleep(400);
}
export async function completePhoneTutorial(p: Page) {
  await p.waitForSelector('[aria-label="Controller practice"]');
  for (let n = 0; n < 20; n++) {
    const title = await p.$eval('[aria-label="Controller practice"] h3', (e) => e.textContent);
    if (title === 'READY TO PLAY') {
      await click(p, 'I’M READY', '[aria-label="Controller practice"]');
      return;
    }
    const slider = await p.$('[aria-label="Practice steering"]');
    if (slider) {
      await slider.focus();
      await p.keyboard.press('Home');
      await p.keyboard.press('End');
      await click(p, 'STEERING READY');
    } else if (title === 'CENTER YOUR WHEEL') await click(p, 'USE TOUCH');
    else if (
      [
        'GET MOVING',
        'CHARGE & RELEASE',
        'CAST INTO THE POND',
        'CONTROL YOUR APPROACH',
        'BUILD YOUR MOMENTUM',
        'DRAW AND RELEASE',
        'ROLL DOWN THE LANE',
      ].includes(title!)
    )
      await hold(p);
    else if (title === 'READ THE BITE') {
      await sleep(1550);
      await click(p, 'BITE! STRIKE WINDOW OPEN');
    } else if (title === 'LAND IT SAFELY') {
      await click(p, 'REEL');
      await click(p, 'REEL');
      await click(p, 'EASE OFF');
      await sleep(1000);
      await click(p, 'REEL');
    } else {
      const b = await p.$('[aria-label="Controller practice"] .practice-button');
      await b!.click();
    }
    await sleep(400);
  }
  throw Error('Tutorial did not finish');
}
