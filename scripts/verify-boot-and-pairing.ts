import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import puppeteer, { type Page } from 'puppeteer-core';
import { io } from 'socket.io-client';
import type { PlayerWorldSnapshot, WorldStatePacket } from '../src/lib/types';

const base = process.env.TEST_URL ?? 'http://localhost:3000';
const dir = 'scratch/boot-pairing-overhaul';
const pause = (ms:number) => new Promise(resolve=>setTimeout(resolve,ms));
async function until(check:()=>boolean, message:string, timeout=20000) {
  const deadline=Date.now()+timeout;
  while (!check()) {
    assert(Date.now()<deadline,message);
    await pause(25);
  }
}
async function verify() {
  await mkdir(dir,{recursive:true});
  const browser=await puppeteer.launch({
    executablePath:process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless:true,args:['--use-angle=metal','--ignore-gpu-blocklist','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows'],
  });
  const errors:string[]=[];
  const guest=io(base,{autoConnect:false,transports:['websocket']});
  const shot=(page:Page,name:string)=>page.screenshot({path:`${dir}/${name}.png`});
  try {
    const tv=await browser.newPage();
    const phone=await (await browser.createBrowserContext()).newPage();
    for (const page of [tv,phone]) page.on('pageerror',error=>{console.error(error);errors.push(String(error));});
    await tv.setViewport({width:1440,height:900});
    await phone.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
    const audioLevels:number[]=[];
    await tv.exposeFunction('reportAudioPeak',(peak:number)=>audioLevels.push(peak));
    await tv.evaluateOnNewDocument(()=>{
      const makeCompressor=AudioContext.prototype.createDynamicsCompressor;
      AudioContext.prototype.createDynamicsCompressor=function(){
        const compressor=makeCompressor.call(this);
        const meter=this.createAnalyser();
        compressor.connect(meter);
        const data=new Float32Array(meter.fftSize);
        const interval=setInterval(()=>{
          if(this.state==='closed'){clearInterval(interval);return;}
          meter.getFloatTimeDomainData(data);
          void (window as unknown as {reportAudioPeak:(value:number)=>void}).reportAudioPeak(Math.max(...data.map(Math.abs)));
        },25);
        return compressor;
      };
    });
    await tv.goto(base+'/tv',{waitUntil:'networkidle2'});
    await tv.waitForSelector('[data-stage="boot"]');
    await shot(tv,'1_tv_boot_splash');
    await tv.keyboard.press('Space');
    await tv.waitForSelector('[data-stage="safety"]');
    await shot(tv,'2_tv_safety_splash');
    await tv.click('.safety-card button');
    await tv.waitForFunction(()=>/^[A-Z2-9]{4}$/.test(document.querySelector('[data-room-code]')?.textContent ?? ''));
    const room=await tv.$eval('[data-room-code]',el=>el.textContent);
    // Sample only the rendered world, with an empty plaza and no moving players.
    await tv.waitForSelector('canvas');
    const crop={x:560,y:310,width:310,height:270};
    const frame=await tv.screenshot({clip:crop});
    await pause(480);
    assert.notDeepEqual(Buffer.from(await tv.screenshot({clip:crop})),Buffer.from(frame),'flyover must move');
    await shot(tv,'3_tv_title_flyover');
    await tv.mouse.move(0,0);
    await tv.keyboard.press('m');
    await tv.waitForSelector('[data-stage="channels"]');
    assert.deepEqual(await tv.$$eval('[data-cartridge]',els=>els.map(el=>el.getAttribute('data-cartridge'))),
      ['DRIFT_GP','BASS_DERBY','SUMO_ISLAND','PARTY_TOURNEY','BOWLING_CLUB','ARCHERY_GROVE','TILT_GAUNTLET','SMASH_COURT']);
    await tv.keyboard.press('ArrowRight');
    assert.equal(await tv.evaluate(()=>document.activeElement?.getAttribute('data-cartridge')),'BASS_DERBY');
    await shot(tv,'4_tv_channel_grid');
    await tv.keyboard.press('Escape');
    await phone.evaluateOnNewDocument(`
      for (const api of [DeviceMotionEvent,DeviceOrientationEvent]) {
        Object.defineProperty(api,'requestPermission',{configurable:true,value:()=>{
          sessionStorage.setItem('requested:'+api.name,'yes');
          return Promise.resolve('denied');
        }});
      }
    `);
    await phone.goto(base+'/play?room='+room,{waitUntil:'networkidle2'});
    assert.equal(await phone.$eval('#join-room',el=>(el as HTMLInputElement).value),room);
    await phone.type('#join-name','turbo');
    await phone.click('[aria-label="Sky Cyan"]');
    await phone.click('.pair-styles button:last-child');
    await shot(phone,'5_play_pairing_card');
    const packets:PlayerWorldSnapshot[]=[];
    const cdp=await phone.createCDPSession();
    await cdp.send('Network.enable');
    cdp.on('Network.webSocketFrameReceived',({response})=>{
      if(!response.payloadData.startsWith('42["world:state",'))return;
      const [,world]=JSON.parse(response.payloadData.slice(2)) as [string,WorldStatePacket];
      const player=world.players.find(p=>p.nickname==='TURBO');
      if(player)packets.push(player);
    });
    const start=Date.now();
    await phone.tap('button[type="submit"]');
    await tv.waitForSelector('.console-snap');
    const elapsed=Date.now()-start;
    assert.match(await tv.$eval('.console-snap',el=>el.textContent ?? ''),/SNAP!.*P1 TURBO/);
    await shot(tv,'6_tv_snap_join_banner');
    await phone.waitForSelector('.remote-shell');
    await shot(phone,'7_play_controller_active');
    assert(elapsed<1000,`Pair to SNAP took ${elapsed}ms`);
    await until(()=>packets.some(p=>p.isParachuting===true),'missing deployed canopy');
    await until(()=>packets.some(p=>p.isParachuting===false),'missing touchdown');
    const first=packets.find(p=>p.isParachuting)!;
    const landed=packets.find(p=>p.isParachuting===false)!;
    assert(first.y>18 && landed.y<first.y-10);
    assert.equal(landed.color,'#00C2FF');assert(landed.isHost);
    assert.equal(landed.profile?.avatar,3);
    assert.deepEqual(await phone.evaluate(()=>[
      sessionStorage.getItem('requested:DeviceMotionEvent'),sessionStorage.getItem('requested:DeviceOrientationEvent'),
      localStorage.getItem('motionparty:nickname'),localStorage.getItem('motionparty:color'),
    ]),['yes','yes','TURBO','#00C2FF']);
    console.log(`Pair to SNAP ${elapsed}ms. Observed descent ${first.y} → ${landed.y}m.`);
    let guestState:PlayerWorldSnapshot|undefined;
    let launched='';
    guest.on('world:state',(packet:WorldStatePacket)=>{guestState=packet.players.find(p=>p.nickname==='GUEST');});
    guest.on('game:launched',event=>{launched=event.gameId;});
    guest.connect();
    const joined=new Promise<{player:{color:string}}>(resolve=>guest.once('player:joined',resolve));
    guest.emit('player:join',{roomCode:room,nickname:'GUEST',preferredColor:'#00C2FF'});
    assert.notEqual((await joined).player.color,'#00C2FF');
    guest.emit('launcher:input','open');
    await pause(180);
    assert.equal(await tv.$('[data-stage="channels"]'),null);
    await phone.click('[aria-label="Open host controls"]');
    await phone.click('.launcher-remote button');
    await tv.waitForSelector('[data-stage="channels"]');
    await phone.click('.launcher-remote button:nth-child(4)');
    await tv.waitForFunction(()=>document.activeElement?.getAttribute('data-cartridge')==='BASS_DERBY');
    await phone.click('.launcher-remote button:nth-child(5)');
    await tv.waitForSelector('[data-stage="title"]');
    await tv.waitForSelector('.console-snap',{hidden:true});
    const identity=await phone.evaluate(()=>localStorage.getItem('motionparty:session'));
    await phone.reload({waitUntil:'networkidle2'});
    await phone.waitForSelector('.remote-shell');
    assert.equal(await phone.evaluate(()=>localStorage.getItem('motionparty:session')),identity);
    assert.equal(await tv.$('.console-snap'),null);
    // Hand off the crown using the same leave action available to a real controller.
    await phone.evaluate(()=>Array.from(document.querySelectorAll('button')).find(b=>b.textContent?.includes('MY AVATAR'))!.click());
    await phone.evaluate(()=>Array.from(document.querySelectorAll('button')).find(b=>b.textContent?.includes('LEAVE ROOM'))!.click());
    await until(()=>guestState?.isHost===true,'crown did not transfer');
    guest.emit('launcher:input','open');
    await tv.waitForSelector('[data-stage="channels"]');
    guest.emit('launcher:input','close');
    await tv.waitForSelector('[data-stage="title"]');
    await until(()=>guestState?.isParachuting===false,'guest landing');
    const drive=setInterval(()=>guest.emit('sensor:update',{moveX:0,moveZ:.45,steer:0,throttle:0,drift:false}),30);
    try {await until(()=>(guestState?.z ?? 0)>10.65,'walking across the south plaza');}
    finally {clearInterval(drive);guest.emit('sensor:update',{moveX:0,moveZ:0,steer:0,throttle:0,drift:false});}
    await pause(3300);
    assert.equal(launched,'','Walking through the plaza must never launch a game');
    await tv.keyboard.press('m');
    await tv.waitForSelector('[data-stage="channels"]');
    guest.emit('launcher:input','right');
    await tv.waitForFunction(()=>document.activeElement?.getAttribute('data-cartridge')==='BASS_DERBY');
    guest.emit('launcher:input','select');
    await until(()=>launched==='BASS_DERBY','guest could not launch the selected cartridge');
    const peak=Math.max(...audioLevels);
    assert(peak>.005 && peak<1,`Expected audible output with headroom, peak ${peak}`);
    console.log('PASS crown transfer, free plaza movement and Game Library launch, measured audio peak',peak.toFixed(3));
    await tv.reload({waitUntil:'networkidle2'});
    await tv.click('[data-stage="boot"] button');
    await tv.waitForSelector('[data-stage="safety"]');
    const safetyStart=Date.now();
    await tv.waitForSelector('[data-stage="title"]');
    assert(Date.now()-safetyStart>=3200,'safety timer ended early');
    assert.deepEqual(errors,[]);
    console.log('PASS boot, safety skip, flyover, eight channels, pairing, landing, color collision, crowned-host navigation and recovery.');
  } finally { guest.disconnect();await browser.close(); }
}
verify().catch(error=>{console.error(error);process.exitCode=1;});
