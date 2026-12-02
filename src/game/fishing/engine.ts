import type {
  AnglerWorldState,
  FishCatchInfo,
  FishTier,
  SensorInput,
} from "../../lib/types";
import { castLanding, clamp, HABITATS } from "./cast";
export const SPECIES = {
  minnow: {
    name: "SILVER MINNOW",
    tier: "MINNOW",
    points: [1, 2],
    weight: [0.2, 1.1],
    habitat: 0,
    fight: 4,
    color: "#00C2FF",
  },
  bluegill: {
    name: "BLUEGILL",
    tier: "MINNOW",
    points: [3, 3],
    weight: [0.6, 2.2],
    habitat: 0,
    fight: 5,
    color: "#4D8CFF",
  },
  bass: {
    name: "EMERALD BASS",
    tier: "BASS",
    points: [4, 7],
    weight: [2, 8],
    habitat: 1,
    fight: 7,
    color: "#00E676",
  },
  lilyBass: {
    name: "LILY BASS",
    tier: "BASS",
    points: [4, 7],
    weight: [2, 8],
    habitat: 2,
    fight: 7,
    color: "#00E676",
  },
  lunker: {
    name: "GOLDEN LUNKER",
    tier: "LUNKER",
    points: [10, 15],
    weight: [9, 22],
    habitat: 3,
    fight: 11,
    color: "#FFD600",
  },
  leviathan: {
    name: "MYTHIC LEVIATHAN",
    tier: "LUNKER",
    points: [20, 20],
    weight: [25, 40],
    habitat: 3,
    fight: 15,
    color: "#FF1493",
  },
} as const;
export type Species = keyof typeof SPECIES;
export interface FishAIEntity {
  id: string;
  x: number;
  z: number;
  homeX: number;
  homeZ: number;
  tier: FishTier;
  species: Species;
  heading: number;
  speed: number;
  targetBobberId: string | null;
  isChasing: boolean;
  behavior: "patrol" | "stalk" | "nibble" | "hooked" | "flee";
  timer: number;
  interest: number;
  nibbles: number;
  weight: number;
  points: number;
}
export interface AnglerEntity extends AnglerWorldState {
  id: string;
  pierX: number;
  pierZ: number;
  biteTimer: number;
  snapTimer: number;
  caughtAnimationTimer: number;
  castAnimProgress: number;
  targetFishId: string | null;
  isBot: boolean;
  bestCatches: FishCatchInfo[];
  initialStrikeZ: number;
  castFromX: number;
  castFromZ: number;
  clock: number;
  lastJig: number;
  jigAttempts: number[];
  jigTimer: number;
  pause: number;
  presentation: number;
  slackTime: number;
  surgeTimer: number;
  isSurging: boolean;
  surgeWarning: boolean;
  isThrashing: boolean;
  aimAngle: number;
  castPower: number;
  botCastTimer: number;
  nibbleSerial: number;
  message: string;
  messageTimer: number;
  lastAction: number;
}
export function createAngler(
  id: string,
  index: number,
  isBot = false,
): AnglerEntity {
  const x = (index - 3.5) * 1.7;
  return {
    id,
    pierX: x,
    pierZ: 0,
    state: "IDLE",
    bobberX: x,
    bobberZ: 0,
    tension: 0.3,
    reelProgress: 0,
    score: 0,
    biteTimer: 0,
    snapTimer: 0,
    caughtAnimationTimer: 0,
    castAnimProgress: 0,
    targetFishId: null,
    isBot,
    bestCatches: [],
    initialStrikeZ: 0,
    castFromX: x,
    castFromZ: 0,
    clock: 0,
    lastJig: -10,
    jigAttempts: [],
    jigTimer: 0,
    pause: 0,
    presentation: 0,
    slackTime: 0,
    surgeTimer: 3,
    isSurging: false,
    surgeWarning: false,
    isThrashing: false,
    aimAngle: 0,
    castPower: 0,
    botCastTimer: 1,
    nibbleSerial: 0,
    message: "HOLD CAST TO CHOOSE YOUR DISTANCE",
    messageTimer: 0,
    lastAction: -1,
  };
}
export function createFishPool(
  random: () => number = Math.random,
): FishAIEntity[] {
  const list: Species[] = [
    "minnow",
    "minnow",
    "minnow",
    "bluegill",
    "bluegill",
    "bass",
    "bass",
    "bass",
    "bass",
    "lilyBass",
    "lilyBass",
    "lilyBass",
    "lilyBass",
    "lunker",
    "lunker",
    "lunker",
    "leviathan",
  ];
  return list.map((species, i) => {
    const c = SPECIES[species],
      h = HABITATS[c.habitat];
    const x = h.minX + 2 + random() * (h.maxX - h.minX - 4),
      z = h.minZ + 1 + random() * (h.maxZ - h.minZ - 2),
      quality = random();
    return {
      id: `fish-${i}`,
      species,
      tier: c.tier,
      x,
      z,
      homeX: x,
      homeZ: z,
      heading: random() * Math.PI * 2,
      speed: species === "leviathan" ? 0.8 : 1.3,
      targetBobberId: null,
      isChasing: false,
      behavior: "patrol",
      timer: 0,
      interest: 0,
      nibbles: 0,
      weight:
        Math.round((c.weight[0] + quality * (c.weight[1] - c.weight[0])) * 10) /
        10,
      points: Math.round(c.points[0] + quality * (c.points[1] - c.points[0])),
    };
  });
}
export function addCatch(a: AnglerEntity, fish: FishAIEntity) {
  const c = SPECIES[fish.species];
  const caught: FishCatchInfo = {
    name: c.name,
    species: fish.species,
    tier: fish.tier,
    points: fish.points,
    weight: fish.weight,
    sizeTier:
      fish.species === "leviathan"
        ? "MYTHIC"
        : fish.weight >= 9
          ? "TROPHY"
          : fish.weight >= 3
            ? "LARGE"
            : "SMALL",
    color: c.color,
  };
  a.lastCatch = caught;
  a.bestCatches = [...a.bestCatches, caught]
    .sort((x, y) => y.points - x.points || (y.weight ?? 0) - (x.weight ?? 0))
    .slice(0, 3);
  a.score = a.bestCatches.reduce((n, c) => n + c.points, 0);
}
function releaseFish(a: AnglerEntity, pool: FishAIEntity[], message: string) {
  const fish = pool.find((f) => f.id === a.targetFishId);
  if (fish) {
    fish.targetBobberId = null;
    fish.behavior = "flee";
    fish.timer = 3;
    fish.isChasing = false;
    fish.interest = 0;
  }
  a.targetFishId = null;
  a.state = "IDLE";
  a.message = message;
  a.messageTimer = 2.5;
  a.isSurging = false;
  a.surgeWarning = false;
  a.isThrashing = false;
  a.presentation = 0;
  a.pause = 0;
  a.slackTime = 0;
  a.castPower = 0;
}
export function botInput(
  a: AnglerEntity,
  pool: FishAIEntity[],
  dt: number,
): SensorInput {
  const input: SensorInput = { steer: 0, throttle: 0, drift: false };
  if (a.state === "IDLE") {
    a.botCastTimer -= dt;
    const fish =
      pool.find(
        (f) =>
          !f.targetBobberId && f.behavior === "patrol" && f.tier === "BASS",
      ) || pool.find((f) => !f.targetBobberId);
    if (fish) {
      input.aimSteer = clamp((fish.x - a.pierX) / 18, -1, 1);
      input.castPower = clamp((fish.z - 4) / 30, 0, 1);
      if (a.botCastTimer <= 0) {
        input.castTrigger = true;
        a.botCastTimer = 1.2;
      }
    }
  } else if (a.state === "WAITING") {
    if (a.pause < 1.05 && a.jigTimer <= 0 && a.clock - a.lastJig > 2.8)
      input.jigTrigger = true;
    if (a.pause >= 1.05 && a.presentation < 0.7) input.reelVelocity = 0.18;
  } else if (a.state === "BITE") {
    input.yankTrigger = a.biteTimer < 0.9;
  } else if (a.state === "REELING") {
    input.reelVelocity =
      !a.isSurging && !a.surgeWarning && a.tension < 0.78 ? 1 : 0;
    input.pullSteer = -(a.fishPullAngle ?? 0) / 45;
  }
  return input;
}
// Pure, fixed-step gameplay. Rendering and network clocks are owned by the scene.
export function stepFishing(
  anglers: Record<string, AnglerEntity>,
  pool: FishAIEntity[],
  inputs: Record<string, SensorInput>,
  dt: number,
  random: () => number = Math.random,
) {
  for (const a of Object.values(anglers)) {
    a.clock += dt;
    const i = a.isBot
      ? botInput(a, pool, dt)
      : inputs[a.id] || { steer: 0, throttle: 0, drift: false };
    let cast = !!i.castTrigger,
      yank = !!i.yankTrigger,
      jig = !!i.jigTrigger;
    let power = i.castPower ?? a.castPower,
      aim = i.aimSteer ?? 0;
    const action = i.fishingAction;
    if (action && action.id > a.lastAction) {
      a.lastAction = action.id;
      cast ||= action.action === "cast";
      yank ||= action.action === "yank";
      jig ||= action.action === "jig";
      if (action.action === "cast") {
        power = action.power ?? power;
        aim = action.aim ?? aim;
      }
    }
    i.castTrigger = false;
    i.yankTrigger = false;
    i.jigTrigger = false;
    i.fishingAction = undefined;
    const reel = clamp(i.reelVelocity ?? 0, 0, 1),
      rod = clamp(i.pullSteer ?? i.steer ?? 0, -1, 1);
    a.messageTimer = Math.max(0, a.messageTimer - dt);
    a.jigTimer = Math.max(0, a.jigTimer - dt);
    a.lureY =
      a.jigTimer > 0 ? Math.sin((1 - a.jigTimer / 0.8) * Math.PI) * 0.6 : 0;
    if (a.state === "IDLE") {
      a.castPower = clamp(power, 0, 1);
      a.aimAngle = clamp(aim, -1, 1) * 0.6;
      const landing = castLanding(a.pierX, a.pierZ, a.aimAngle, a.castPower);
      a.targetLandingX = landing.x;
      a.targetLandingZ = landing.z;
      if (cast) {
        a.state = "CASTING";
        a.castAnimProgress = 0;
        a.castFromX = a.pierX;
        a.castFromZ = a.pierZ;
        a.bobberX = a.pierX;
        a.bobberZ = a.pierZ;
        a.presentation = 0;
        a.pause = 0;
        a.jigAttempts = [];
        a.lastJig = -10;
        a.snapReason = undefined;
        a.missedBite = false;
        a.message = "CASTING…";
      }
    } else if (a.state === "CASTING") {
      a.castAnimProgress = Math.min(1, a.castAnimProgress + dt / 0.75);
      const t = a.castAnimProgress;
      a.bobberX = a.castFromX + (a.targetLandingX! - a.castFromX) * t;
      a.bobberZ = a.castFromZ + (a.targetLandingZ! - a.castFromZ) * t;
      a.lureY = Math.sin(t * Math.PI) * 5;
      if (t === 1) {
        a.state = "WAITING";
        a.message = "JIG, PAUSE, THEN GENTLY RETRIEVE";
      }
    } else if (a.state === "WAITING") {
      a.pause = reel < 0.05 && a.jigTimer <= 0 ? a.pause + dt : 0;
      if (jig) {
        a.jigAttempts = a.jigAttempts.filter((t) => a.clock - t < 1.2);
        a.jigAttempts.push(a.clock);
        if (a.jigAttempts.length > 2) {
          a.presentation = 0;
          a.message = "TOO MUCH SPLASH — FISH SPOOKED";
          a.messageTimer = 2;
          for (const f of pool)
            if (
              Math.hypot(f.x - a.bobberX, f.z - a.bobberZ) < 9 &&
              f.tier !== "MINNOW" &&
              f.behavior !== "hooked"
            ) {
              // Spooking another player's committed fish must release its owner too.
              const owner = f.targetBobberId
                ? anglers[f.targetBobberId]
                : undefined;
              if (owner?.targetFishId === f.id)
                releaseFish(owner, pool, "FISH SPOOKED — TRY A QUIETER SPOT");
              f.behavior = "flee";
              f.timer = 4;
              f.targetBobberId = null;
              f.interest = 0;
            }
          if (a.targetFishId)
            releaseFish(a, pool, "FISH SPOOKED — TRY A QUIETER SPOT");
        } else if (a.jigTimer === 0) {
          a.jigTimer = 0.8;
          a.lastJig = a.clock;
          a.pause = 0;
          a.presentation = Math.max(0.15, a.presentation);
        }
      }
      if (a.state !== "WAITING") continue;
      if (yank && a.targetFishId) {
        releaseFish(a, pool, "TOO EARLY — WAIT FOR THE PLUNGE");
        continue;
      }
      if (a.pause >= 1 && a.clock - a.lastJig < 4)
        a.presentation = Math.max(a.presentation, 0.55);
      if (reel > 0 && a.presentation >= 0.5 && a.clock - a.lastJig > 1.8)
        a.presentation = Math.min(1, a.presentation + dt * 1.8);
      a.presentation = Math.max(0, a.presentation - dt * 0.025);
      a.lureSpeed = reel * 4.5;
      if (!a.targetFishId) {
        const dx = a.pierX - a.bobberX,
          dz = a.pierZ - a.bobberZ,
          d = Math.hypot(dx, dz) || 1;
        a.bobberX += (dx / d) * a.lureSpeed * dt;
        a.bobberZ += (dz / d) * a.lureSpeed * dt;
      }
      if (a.bobberZ < 3)
        releaseFish(a, pool, "LURE RETRIEVED — CHOOSE YOUR NEXT SPOT");
      if (a.messageTimer === 0)
        a.message = a.targetFishId
          ? "NIBBLES… WAIT FOR THE PLUNGE"
          : a.presentation > 0.65
            ? "NICE PRESENTATION — WATCH THE BOBBER"
            : a.pause < 1 && a.clock - a.lastJig < 2
              ? "LET THE LURE SETTLE"
              : "JIG → PAUSE → GENTLE RETRIEVE";
    } else if (a.state === "BITE") {
      a.biteTimer -= dt;
      if (yank) {
        a.state = "REELING";
        a.tension = 0.35;
        a.reelProgress = 0;
        a.initialStrikeZ = a.bobberZ;
        a.castFromX = a.bobberX;
        a.surgeTimer = 2.8;
        a.slackTime = 0;
        a.isSurging = false;
        a.message = "HOLD REEL • COUNTER THE FISH";
        const f = pool.find((f) => f.id === a.targetFishId);
        if (f) f.behavior = "hooked";
      } else if (a.biteTimer <= 0) {
        releaseFish(a, pool, "MISSED BITE — WAIT FOR THE BIG PLUNGE");
        a.missedBite = true;
      }
    } else if (a.state === "REELING") {
      const f = pool.find((f) => f.id === a.targetFishId);
      if (!f) {
        releaseFish(a, pool, "FISH GOT AWAY");
        continue;
      }
      const c = SPECIES[f.species];
      a.surgeTimer -= dt;
      a.surgeWarning = !a.isSurging && a.surgeTimer <= 0.6;
      if (a.surgeTimer <= 0) {
        a.isSurging = !a.isSurging;
        a.surgeTimer = a.isSurging
          ? f.tier === "LUNKER"
            ? 1.5
            : 1.1
          : 2.8 + random() * 1.2;
        a.surgeWarning = false;
      }
      a.fishPullAngle = Math.sin(a.clock * 0.9 + f.homeX) * 35;
      const aligned = Math.abs(rod + a.fishPullAngle / 45) < 0.4;
      a.isThrashing = a.isSurging;
      if (a.isSurging) {
        a.tension += dt * (reel > 0.05 ? 0.52 + (aligned ? 0 : 0.16) : -0.24);
        a.reelProgress = Math.max(0, a.reelProgress - dt * 0.025);
        a.slackTime = 0;
      } else {
        a.tension += dt * (reel > 0.05 ? (aligned ? -0.035 : 0.09) : -0.12);
        if (reel > 0.05)
          a.reelProgress += (dt / c.fight) * reel * (aligned ? 1.25 : 0.8);
        a.slackTime =
          reel < 0.05 && Math.abs(rod) < 0.15 ? a.slackTime + dt : 0;
      }
      a.tension = clamp(a.tension, 0, 1);
      a.message = a.isSurging
        ? "POWER RUN — RELEASE REEL"
        : a.surgeWarning
          ? "SURGE INCOMING — GET READY"
          : aligned
            ? "GOOD COUNTER-PULL — REEL IN"
            : "PULL OPPOSITE THE FISH";
      if (a.tension >= 1) {
        releaseFish(a, pool, "LINE SNAPPED — RELEASE DURING SURGES");
        a.snapReason = "OVER_TENSION";
        continue;
      }
      if (a.slackTime > 2.6) {
        a.tension = 0;
        releaseFish(a, pool, "HOOK SLIPPED — KEEP CONTACT");
        a.snapReason = "SLACK";
        continue;
      }
      a.bobberZ =
        a.initialStrikeZ + (3 - a.initialStrikeZ) * Math.min(1, a.reelProgress);
      a.bobberX =
        a.castFromX +
        (a.pierX - a.castFromX) * a.reelProgress +
        Math.sin(a.clock * 3) * 0.25;
      a.isBreaching = a.isSurging;
      a.breachHeight = a.isSurging
        ? Math.sin((1 - a.surgeTimer / 1.5) * Math.PI) * 0.7
        : 0;
      a.thrashAngle = Math.sin(a.clock * 8) * 0.3;
      f.x = a.bobberX;
      f.z = a.bobberZ;
      if (a.reelProgress >= 1) {
        addCatch(a, f);
        a.state = "CAUGHT";
        a.message = "TROPHY LANDED — YOUR BEST THREE COUNT";
        a.caughtAnimationTimer = 2.2;
        f.targetBobberId = null;
        f.behavior = "flee";
        f.timer = 5;
        f.x = f.homeX;
        f.z = f.homeZ;
      }
    } else if (a.state === "CAUGHT") {
      a.caughtAnimationTimer -= dt;
      if (a.caughtAnimationTimer <= 0) {
        releaseFish(a, pool, "FIND YOUR NEXT TROPHY");
        a.botCastTimer = 1;
      }
    }
  }
  for (const f of pool) {
    const a = f.targetBobberId ? anglers[f.targetBobberId] : undefined;
    if (f.behavior === "hooked") {
      if (a?.state === "REELING") continue;
      f.behavior = "patrol";
      f.targetBobberId = null;
    }
    if (f.behavior === "flee") {
      f.timer -= dt;
      f.x += (f.homeX - f.x) * dt;
      f.z += (f.homeZ - f.z) * dt;
      if (f.timer <= 0) f.behavior = "patrol";
      continue;
    }
    if (f.behavior === "nibble") {
      if (!a || (a.state !== "WAITING" && a.state !== "BITE")) {
        f.behavior = "patrol";
        f.targetBobberId = null;
        continue;
      }
      if (a.state === "BITE") continue;
      f.timer -= dt;
      if (f.timer <= 0) {
        if (f.nibbles > 0) {
          a.nibbleSerial++;
          f.nibbles--;
          f.timer = 0.65 + random() * 0.4;
        } else {
          a.state = "BITE";
          a.biteTimer = 1.25;
          a.message = "BITE! YANK NOW!";
        }
      }
      continue;
    }
    let target = a;
    if (!target || target.state !== "WAITING" || target.targetFishId) {
      f.targetBobberId = null;
      target = Object.values(anglers)
        .filter(
          (a) =>
            a.state === "WAITING" &&
            !a.targetFishId &&
            a.presentation > 0.35 &&
            Math.hypot(a.bobberX - f.x, a.bobberZ - f.z) < 8,
        )
        .sort(
          (a, b) =>
            Math.hypot(a.bobberX - f.x, a.bobberZ - f.z) -
            Math.hypot(b.bobberX - f.x, b.bobberZ - f.z),
        )[0];
    }
    if (target) {
      f.targetBobberId = target.id;
      f.isChasing = true;
      f.behavior = "stalk";
      const dx = target.bobberX - f.x,
        dz = target.bobberZ - f.z,
        d = Math.hypot(dx, dz);
      f.heading = Math.atan2(dx, dz);
      const speed = 2.6;
      f.x += (dx / Math.max(d, 0.01)) * Math.min(d, speed * dt);
      f.z += (dz / Math.max(d, 0.01)) * Math.min(d, speed * dt);
      f.interest += target.presentation * dt;
      if (d < 0.65 && f.interest > (f.tier === "LUNKER" ? 2.2 : 1.2)) {
        target.targetFishId = f.id;
        target.targetFishTier = f.tier;
        f.behavior = "nibble";
        f.nibbles = 1 + Math.floor(random() * 3);
        f.timer = 0.3;
      }
    } else {
      f.isChasing = false;
      f.behavior = "patrol";
      f.interest = 0;
      f.timer += dt;
      f.x = f.homeX + Math.sin(f.timer * 0.45 + f.homeX) * 1.2;
      f.z = f.homeZ + Math.cos(f.timer * 0.35 + f.homeX) * 0.7;
      f.heading = Math.atan2(
        Math.cos(f.timer * 0.45 + f.homeX),
        -Math.sin(f.timer * 0.35 + f.homeX),
      );
    }
  }
}
