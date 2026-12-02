import {completePhoneTutorial} from './phone-tutorial';
import { enterPlaza } from './enter-plaza';
import puppeteer from "puppeteer-core";
import fs from "node:fs";
import assert from "node:assert/strict";
const url = process.env.TEST_URL || "http://localhost:3001",
  dir = "public/screenshots/fishing-skill";
fs.mkdirSync(dir, { recursive: true });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function main() {
  const opts = {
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
  const browser = await puppeteer.launch(opts),
    mobile = await puppeteer.launch(opts);
  const tv = await browser.newPage(),
    phone = await mobile.newPage(),
    errors: string[] = [];
  for (const p of [tv, phone])
    p.on("pageerror", (e) => {
      errors.push(String(e));
      console.log("PAGEERROR", String(e));
    });
  const click = async (p: typeof tv, text: string) =>
    p.evaluate((t) => {
      const b = Array.from(document.querySelectorAll("button")).find((b) =>
        b.textContent?.includes(t),
      );
      if (!b) throw Error("Missing " + t);
      b.click();
    }, text);
  const pointer = async (text: string, down: boolean) =>
    phone.evaluate(
      ({ text, down }) => {
        const b = Array.from(document.querySelectorAll("button")).find((b) =>
          b.textContent?.includes(text),
        );
        if (!b) throw Error("Missing " + text);
        b.dispatchEvent(
          new PointerEvent(down ? "pointerdown" : "pointerup", {
            bubbles: true,
            pointerId: 1,
          }),
        );
      },
      { text, down },
    );
  const human = () =>
    tv.evaluate(
      () =>
        Object.values((window as any).__ANGLERS__ || {}).find(
          (a: any) => !a.isBot,
        ) as any,
    );
  try {
    await tv.setViewport({ width: 1280, height: 800 });
    await phone.setViewport({
      width: 390,
      height: 844,
      isMobile: true,
      hasTouch: true,
    });
    await tv.goto(`${url}/tv`, { waitUntil: "networkidle0", timeout: 120000 });
    await enterPlaza(tv);
    await tv.waitForFunction(
      () =>
        !!document
          .querySelector("span.tracking-widest")
          ?.textContent?.match(/^[A-Z2-9]{4}$/),
    );
    const room = await tv.$eval("span.tracking-widest", (e) =>
      e.textContent!.trim(),
    );
    console.log("ROOM", room);
    await phone.goto(`${url}/play?room=${room}`, {
      waitUntil: "networkidle0",
      timeout: 120000,
    });
    await (await phone.$$("input"))[1].type("PLAYTEST");
    await click(phone, "PAIR CONTROLLER");
    await sleep(2500);
    await click(tv, "BASS");
    await completePhoneTutorial(phone);
    await phone.waitForFunction(
      () => document.body.innerText.includes("START DERBY"),
      { timeout: 45000 },
    );
    await sleep(3000);
    await phone.screenshot({ path: `${dir}/lobby.png` });
    await click(phone, "120 SEC");
    await tv.waitForFunction(() =>
      Array.from(document.querySelectorAll("button")).some(
        (b) =>
          b.textContent?.includes("120 SEC") &&
          b.getAttribute("aria-pressed") === "true",
      ),
    );
    await click(phone, "90 SEC");
    await click(phone, "START DERBY");
    await sleep(5000);
    for (const width of [390, 320]) {
      await phone.setViewport({
        width,
        height: width === 390 ? 844 : 568,
        isMobile: true,
        hasTouch: true,
      });
      await sleep(200);
      await phone.screenshot({ path: `${dir}/aim-${width}.png` });
    }
    await tv.screenshot({ path: `${dir}/lagoon-tv.png` });
    // Real press/release via mouse gives pointer capture a live pointer.
    const hold = async (text: string, ms: number) => {
      const point = await phone.evaluate((t) => {
        const b = Array.from(document.querySelectorAll("button")).find((b) =>
          b.textContent?.includes(t),
        );
        if (!b) throw Error("Missing " + t);
        const r = b.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      }, text);
      await phone.mouse.move(point.x, point.y);
      await phone.mouse.down();
      await sleep(ms);
      await phone.mouse.up();
    };
    const target = await tv.evaluate(() => {
      const a: any = Object.values((window as any).__ANGLERS__).find(
        (a: any) => !a.isBot,
      );
      const f = (window as any).__FISH_POOL__.find(
        (f: any) => f.species === "lilyBass" && f.x - a.pierX < 17,
      );
      return { aim: (f.x - a.pierX) / 18, distance: f.z };
    });
    await phone.evaluate((v) => {
      const e = document.querySelector<HTMLInputElement>(
        '[aria-label="Cast aim"]',
      )!;
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )!.set!.call(e, String(v));
      e.dispatchEvent(new Event("input", { bubbles: true }));
      e.dispatchEvent(new Event("change", { bubbles: true }));
    }, target.aim);
    await sleep(150);
    await hold("HOLD CAST", ((target.distance - 4) / 14) * 1000);
    await tv.waitForFunction(
      () =>
        Object.values((window as any).__ANGLERS__).some(
          (a: any) => !a.isBot && a.state === "WAITING",
        ),
      { timeout: 10000 },
    );
    let a = await human();
    console.log("CAST", a.targetLandingX, a.targetLandingZ);
    assert(
      a.targetLandingZ > 12 && a.targetLandingZ < 25,
      "Hold controls cast distance",
    );
    assert(Math.abs(a.bobberZ - a.targetLandingZ) < 0.1);
    await phone.waitForFunction(() =>
      document.body.innerText.includes("JIG ONCE"),
    );
    await click(phone, "JIG ONCE");
    await sleep(2000);
    await hold("HOLD RETRIEVE", 300);
    await phone.screenshot({ path: `${dir}/presentation.png` });
    console.log("PRESENTATION", await human());
    await phone.waitForFunction(
      () => document.body.innerText.includes("BITE! YANK NOW!"),
      { timeout: 20000 },
    );
    await click(phone, "BITE! YANK NOW!");
    await sleep(250);
    for (const width of [320, 390]) {
      await phone.setViewport({
        width,
        height: width === 390 ? 844 : 568,
        isMobile: true,
        hasTouch: true,
      });
      await sleep(150);
      await phone.screenshot({ path: `${dir}/fight-${width}.png` });
      const bounds = await phone.evaluate(() =>
        Array.from(
          document.querySelectorAll('[data-testid="fishing-deck"] button'),
        ).map((b) => {
          const r = b.getBoundingClientRect();
          return { bottom: r.bottom, top: r.top };
        }),
      );
      console.log("BOUNDS", width, bounds);
      assert(
        bounds.every(
          (b) => b.top >= 0 && b.bottom <= (width === 390 ? 844 : 568),
        ),
        "Fight controls fit",
      );
    }
    // Use real pointer holds and the range input to counter the fish.
    let held = false,
      caught = false;
    for (let i = 0; i < 250; i++) {
      a = await human();
      if (a.state === "CAUGHT") {
        caught = true;
        break;
      }
      if (a.state === "IDLE") throw Error(`Lost fish: ${a.message}`);
      await phone.evaluate(
        (v) => {
          const e = document.querySelector<HTMLInputElement>(
            '[aria-label="Rod counter pull"]',
          );
          if (e) {
            Object.getOwnPropertyDescriptor(
              HTMLInputElement.prototype,
              "value",
            )!.set!.call(e, String(v));
            e.dispatchEvent(new Event("input", { bubbles: true }));
            e.dispatchEvent(new Event("change", { bubbles: true }));
          }
        },
        -(a.fishPullAngle ?? 0) / 45,
      );
      const shouldHold = !a.isSurging && !a.surgeWarning;
      if (shouldHold && !held) {
        const r = await phone.evaluate(() => {
          const b = Array.from(document.querySelectorAll("button")).find((b) =>
            b.textContent?.includes("HOLD REEL"),
          );
          if (!b) return null;
          const r = b.getBoundingClientRect();
          return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
        });
        if (r) {
          await phone.mouse.move(r.x, r.y);
          await phone.mouse.down();
          held = true;
        }
      }
      if (!shouldHold && held) {
        await phone.mouse.up();
        held = false;
      }
      await sleep(90);
    }
    await phone.mouse.up();
    assert(caught, "Skilled phone play lands a fish");
    await phone.waitForFunction(
      () =>
        document.body.innerText.includes("POINTS") &&
        document.body.innerText.includes("lb"),
    );
    await sleep(400);
    await phone.screenshot({ path: `${dir}/catch.png` });
    console.log(
      "PASS real cast, presentation, hook, counter-pull and surge release",
    );
    await tv.waitForFunction(
      () => document.body.innerText.includes("DERBY PODIUM"),
      { timeout: 180000 },
    );
    await tv.screenshot({ path: `${dir}/podium.png` });
    const anglers = await tv.evaluate(() =>
      Object.values((window as any).__ANGLERS__).map((a: any) => ({
        id: a.id,
        score: a.score,
        best: a.bestCatches.length,
      })),
    );
    console.log("ROUND", anglers);
    assert(
      anglers.filter((a) => a.id.startsWith("bot_")).every((a) => a.score > 0),
      "Every bot catches fish",
    );
    await click(tv, "PLAY AGAIN");
    await sleep(1000);
    assert.equal((await human()).score, 0);
    const reset = await human();
    assert.equal(reset.state, "IDLE");
    assert.equal(reset.targetFishId, null);
    assert.equal(reset.bestCatches.length, 0);
    assert.equal(reset.lastCatch, undefined);
    await phone.waitForFunction(() =>
      document.body.innerText.includes("START DERBY"),
    );
    await click(phone, "PLAZA");
    await sleep(1000);
    assert(!(await phone.$('[data-testid="fishing-deck"]')));
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await browser.close();
    await mobile.close();
  }
}
main()
  .then(() => {
    console.log("PASS browser playthrough");
    process.exit(0);
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
