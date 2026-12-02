import {completePhoneTutorial} from './phone-tutorial';
import { enterPlaza } from './enter-plaza';
import puppeteer,{Page} from 'puppeteer-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const url=process.env.TEST_URL||'http://localhost:3001';
const dir='scratch/console-upgrade';fs.mkdirSync(dir,{recursive:true});
const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));
async function click(p:Page,text:string,scope=''){await p.evaluate(({text,scope})=>{const root=scope?document.querySelector(scope)!:document;const b=Array.from(root.querySelectorAll('button')).find(b=>b.textContent?.trim()===text) as HTMLButtonElement;if(!b)throw Error('Missing button '+text);b.click();},{text,scope});}
async function main(){
 const browser=await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox','--disable-background-timer-throttling','--disable-renderer-backgrounding','--ignore-gpu-blocklist','--use-angle=metal']});
 const contexts=await Promise.all([browser.createBrowserContext(),browser.createBrowserContext(),browser.createBrowserContext()]);
 const [tv,a,b]=await Promise.all(contexts.map(c=>c.newPage()));const errors:string[]=[];
 for(const page of [tv,a,b])page.on('pageerror',e=>{errors.push(String(e));console.log('PAGEERROR',String(e));});
 try{
 await b.evaluateOnNewDocument(()=>{
   for(const name of ['DeviceOrientationEvent','DeviceMotionEvent']){
     const Constructor=(window as any)[name];if(Constructor)Object.defineProperty(Constructor,'requestPermission',{value:new Function('return Promise.resolve("denied")'),configurable:true});
   }
 });
 await tv.setViewport({width:1440,height:900});await a.setViewport({width:390,height:844,isMobile:true,hasTouch:true});await b.setViewport({width:320,height:568,isMobile:true,hasTouch:true});
 await tv.goto(url+'/tv',{waitUntil:'networkidle0',timeout:120000});
    await enterPlaza(tv);
 await tv.waitForFunction(()=>!!document.querySelector('span.tracking-widest')?.textContent?.match(/^[A-Z2-9]{4}$/));
 const room=await tv.$eval('span.tracking-widest',e=>e.textContent!.trim());
 for(const [i,p] of [a,b].entries()){await p.goto(url+'/play?room='+room,{waitUntil:'networkidle0'});await(await p.$$('input'))[1].type(i?'GUEST':'HOST');await click(p,'PAIR CONTROLLER');await p.waitForSelector('.remote-shell');}
 await sleep(3500);
 for(const p of [a,b])assert(!(await p.evaluate(()=>document.body.innerText)).includes('BALL TARGETS'));
 await click(a,'MY AVATAR');await click(a,'SCOUT');await click(a,'HOP');await sleep(500);await a.screenshot({path:dir+'/profile.png'});await click(a,'BACK TO PLAZA');
 await tv.screenshot({path:dir+'/plaza-tv.png'});await b.screenshot({path:dir+'/plaza-compact.png'});
 const token=await a.evaluate(()=>localStorage.getItem('motionparty:session'));
 await a.reload({waitUntil:'networkidle0'});await a.waitForSelector('.remote-shell');assert.equal(await a.evaluate(()=>localStorage.getItem('motionparty:session')),token);
 await sleep(1500);await click(a,'MY AVATAR');assert.equal(await a.$eval('button[aria-pressed="true"]',e=>e.textContent),'SCOUT');await click(a,'BACK TO PLAZA');
 const duplicate=await contexts[1].newPage();await duplicate.goto(url+'/play?room='+room,{waitUntil:'networkidle0'});await duplicate.waitForFunction(()=>document.body.innerText.includes('another tab'));await duplicate.close();
 console.log('PASS profile, refresh identity, duplicate-tab notice');
 for(const [game,lobby,start] of [['DRIFT GP','track-lobby','START RACE'],['BASS DERBY','fishing','START DERBY'],['SUMO ISLAND','sumo-lobby','START ROUND']]){
   await tv.$eval('[aria-label="Launch '+game+'"]',e=>(e as HTMLButtonElement).click());
   await b.waitForSelector('[aria-label="Controller practice"]');
   await b.screenshot({path:dir+'/'+lobby+'-tutorial-compact.png'});
   await completePhoneTutorial(a);
   await a.waitForSelector('[aria-label="Player readiness"]');
   await completePhoneTutorial(b);
   if(game==='DRIFT GP'){
     await a.waitForSelector('[data-testid="track-lobby"]');
     assert.equal(await tv.$eval('[data-testid="start-track"]',e=>(e as HTMLButtonElement).disabled),true);
     await sleep(1800);
     const moving=await tv.evaluate(()=>Object.values((window as any).__KART_STATES__).some((k:any)=>!k.isBot&&Math.abs(k.speed)>1));
     assert(moving,'Warm-up must allow real driving');
     await tv.screenshot({path:dir+'/warmup-tv.png'});await b.screenshot({path:dir+'/warmup-compact.png'});
     await a.$eval('[data-testid="driver-ready"]',e=>(e as HTMLButtonElement).click());
     assert.equal(await tv.$eval('[data-testid="start-track"]',e=>(e as HTMLButtonElement).disabled),true);
     await b.$eval('[data-testid="driver-ready"]',e=>(e as HTMLButtonElement).click());
     await tv.waitForFunction(()=>!(document.querySelector('[data-testid="start-track"]') as HTMLButtonElement)?.disabled);
   }
   await click(a,'PRACTICE');await click(a,'SKIP');
   console.log('PASS tutorial '+game);
   await tv.screenshot({path:dir+'/'+lobby+'-lobby-tv.png'});
   if(game==='BASS DERBY'){await tv.evaluate(()=>{const b=Array.from(document.querySelectorAll('button')).find(b=>b.textContent?.includes('START'));if(!b)throw Error('Missing start');b.click();});}
   else await click(tv,start);
   await sleep(6500);
   if(game==='SUMO ISLAND'){
     const gas=await b.$('button[aria-label="GAS"]');const rect=await gas!.boundingBox();assert(rect);
     await b.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);await b.mouse.down();await sleep(650);
     const speed=await tv.evaluate(()=>Math.max(...Object.values((window as any).__SUMO_KARTS__).filter((k:any)=>!k.isBot).map((k:any)=>Math.abs(k.speed))));
     assert(speed>0,'Denied sensors must still allow touch acceleration');
     await b.mouse.up();
     assert.equal(await b.$$eval('.remote-abilities button',els=>els.length),1);
     assert(!(await b.evaluate(()=>document.body.innerText)).includes('DEFENSIVE PULSE'));
     console.log('PASS driving-only Sumo with denied sensors and no ability controls');
   }
   await a.screenshot({path:dir+'/'+lobby+'-phone.png'});await b.screenshot({path:dir+'/'+lobby+'-compact.png'});await tv.screenshot({path:dir+'/'+lobby+'-tv.png'});
   const bounds=await b.evaluate(()=>{const s=document.querySelector('.remote-screen')!.getBoundingClientRect(),d=document.querySelector('.remote-deck')!.getBoundingClientRect();return {screen:s.height,deck:d.height,bottom:d.bottom,height:innerHeight};});
   assert(Math.abs(bounds.screen/bounds.height-.45)<.015);assert(bounds.bottom<=bounds.height+1);
   await tv.evaluate(()=>{const button=Array.from(document.querySelectorAll('button')).find(b=>b.textContent?.trim()==='PLAZA'||b.textContent?.includes('EXIT TO PLAZA'));if(!button)throw Error('No Plaza return');button.click();});
   await tv.waitForSelector('[aria-label="Launch DRIFT GP"]');await sleep(500);
 }
 assert.equal(errors.length,0,errors.join('\n'));console.log('PASS TV plus two phones, all tutorials, compact layouts and game rendering screenshots');
 }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
