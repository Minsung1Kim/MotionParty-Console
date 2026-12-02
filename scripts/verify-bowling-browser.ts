import {completePhoneTutorial} from './phone-tutorial';
import { enterPlaza } from './enter-plaza';
import puppeteer,{Page} from 'puppeteer-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const url=process.env.TEST_URL||'http://localhost:3002',dir='scratch/bowling';
fs.mkdirSync(dir,{recursive:true});
const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));
async function click(p:Page,text:string){await p.evaluate((text)=>{const b=Array.from(document.querySelectorAll('button')).find(b=>b.textContent?.trim()===text);if(!b)throw Error('Missing '+text);b.click();},text);}
async function swing(p:Page){
 await p.waitForSelector('[data-bowl]:not([disabled])');
 await p.evaluate('clearInterval(window.__still)');
 // Synthetic hardware samples exercise the shipping gesture path; no test throw API.
 await p.evaluate(`window.__swingStart=0;window.__motion=setInterval(()=>{let t=window.__swingStart?(performance.now()-window.__swingStart):0;window.dispatchEvent(new DeviceMotionEvent('devicemotion',{acceleration:{x:t>0&&t<600?4:t>=1400&&t<2300?6:0,y:0,z:0},accelerationIncludingGravity:{x:0,y:9.81,z:0},rotationRate:{alpha:0,beta:0,gamma:t>0&&t<600?70:t>=1400&&t<2300?-100:0},interval:16}));},16)`);
 const b=await p.$('[data-bowl]');const r=await b!.boundingBox();assert(r);await p.mouse.move(r.x+r.width/2,r.y+r.height/2);
 await sleep(100);await p.mouse.down();await p.evaluate('window.__swingStart=performance.now()');await sleep(1200);assert(!(await p.evaluate(()=>document.body.innerText)).includes('BALL ON THE LANE'),'Backswing and pause must not launch');await sleep(1100);assert((await p.evaluate(()=>document.body.innerText)).includes('BALL ON THE LANE'),'Forward swing must auto-release before lifting thumb');await p.mouse.up();
 await p.evaluate('clearInterval(window.__motion)');
 // Keep actual-data freshness alive while watching the result.
 await p.evaluate(`window.__still=setInterval(()=>window.dispatchEvent(new DeviceMotionEvent('devicemotion',{acceleration:{x:0,y:0,z:0},rotationRate:{alpha:0,beta:0,gamma:0},interval:16})),16)`);
}
async function main(){
 const browser=await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox','--disable-background-timer-throttling','--disable-renderer-backgrounding','--ignore-gpu-blocklist','--use-angle=metal']});
 const contexts=await Promise.all(Array.from({length:4},()=>browser.createBrowserContext()));
 const [tv,a,b,denied]=await Promise.all(contexts.map(c=>c.newPage()));const errors:string[]=[];
 for(const page of [tv,a,b,denied])page.on('pageerror',e=>{errors.push(String(e));console.log('PAGEERROR',String(e));});
 try{
 for(const page of [a,b,denied])await page.evaluateOnNewDocument(`if(!window.DeviceOrientationEvent)window.DeviceOrientationEvent=class extends Event{constructor(type,init){super(type);Object.assign(this,init)}};`);
 for(const page of [a,b,denied])await page.evaluateOnNewDocument(`if(!window.DeviceMotionEvent)window.DeviceMotionEvent=class extends Event{constructor(type,init){super(type);Object.assign(this,init)}};`);
 await denied.evaluateOnNewDocument(`Object.defineProperty(DeviceMotionEvent,'requestPermission',{value:()=>Promise.resolve('denied'),configurable:true})`);
 await tv.setViewport({width:1440,height:900});await a.setViewport({width:390,height:844,isMobile:true,hasTouch:true});await b.setViewport({width:320,height:568,isMobile:true,hasTouch:true});await denied.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
 await tv.goto(url+'/tv',{waitUntil:'networkidle0',timeout:120000});
    await enterPlaza(tv);
 await tv.waitForFunction(()=>!!document.querySelector('span.tracking-widest')?.textContent?.match(/^[A-Z2-9]{4}$/));
 const room=await tv.$eval('span.tracking-widest',e=>e.textContent!.trim());
 for(const [i,p] of [a,b,denied].entries()){await p.goto(url+'/play?room='+room,{waitUntil:'networkidle0'});await(await p.$$('input'))[1].type(['HOST','GUEST','WATCHER'][i]);await click(p,'PAIR CONTROLLER');await p.waitForSelector('.remote-shell');}
 await tv.$eval('[aria-label="Launch BOWLING CLUB"]',e=>(e as HTMLButtonElement).click());
 for(const phone of [a,b,denied])await completePhoneTutorial(phone);
 for(const p of [a,b,denied])await p.waitForSelector('[data-bowling-deck]');
 await click(denied,'ENABLE MOTION & CALIBRATE');await denied.waitForFunction(()=>document.body.innerText.includes('Motion permission denied'));
 assert.equal(await denied.$('[data-bowl]'),null);
 await denied.screenshot({path:dir+'/permission-denied.png'});
 for(const p of [a,b]){
  await p.evaluate(`window.__tilt=setInterval(()=>window.dispatchEvent(new DeviceOrientationEvent('deviceorientation',{alpha:0,beta:45,gamma:window.__tiltGamma||0})),16)`);
  await p.evaluate(`window.__still=setInterval(()=>window.dispatchEvent(new DeviceMotionEvent('devicemotion',{acceleration:{x:0,y:0,z:0},rotationRate:{alpha:0,beta:0,gamma:0},interval:16})),16)`);
  await click(p,'ENABLE MOTION & CALIBRATE');await p.waitForFunction(()=>document.body.innerText.includes('RECALIBRATE'));
 }
 await a.waitForSelector('[data-bowl]:not([disabled])');await sleep(1500);
 // Phone tilt changes aim without a touch slider; reset before the delivery.
 await a.evaluate('window.__tiltGamma=6');await sleep(450);
 const gyro=await a.evaluate(()=>document.body.innerText.match(/GYRO AIM\s+(-?\d+)/)?.[1]);
 assert(Number(gyro)>15,'Phone tilt must steer bowling aim');
 await a.evaluate('window.__tiltGamma=0');await sleep(450);
 // A stationary held button cannot throw.
 const button=await a.$('[data-bowl]');const r=await button!.boundingBox();assert(r);
 await a.mouse.move(r.x+r.width/2,r.y+r.height/2);await a.mouse.down();await sleep(700);await a.mouse.up();
 await a.waitForFunction(()=>document.body.innerText.includes('Canceled.'));
 await click(a,'CURVE LEFT');await sleep(350);await a.screenshot({path:dir+'/curve-left-phone.png'});await tv.screenshot({path:dir+'/curve-left-tv.png'});
 await click(a,'CURVE RIGHT');await sleep(350);await a.screenshot({path:dir+'/curve-right-phone.png'});await tv.screenshot({path:dir+'/curve-right-tv.png'});
 await click(a,'STRAIGHT');await sleep(250);
 await tv.screenshot({path:dir+'/lane-tv.png'});await a.screenshot({path:dir+'/controls-390.png'});await b.screenshot({path:dir+'/queue-320.png'});
 for(const p of [a,b]){
  await swing(p);
  await p.waitForFunction(()=>document.body.innerText.includes('I’M READY'),{timeout:20000});await click(p,'I’M READY');console.log('PRACTICE READY');
 }
 await tv.waitForFunction(()=>Array.from(document.querySelectorAll('button')).some(b=>b.textContent==='START BOWLING'&&!b.disabled));
 await click(tv,'START BOWLING');await a.waitForSelector('[data-bowl]');
 await swing(a);await sleep(1200);
 await tv.screenshot({path:dir+'/rolling-tv.png'});await a.screenshot({path:dir+'/rolling-phone.png'});
 await sleep(3500);await tv.screenshot({path:dir+'/pin-deck-tv.png'});
 await a.waitForFunction(()=>document.body.innerText.includes('HOLD TO BOWL')||document.body.innerText.includes('GUEST'),{timeout:15000});
 await click(tv,'SCORES');await tv.screenshot({path:dir+'/scorecard-tv.png'});
 for(const p of [a,b]){const bounds=await p.evaluate(()=>{const d=document.querySelector('.remote-deck')!.getBoundingClientRect();return {bottom:d.bottom,h:innerHeight,w:document.documentElement.scrollWidth,iw:innerWidth};});assert(bounds.bottom<=bounds.h+1);assert(bounds.w<=bounds.iw);}
 const token=await a.evaluate(()=>localStorage.getItem('motionparty:session'));
 await a.reload({waitUntil:'networkidle0'});await a.waitForSelector('[data-bowling-deck]');assert.equal(await a.evaluate(()=>localStorage.getItem('motionparty:session')),token);
 assert(await a.$('[data-motion-enable]'),'Recovered controllers must recalibrate');
 await b.screenshot({path:dir+'/match-320.png'});
 await click(tv,'RETURN TO PLAZA');await tv.waitForSelector('[aria-label="Launch BOWLING CLUB"]');
 assert.equal(errors.length,0,errors.join('\n'));
 console.log('PASS real UI launch, denied spectator, actual-data calibration, stationary rejection, two motion practice throws, ready gate, live physics/scoring, 390/320 layouts, reconnect/recalibration, return to Plaza and screenshots');
 }catch(e){for(const [i,p] of [tv,a,b,denied].entries()){console.log('PAGE',i,await p.evaluate(()=>document.body.innerText));await p.screenshot({path:dir+'/failure-'+i+'.png'});}throw e;}finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
