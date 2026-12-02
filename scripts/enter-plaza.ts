import type { Page } from 'puppeteer-core';

/** Enter freeroam through the public TV controls before exercising a cartridge. */
export async function enterPlaza(tv: Page) {
  await tv.click('[data-stage="boot"] button');
  await tv.waitForSelector('.safety-card button');
  await tv.click('.safety-card button');
  await tv.waitForSelector('[data-stage="title"] nav');
  await tv.keyboard.press('Space');
  await tv.waitForSelector('.host-dock');
}
