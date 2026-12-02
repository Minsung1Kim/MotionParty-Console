import {completePhoneTutorial} from './phone-tutorial';
import { enterPlaza } from './enter-plaza';
import puppeteer from "puppeteer-core";
import assert from "node:assert/strict";
const url = process.env.TEST_URL || "http://localhost:3001";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function main() {
  const options = {
    executablePath:
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-background-timer-throttling",
      "--disable-renderer-backgrounding",
      "--ignore-gpu-blocklist",
      "--use-angle=metal",
    ],
  };
  const browsers = await Promise.all([
    puppeteer.launch(options),
    puppeteer.launch(options),
  ]);
  const [tv, phone] = await Promise.all(browsers.map((b) => b.newPage()));
  const errors: string[] = [];
  for (const page of [tv, phone])
    page.on("pageerror", (e) => errors.push(String(e)));
  const click = async (page: typeof tv, text: string) =>
    page.evaluate((t) => {
      const b = Array.from(document.querySelectorAll("button")).find((b) =>
        b.textContent?.includes(t),
      );
      if (!b) throw Error(t);
      b.click();
    }, text);
  try {
    await tv.setViewport({ width: 1280, height: 800 });
    await phone.setViewport({
      width: 390,
      height: 844,
      isMobile: true,
      hasTouch: true,
    });
    await tv.goto(url + "/tv", { waitUntil: "networkidle0" });
    await enterPlaza(tv);
    await tv.waitForFunction(() =>
      document
        .querySelector("span.tracking-widest")
        ?.textContent?.match(/^[A-Z2-9]{4}$/),
    );
    const room = await tv.$eval("span.tracking-widest", (e) =>
      e.textContent!.trim(),
    );
    await phone.goto(url + "/play?room=" + room, { waitUntil: "networkidle0" });
    await (await phone.$$("input"))[1].type("PRODUCTION");
    await click(phone, "PAIR CONTROLLER");
    await sleep(1500);
    await click(tv, "BASS");
    await completePhoneTutorial(phone);
    await phone.waitForFunction(() =>
      document.body.innerText.includes("START DERBY"),
    );
    await sleep(1500);
    await phone.screenshot({
      path: "public/screenshots/fishing-skill/production-lobby.png",
    });
    await click(phone, "START DERBY");
    await sleep(4500);
    await tv.screenshot({
      path: "public/screenshots/fishing-skill/production-tv.png",
    });
    const timings = await Promise.all(
      [tv, phone].map((page) =>
        page.evaluate(
          "new Promise(resolve=>{const samples=[];let last=performance.now();function frame(now){samples.push(now-last);last=now;if(samples.length<120)requestAnimationFrame(frame);else resolve(samples.sort((a,b)=>a-b)[60]);}requestAnimationFrame(frame);})",
        ),
      ),
    );
    console.log("Median frame intervals TV/phone (ms)", timings);
    for (const width of [320, 390]) {
      await phone.setViewport({
        width,
        height: width === 320 ? 568 : 844,
        isMobile: true,
        hasTouch: true,
      });
      await sleep(150);
      await phone.screenshot({
        path: `public/screenshots/fishing-skill/production-aim-${width}.png`,
      });
    }
    const point = await phone.evaluate(() => {
      const b = Array.from(document.querySelectorAll("button")).find((b) =>
        b.textContent?.includes("HOLD CAST"),
      )!;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await phone.mouse.move(point.x, point.y);
    await phone.mouse.down();
    await sleep(900);
    await phone.mouse.up();
    await phone.waitForFunction(() =>
      document.body.innerText.includes("JIG ONCE"),
    );
    await click(phone, "JIG ONCE");
    await sleep(1100);
    await phone.screenshot({
      path: "public/screenshots/fishing-skill/production-lure.png",
    });
    await click(tv, "EXIT TO PLAZA");
    await phone.waitForFunction(
      () => !document.querySelector('[data-testid="fishing-deck"]'),
    );
    assert.equal(errors.length, 0, errors.join("\n"));
    console.log(
      "PASS production TV/phone loading, shared rods, lobby, casting, jigging, responsive screens and Plaza",
    );
  } finally {
    await Promise.all(browsers.map((b) => b.close()));
  }
}
main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
