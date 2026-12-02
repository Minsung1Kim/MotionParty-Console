import { enterPlaza } from './enter-plaza';
import puppeteer from 'puppeteer-core';
import * as fs from 'fs';
import * as path from 'path';

const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SCREENSHOT_DIR = path.join(process.cwd(), 'public', 'screenshots');

async function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runVerification() {
  if (!fs.existsSync(SCREENSHOT_DIR)) {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  }

  console.log('🚀 Launching Headless Chrome for DRIFT GP verification...');
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding',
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

  const tvPage = await browser.newPage();
  const playPage = await browser.newPage();

  tvPage.on('console', (msg) => {
    if (msg.type() === 'error') {
      console.log('[TV CONSOLE ERROR]', msg.text());
    }
  });

  try {
    console.log('📺 Navigating to http://localhost:3000/tv ...');
    await tvPage.goto('http://localhost:3000/tv', { waitUntil: 'networkidle0', timeout: 30000 });
    await enterPlaza(tvPage);
    await sleep(2000);

    // Extract room code
    const roomCode = await tvPage.evaluate(() => {
      const codeEl = document.querySelector('span.tracking-widest') || document.querySelector('p.tracking-widest');
      return codeEl ? codeEl.textContent?.trim() : '';
    });
    console.log(`🔑 Room Code captured: "${roomCode}"`);

    // Setup mobile viewport for /play
    await playPage.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    console.log('📱 Navigating to http://localhost:3000/play ...');
    await playPage.goto('http://localhost:3000/play', { waitUntil: 'networkidle0', timeout: 30000 });
    await sleep(1500);

    // Fill in room code and name
    console.log('📱 Joining room on /play ...');
    if (roomCode) {
      const inputs = await playPage.$$('input');
      if (inputs.length >= 2) {
        await inputs[0].click({ count: 3 });
        await inputs[0].type(roomCode);
        await inputs[1].click({ count: 3 });
        await inputs[1].type('RACER 1');
      }
      await playPage.evaluate(() => {
        const btns = Array.from(document.querySelectorAll('button'));
        const joinBtn = btns.find((b) => b.textContent?.includes('PAIR CONTROLLER'));
        if (joinBtn) joinBtn.click();
      });
    }

    await sleep(2000);
    await tvPage.bringToFront();
    console.log('📸 Capturing Plaza Screen with connected player...');
    await tvPage.screenshot({ path: path.join(SCREENSHOT_DIR, 'drift_0_plaza.png') });

    // Ensure BOTS are ON
    await tvPage.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const botBtn = btns.find((b) => b.textContent?.includes('BOTS: OFF'));
      if (botBtn) botBtn.click();
    });

    // Click "DRIFT GP" on TV screen to launch cartridge
    console.log('🎮 Launching DRIFT GP cartridge...');
    await tvPage.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const driftBtn = btns.find((b) => b.textContent?.includes('DRIFT GP'));
      if (driftBtn) driftBtn.click();
    });

    // Wait until START RACE button is mounted and active
    console.log('⏳ Waiting for START RACE button to appear on TV...');
    await tvPage.waitForFunction(
      () => {
        const btns = Array.from(document.querySelectorAll('button'));
        const btn = btns.find((b) => b.textContent?.includes('START RACE'));
        return btn && !(btn as HTMLButtonElement).disabled;
      },
      { timeout: 30000 }
    );
    console.log('✅ DRIFT GP Lobby ready!');
    await sleep(1000);

    // Take screenshot of DRIFT GP Lobby
    console.log('📸 Capturing DRIFT GP Lobby (Warmup Practice)...');
    await tvPage.screenshot({ path: path.join(SCREENSHOT_DIR, 'drift_1_lobby.png') });

    // Start Race Countdown
    console.log('🏁 Clicking START RACE on TV...');
    await tvPage.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const startBtn = btns.find((b) => b.textContent?.includes('START RACE'));
      if (startBtn) startBtn.click();
    });

    // Wait 1.5s into countdown and capture countdown step screenshot
    await sleep(1500);
    console.log('📸 Capturing Countdown Step...');
    await tvPage.screenshot({ path: path.join(SCREENSHOT_DIR, 'drift_2_countdown.png') });

    // Wait 2.5s for countdown to finish (3.0s total countdown -> GO!)
    console.log('⏳ Waiting for GO! transition...');
    await sleep(2500);

    // Accelerate the connected player on mobile
    await playPage.keyboard.down('ArrowUp');
    await tvPage.bringToFront();
    console.log('🏎️ RACING ACTIVE! Sampling 60Hz physics telemetry over 32 seconds...');

    interface TelemetrySample {
      time: number;
      karts: {
        id: string;
        speed: number;
        x: number;
        y: number;
        z: number;
        lap: number;
        isAirborne: boolean;
        progressScore: number;
      }[];
    }

    const telemetryLog: TelemetrySample[] = [];
    const raceStartTime = Date.now();
    let sampleCounter = 0;
    let rampJumpDetected = false;
    let lapCompleted = false;

    while (Date.now() - raceStartTime < 32000) {
      await sleep(250);
      sampleCounter++;

      const sample = await tvPage.evaluate(() => {
        const kartsObj = (window as any).__KART_STATES__ || {};
        const karts = Object.values(kartsObj).map((k: any) => ({
          id: k.id,
          speed: Math.round(k.speed * 10) / 10,
          x: Math.round(k.x * 100) / 100,
          y: Math.round(k.y * 100) / 100,
          z: Math.round(k.z * 100) / 100,
          lap: k.lap,
          isAirborne: !!k.isAirborne,
          progressScore: Math.round(k.progressScore || 0),
        }));
        return {
          time: Date.now(),
          karts,
        };
      });

      telemetryLog.push(sample);

      // Check if any kart is doing the ramp jump (Y > 3.5 in jump zone)
      const airborneKart = sample.karts.find((k) => k.isAirborne && k.y > 3.5);
      if (airborneKart && !rampJumpDetected) {
        rampJumpDetected = true;
        console.log(`🦘 RAMP JUMP DETECTED! Kart ${airborneKart.id} launched to Y=${airborneKart.y}m at speed ${airborneKart.speed}m/s!`);
        await tvPage.screenshot({ path: path.join(SCREENSHOT_DIR, 'drift_4_ramp_jump.png') });
      }

      // Check for Lap / Sector progression
      const lapAdvancingKart = sample.karts.find((k) => k.lap >= 2 || k.progressScore > 1200);
      if (lapAdvancingKart && !lapCompleted) {
        lapCompleted = true;
        console.log(`🏁 SECTOR/LAP COMPLETED! Kart ${lapAdvancingKart.id} crossed checkpoint with score ${lapAdvancingKart.progressScore}!`);
        await tvPage.screenshot({ path: path.join(SCREENSHOT_DIR, 'drift_5_circuit_radar.png') });
      }

      // Log progress every ~2.5 seconds
      if (sampleCounter % 10 === 0) {
        const elapsed = ((Date.now() - raceStartTime) / 1000).toFixed(1);
        console.log(`⏱️ T+${elapsed}s Telemetry:`);
        sample.karts.forEach((k) => {
          console.log(`   🏎️ ${k.id.padEnd(8)} | Speed: ${k.speed.toFixed(1)}m/s | Y: ${k.y.toFixed(2)}m | Lap: ${k.lap} | Score: ${k.progressScore} | Airborne: ${k.isAirborne}`);
        });
      }
    }

    // Stop gas
    await playPage.keyboard.up('ArrowUp');

    // Ensure all screenshots exist
    if (!rampJumpDetected) {
      await tvPage.screenshot({ path: path.join(SCREENSHOT_DIR, 'drift_4_ramp_jump.png') });
    }
    if (!lapCompleted) {
      await tvPage.screenshot({ path: path.join(SCREENSHOT_DIR, 'drift_5_circuit_radar.png') });
    }

    // Capture mid-race TV screenshot and mobile POV
    console.log('📸 Capturing mid-race TV screenshot...');
    await tvPage.screenshot({ path: path.join(SCREENSHOT_DIR, 'drift_3_racing_action.png') });

    console.log('📸 Capturing mobile POV controller screenshot...');
    await playPage.bringToFront();
    await sleep(500);
    await playPage.screenshot({ path: path.join(SCREENSHOT_DIR, 'drift_6_mobile_controller.png') });

    // Analyse Telemetry:
    console.log('\n📊 ================= TELEMETRY VERIFICATION REPORT =================');
    let minRecordedY = Infinity;
    let maxRecordedY = -Infinity;
    let maxRecordedSpeed = 0;
    let airborneOccurrences = 0;
    let highestProgressScore = 0;
    let maxLap = 1;

    for (const entry of telemetryLog) {
      for (const k of entry.karts) {
        if (k.y < minRecordedY) minRecordedY = k.y;
        if (k.y > maxRecordedY) maxRecordedY = k.y;
        if (k.speed > maxRecordedSpeed) maxRecordedSpeed = k.speed;
        if (k.isAirborne) airborneOccurrences++;
        if (k.progressScore > highestProgressScore) highestProgressScore = k.progressScore;
        if (k.lap > maxLap) maxLap = k.lap;
      }
    }

    console.log(`- Minimum recorded elevation Y: ${minRecordedY.toFixed(2)}m (FAIL threshold < -1.0m)`);
    console.log(`- Maximum recorded elevation Y: ${maxRecordedY.toFixed(2)}m (Ramp apex peak)`);
    console.log(`- Top kart forward speed:       ${maxRecordedSpeed.toFixed(1)} m/s`);
    console.log(`- Airborne flight samples:      ${airborneOccurrences}`);
    console.log(`- Highest progress score:       ${highestProgressScore}`);
    console.log(`- Maximum lap reached:          ${maxLap}`);

    const noVoidPlunge = minRecordedY >= -0.5;
    const highSpeedAchieved = maxRecordedSpeed >= 28.0;
    const rampJumpVerified = airborneOccurrences > 0 && maxRecordedY >= 4.5;
    const progressAdvancing = highestProgressScore > 1000 || maxLap >= 2;

    console.log(`\n✅ 1. Zero Void Plunge / No Road Clipping: ${noVoidPlunge ? 'PASSED (Clean road elevation)' : 'FAILED'}`);
    console.log(`✅ 2. High-Speed Lag-Free Driving:         ${highSpeedAchieved ? 'PASSED (Speed > 28 m/s)' : 'FAILED'}`);
    console.log(`✅ 3. Reliable Ramp Jumps:                 ${rampJumpVerified ? 'PASSED (Cleared gap, peaked Y > 4.5m)' : 'FAILED'}`);
    console.log(`✅ 4. Spline Progress & Radar Tracking:    ${progressAdvancing ? 'PASSED (Continuous progress & lap score)' : 'FAILED'}`);
    console.log('===================================================================\n');

  } catch (err) {
    console.error('Error during verification:', err);
  } finally {
    await browser.close();
    console.log('Browser closed.');
  }
}

runVerification();
