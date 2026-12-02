import assert from "node:assert/strict";
import {
  createAngler,
  createFishPool,
  stepFishing,
  botInput,
  addCatch,
} from "../src/game/fishing/engine";
import { castLanding } from "../src/game/fishing/cast";
const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
for (const power of [0, 0.25, 0.5, 1])
  for (const aim of [-0.6, 0, 0.6]) {
    const c = castLanding(0, 0, aim, power);
    assert.equal(c.z, 4 + power * 30);
    assert(c.x >= -19 && c.x <= 19);
  }
const results = [];
for (let seed = 1; seed <= 12; seed++) {
  const run = (mode: "skilled" | "spam" | "held") => {
    const rng = seeded(seed),
      pool = createFishPool(rng),
      a = createAngler("p", 3);
    let caught = 0,
      last = "";
    for (let f = 0; f < 120 * 60; f++) {
      const i = botInput(a, pool, 1 / 60);
      if (mode === "spam" && a.state === "WAITING") {
        i.jigTrigger = f % 6 === 0;
        i.reelVelocity = 0.35;
      }
      if (mode === "held" && a.state === "REELING") {
        i.reelVelocity = 1;
        i.pullSteer = 0;
      }
      stepFishing({ p: a }, pool, { p: i }, 1 / 60, rng);
      if (a.state === "CAUGHT" && last !== "CAUGHT") caught++;
      last = a.state;
      assert(Number.isFinite(a.tension));
      assert(a.bestCatches.length <= 3);
    }
    return { score: a.score, caught };
  };
  const skilled = run("skilled"),
    spam = run("spam"),
    held = run("held");
  assert(skilled.caught > 0, `seed ${seed}: bot stalled`);
  results.push({ seed, skilled, spam, held });
}
console.log(JSON.stringify(results, null, 2));
assert(
  results.reduce((s, r) => s + r.skilled.score, 0) >
    results.reduce((s, r) => s + r.spam.score, 0) * 1.5,
);
assert(
  results.reduce((s, r) => s + r.skilled.score, 0) >
    results.reduce((s, r) => s + r.held.score, 0),
);
const a = createAngler("p", 0),
  pool = createFishPool(seeded(42));
for (const f of pool) addCatch(a, f);
assert.equal(a.bestCatches.length, 3);
assert.equal(
  a.score,
  a.bestCatches.reduce((s, c) => s + c.points, 0),
);
console.log(
  "PASS: cast bounds, complete seeded rounds, skill vs spam/held reel, best-three scoring.",
);

// Whole-room contention: every CPU must finish with a catch, at common frame rates.
for (const hz of [30, 60, 120])
  for (const duration of [90, 120]) {
    const rng = seeded(99),
      pool = createFishPool(rng),
      anglers = Object.fromEntries(
        Array.from({ length: 4 }, (_, i) => [
          `bot${i}`,
          createAngler(`bot${i}`, i, true),
        ]),
      );
    for (let f = 0; f < duration * hz; f++)
      stepFishing(anglers, pool, {}, 1 / hz, rng);
    for (const a of Object.values(anglers))
      assert(a.score > 0, `${hz}Hz ${duration}s ${a.id} stalled`);
    console.log(
      "Full room",
      hz,
      duration,
      Object.values(anglers).map((a) => a.score),
    );
  }
// All species are landable with the same rules; release in a run never counts as slack.
for (const species of [
  "minnow",
  "bluegill",
  "bass",
  "lilyBass",
  "lunker",
  "leviathan",
]) {
  const rng = seeded(4),
    pool = createFishPool(rng),
    fish = pool.find((f) => f.species === species)!,
    a = createAngler("p", 0);
  a.state = "REELING";
  a.targetFishId = fish.id;
  a.initialStrikeZ = fish.z;
  a.castFromX = fish.x;
  fish.targetBobberId = a.id;
  fish.behavior = "hooked";
  for (let f = 0; f < 40 * 60 && a.state === "REELING"; f++) {
    const i = botInput(a, pool, 1 / 60);
    stepFishing({ p: a }, pool, { p: i }, 1 / 60, rng);
    if (a.isSurging) assert.equal(a.slackTime, 0);
  }
  assert.equal(a.state, "CAUGHT", species + " must be catchable");
}
for (const failure of ["SLACK", "OVER_TENSION"]) {
  const pool = createFishPool(seeded(7)),
    fish = pool.find((f) => f.species === "leviathan")!,
    a = createAngler("p", 0);
  a.state = "REELING";
  a.targetFishId = fish.id;
  a.initialStrikeZ = fish.z;
  fish.targetBobberId = a.id;
  fish.behavior = "hooked";
  for (let f = 0; f < 30 * 60 && a.state === "REELING"; f++)
    stepFishing(
      { p: a },
      pool,
      {
        p: {
          steer: 0,
          throttle: 0,
          drift: false,
          reelVelocity: failure === "SLACK" ? 0 : 1,
        },
      },
      1 / 60,
      () => 0.5,
    );
  assert.equal(a.state, "IDLE");
  assert.equal(a.snapReason, failure);
  assert.equal(fish.targetBobberId, null);
}
console.log(
  "PASS multi-player rounds, all six species, surge release, slack and over-tension recovery",
);
// A noisy neighbor cannot leave a committed angler permanently waiting.
{
  const pool = createFishPool(seeded(12)),
    fish = pool.find((f) => f.species === "bass")!,
    quiet = createAngler("quiet", 0),
    noisy = createAngler("noisy", 1);
  for (const a of [quiet, noisy]) {
    a.state = "WAITING";
    a.bobberX = fish.x;
    a.bobberZ = fish.z;
  }
  quiet.targetFishId = fish.id;
  fish.targetBobberId = quiet.id;
  fish.behavior = "nibble";
  fish.timer = 2;
  noisy.jigAttempts = [0, 0];
  stepFishing(
    { quiet, noisy },
    pool,
    { noisy: { steer: 0, throttle: 0, drift: false, jigTrigger: true } },
    1 / 60,
  );
  assert.equal(quiet.targetFishId, null);
  assert.equal(quiet.state, "IDLE");
  assert.equal(fish.behavior, "flee");
}
