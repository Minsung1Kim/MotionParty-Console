import {completePhoneTutorial} from './phone-tutorial';
import { enterPlaza } from './enter-plaza';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const testUrl = process.env.TEST_URL || 'http://localhost:3001';
const dir='public/screenshots/multi-track';fs.mkdirSync(dir,{recursive:true});
const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));
async function run(){
 const browser=await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox','--disable-background-timer-throttling','--disable-renderer-backgrounding','--ignore-gpu-blocklist','--use-angle=metal'],defaultViewport:{width:1280,height:800}});
 const phoneBrowser=await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox','--disable-background-timer-throttling','--disable-renderer-backgrounding','--ignore-gpu-blocklist','--use-angle=metal']});
 const tv=await browser.newPage();const phone=await phoneBrowser.newPage();const errors:string[]=[];
 for(const page of [tv,phone])page.on('pageerror',e=>{errors.push(String(e));console.log('PAGE ERROR',String(e));});
 const click=async(page:typeof tv,text:string)=>{await page.evaluate(t=>{const b=Array.from(document.querySelectorAll('button')).find(b=>b.textContent?.trim()===t || b.textContent?.includes(t));if(!b)throw Error('Missing button '+t);b.click();},text);};
 try{
  await tv.goto(`${testUrl}/tv`,{waitUntil:'networkidle0',timeout:120000});
    await enterPlaza(tv);
  await tv.waitForFunction(()=>!!document.querySelector('span.tracking-widest')?.textContent?.match(/^[A-Z2-9]{4}$/),{timeout:30000});
  const code=await tv.$eval('span.tracking-widest',el=>el.textContent!.trim());console.log('ROOM',code);
  await phone.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
  await phone.goto(`${testUrl}/play?room=${code}`,{waitUntil:'networkidle0',timeout:120000});
  console.log('PHONE BUTTONS',await phone.$$eval('button',bs=>bs.map(b=>b.textContent)));
  const inputs=await phone.$$('input');console.log('INPUTS',await phone.$$eval('input',xs=>xs.map(x=>({placeholder:x.placeholder,value:x.value}))));
  if(inputs.length>1) await inputs[1].type('TEST');
  await click(phone,'PAIR CONTROLLER');await sleep(3000);
  console.log('JOINED',await phone.$$('canvas').then(x=>x.length));await click(tv,'DRIFT GP');await tv.waitForSelector('[data-testid="track-lobby"]',{timeout:30000});await sleep(5000);
  await tv.screenshot({path:`${dir}/coastal-lobby.png`});await phone.screenshot({path:`${dir}/phone-lobby.png`});
  for(const trackId of ['track-1','sunshine']){
   await completePhoneTutorial(phone);
   console.log('SELECT',trackId);await tv.bringToFront();await tv.$eval(`[data-track="${trackId}"]`,el=>(el as HTMLButtonElement).click());await sleep(1000);
   await phone.click('[data-testid="driver-ready"]');
   console.log('START',trackId);await tv.$eval('[data-testid="start-track"]',el=>(el as HTMLButtonElement).click());
   await tv.waitForFunction(()=>!document.querySelector('[data-testid="track-lobby"]'),{timeout:25000});await sleep(6000);
   if((await phone.$$('canvas')).length === 0)throw Error('Phone disconnected during scene loading');
   if((await phone.$$('canvas')).length === 0){console.log('REJOINING PHONE');await click(phone,'PAIR CONTROLLER');await phone.waitForSelector('canvas');await sleep(3000);}
   await tv.screenshot({path:`${dir}/${trackId}-tv.png`});await phone.screenshot({path:`${dir}/${trackId}-phone.png`});
   await phone.setViewport({width:320,height:568,isMobile:true,hasTouch:true});await sleep(500);await phone.screenshot({path:`${dir}/${trackId}-compact.png`});await phone.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
   console.log(trackId,'racing',await tv.evaluate(()=>Object.values((window as any).__KART_STATES__||{}).map((k:any)=>({id:k.id,x:k.x,z:k.z,lap:k.lap}))));
   // Capture available broadcast modes through the existing camera button.
   const buttons=await tv.$$eval('button',bs=>bs.map(b=>b.textContent));console.log('TV BUTTONS',buttons);
   // Reset director to smart, then capture split and stadium deterministically.
   for(let i=0;i<3;i++){const label=await tv.$$eval('button',bs=>bs.map(b=>b.textContent).find(t=>t?.includes('[C]')));if(label?.includes('DIRECT'))break;await tv.keyboard.press('c');await sleep(150);}
   await tv.keyboard.press('c');await sleep(800);await tv.screenshot({path:`${dir}/${trackId}-split.png`});
   await tv.keyboard.press('c');await sleep(800);await tv.screenshot({path:`${dir}/${trackId}-stadium.png`});
   console.log('FRAME TIMING',await tv.evaluate(()=>({delta:(window as any).__GAMESCENE_DELTA__,frames:(window as any).__GAMESCENE_FRAMES__})));
   // Let every CPU complete all three laps in the actual TV simulation.
   const telemetry = setInterval(async () => {
     try { console.log('LIVE PROGRESS', trackId, await tv.evaluate(()=>Object.values((window as any).__KART_STATES__).map((k:any)=>({id:k.id,lap:k.lap,cp:k.currentCheckpoint,finished:k.finished})))); } catch {}
   }, 15000);
   try { if (!process.env.TRACK_VISUAL_ONLY) await tv.waitForFunction(()=>Object.values((window as any).__KART_STATES__).filter((k:any)=>k.isBot).every((k:any)=>k.finished),{timeout:180000}); }
   finally {clearInterval(telemetry);}
   console.log(process.env.TRACK_VISUAL_ONLY ? 'VISUAL SMOKE ONLY' : 'ALL LIVE BOTS FINISHED',trackId);
   // Stage the remaining human finish to check results navigation.
   await tv.evaluate(()=>Object.values((window as any).__KART_STATES__).forEach((k:any,i)=>{k.finished=true;k.finishTime=45+i;k.lap=3;}));
   await tv.waitForFunction(()=>document.body.innerText.includes('CHANGE TRACK'),{timeout:15000});
   await tv.screenshot({path:`${dir}/${trackId}-podium.png`});
   console.log(trackId,'FINISHED');
   if(trackId==='track-1'){
     await click(tv,'REPLAY');await tv.waitForFunction(()=>!document.querySelector('[data-testid="track-lobby"]'),{timeout:25000});await sleep(5000);
     console.log('REPLAY GRID',await tv.evaluate(()=>Object.values((window as any).__KART_STATES__).map((k:any)=>({lap:k.lap,finished:k.finished}))));
     await tv.evaluate(()=>Object.values((window as any).__KART_STATES__).forEach((k:any,i)=>{k.finished=true;k.finishTime=45+i;}));
     await tv.waitForFunction(()=>document.body.innerText.includes('CHANGE TRACK'),{timeout:15000});
     await click(tv,'CHANGE TRACK');await tv.waitForSelector('[data-testid="track-lobby"]');
   } else {await click(tv,'PLAZA');await sleep(1000);await tv.screenshot({path:`${dir}/returned-plaza.png`});}
  }
  console.log('PAGE ERRORS',errors);if(errors.length)throw Error(errors.join('\n'));
 }finally{console.log('ERRORS',errors);await browser.close();await phoneBrowser.close();}
}
run().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1);});
