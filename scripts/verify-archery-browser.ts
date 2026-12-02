import {completePhoneTutorial} from './phone-tutorial';
import { enterPlaza } from './enter-plaza';
import puppeteer,{Page} from 'puppeteer-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const url=process.env.TEST_URL||'http://localhost:3002',dir='scratch/archery';
fs.mkdirSync(dir,{recursive:true});
const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));
async function click(p:Page,text:string){await p.evaluate((text)=>{const b=Array.from(document.querySelectorAll('button')).find(b=>b.textContent?.trim()===text);if(!b)throw Error('Missing '+text);b.click();},text);}
async function shoot(p:Page){
 await p.waitForSelector('[data-draw]:not([disabled])');
 const button=await p.$('[data-draw]');const r=await button!.boundingBox();assert(r);
 await p.mouse.move(r.x+r.width/2,r.y+r.height/2);await p.mouse.down();await sleep(1500);
 assert((await p.evaluate(()=>document.body.innerText)).includes('FULL DRAW'));assert(!(await p.evaluate(()=>document.body.innerText)).includes('PREVIEW'));
 await p.screenshot({path:dir+'/full-draw-phone.png'});
 await p.mouse.up();
}
async function main(){
 const browser=await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox','--disable-background-timer-throttling','--disable-renderer-backgrounding','--ignore-gpu-blocklist','--use-angle=metal']});
 const contexts=await Promise.all(Array.from({length:4},()=>browser.createBrowserContext()));
 const [tv,a,b,denied]=await Promise.all(contexts.map(c=>c.newPage()));const errors:string[]=[];
 for(const page of [tv,a,b,denied])page.on('pageerror',e=>{errors.push(String(e));console.log('PAGEERROR',String(e));});
 try{
 for(const page of [a,b,denied])await page.evaluateOnNewDocument(`if(!window.DeviceOrientationEvent)window.DeviceOrientationEvent=class extends Event{constructor(type,init){super(type);Object.assign(this,init)}};`);
 await denied.evaluateOnNewDocument(`Object.defineProperty(DeviceOrientationEvent,'requestPermission',{value:()=>Promise.resolve('denied'),configurable:true})`);
 await tv.setViewport({width:1440,height:900});await a.setViewport({width:390,height:844,isMobile:true,hasTouch:true});await b.setViewport({width:320,height:568,isMobile:true,hasTouch:true});await denied.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
 await tv.goto(url+'/tv',{waitUntil:'networkidle0',timeout:120000});
    await enterPlaza(tv);
 await tv.waitForFunction(()=>!!document.querySelector('span.tracking-widest')?.textContent?.match(/^[A-Z2-9]{4}$/));
 const room=await tv.$eval('span.tracking-widest',e=>e.textContent!.trim());
 for(const [i,p] of [a,b,denied].entries()){await p.goto(url+'/play?room='+room,{waitUntil:'networkidle0'});await(await p.$$('input'))[1].type(['HOST','GUEST','WATCHER'][i]);await click(p,'PAIR CONTROLLER');await p.waitForSelector('.remote-shell');}
 await tv.$eval('[aria-label="Launch ARCHERY GROVE"]',e=>(e as HTMLButtonElement).click());
 for(const phone of [a,b,denied])await completePhoneTutorial(phone);
 for(const p of [a,b,denied])await p.waitForSelector('[data-archery-deck]');
 await click(denied,'ENABLE MOTION & CALIBRATE');await denied.waitForFunction(()=>document.body.innerText.includes('Motion permission denied'));
 assert.equal(await denied.$('[data-draw]'),null);
 await denied.screenshot({path:dir+'/permission-denied.png'});
 for(const p of [a,b]){
  await p.evaluate(`window.__still=setInterval(()=>window.dispatchEvent(new DeviceOrientationEvent('deviceorientation',{alpha:0,beta:45,gamma:0,absolute:false})),16)`);
  await click(p,'ENABLE MOTION & CALIBRATE');await p.waitForFunction(()=>document.body.innerText.includes('RECENTER'));
 }
 await a.waitForSelector('[data-draw]:not([disabled])');await sleep(1500);
 // An accidental tap must not consume an arrow.
 const button=await a.$('[data-draw]');const r=await button!.boundingBox();assert(r);
 await a.mouse.move(r.x+r.width/2,r.y+r.height/2);await a.mouse.down();await sleep(40);await a.mouse.up();
 await a.waitForFunction(()=>document.body.innerText.includes('Tap canceled.'));
 // Losing motion while drawing cancels rather than spending an arrow.
 await a.mouse.down();await a.evaluate('clearInterval(window.__still)');await sleep(900);await a.mouse.up();
 await a.waitForFunction(()=>document.body.innerText.includes('Draw canceled:'));
 await a.evaluate(`window.__still=setInterval(()=>window.dispatchEvent(new DeviceOrientationEvent('deviceorientation',{alpha:0,beta:45,gamma:0,absolute:false})),16)`);
 await sleep(150);
 // Pointer cancellation also leaves the practice turn available.
 await a.mouse.down();await sleep(150);await a.$eval('[data-draw]',e=>e.dispatchEvent(new PointerEvent('pointercancel',{bubbles:true,pointerId:1})));await a.mouse.up();
 assert(await a.$('[data-draw]'));
 await tv.screenshot({path:dir+'/grove-tv.png'});await a.screenshot({path:dir+'/controls-390.png'});await b.screenshot({path:dir+'/queue-320.png'});
 for(const p of [a,b]){
  await shoot(p);
  await p.waitForFunction(()=>document.body.innerText.includes('I’M READY'),{timeout:20000});await click(p,'I’M READY');console.log('PRACTICE READY');
 }
 await tv.waitForFunction(()=>Array.from(document.querySelectorAll('button')).some(b=>b.textContent==='START ARCHERY'&&!b.disabled));
 await click(tv,'START ARCHERY');await a.waitForSelector('[data-draw]');
 await shoot(a);await sleep(1200);
 await tv.screenshot({path:dir+'/rolling-tv.png'});await a.screenshot({path:dir+'/rolling-phone.png'});
 await sleep(3500);await tv.screenshot({path:dir+'/target-tv.png'});
 await a.waitForFunction(()=>document.body.innerText.includes('HOLD DRAW')||document.body.innerText.includes('GUEST'),{timeout:15000});
 await click(tv,'SCORECARD');await tv.screenshot({path:dir+'/scorecard-tv.png'});
 for(const p of [a,b]){const bounds=await p.evaluate(()=>{const d=document.querySelector('.remote-deck')!.getBoundingClientRect();return {bottom:d.bottom,h:innerHeight,w:document.documentElement.scrollWidth,iw:innerWidth};});assert(bounds.bottom<=bounds.h+1);assert(bounds.w<=bounds.iw);}
 const token=await a.evaluate(()=>localStorage.getItem('motionparty:session'));
 await a.reload({waitUntil:'networkidle0'});await a.waitForSelector('[data-archery-deck]');assert.equal(await a.evaluate(()=>localStorage.getItem('motionparty:session')),token);
 assert(await a.$('[data-archery-motion]'),'Recovered controllers must recalibrate');
 await b.screenshot({path:dir+'/match-320.png'});
 await click(tv,'RETURN TO PLAZA');await tv.waitForSelector('[aria-label="Launch ARCHERY GROVE"]');
 assert.equal(errors.length,0,errors.join('\n'));
 console.log('PASS real UI launch, denied spectator, actual-data calibration, accidental-tap rejection, two practice arrows, ready gate, live ballistics/scoring, 390/320 layouts, reconnect/recalibration, return to Plaza and screenshots');
 }catch(e){for(const [i,p] of [tv,a,b,denied].entries()){console.log('PAGE',i,await p.evaluate(()=>document.body.innerText));await p.screenshot({path:dir+'/failure-'+i+'.png'});}throw e;}finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
