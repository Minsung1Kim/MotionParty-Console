import {completePhoneTutorial} from './phone-tutorial';
import { enterPlaza } from './enter-plaza';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const url=process.env.TEST_URL||'http://localhost:3001';
const dir='public/screenshots/party-polish';fs.mkdirSync(dir,{recursive:true});
const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));
async function main(){
 const opts={executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox','--disable-background-timer-throttling','--disable-renderer-backgrounding','--ignore-gpu-blocklist','--use-angle=metal']};
 const browser=await puppeteer.launch(opts), mobile=await puppeteer.launch(opts);
 const tv=await browser.newPage(),phone=await mobile.newPage();const errors:string[]=[];
 for(const p of [tv,phone])p.on('pageerror',e=>{errors.push(String(e));console.log('PAGEERROR',String(e));});
 const click=async(p:typeof tv,text:string)=>p.evaluate(t=>{const b=Array.from(document.querySelectorAll('button')).find(b=>b.textContent?.includes(t));if(!b)throw Error('Missing '+t);b.click();},text);
 try{
 await tv.setViewport({width:1280,height:800});await phone.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
 await tv.goto(`${url}/tv`,{waitUntil:'networkidle0',timeout:120000});
    await enterPlaza(tv);await tv.waitForFunction(()=>!!document.querySelector('span.tracking-widest')?.textContent?.match(/^[A-Z2-9]{4}$/));
 const room=await tv.$eval('span.tracking-widest',el=>el.textContent!.trim());console.log('ROOM',room);
 await phone.goto(`${url}/play?room=${room}`,{waitUntil:'networkidle0',timeout:120000});await (await phone.$$('input'))[1].type('PLAYTEST');await click(phone,'PAIR CONTROLLER');await sleep(3000);
 await click(tv,'SUMO');await tv.waitForSelector('[data-testid="sumo-lobby"]');await sleep(2000);
 await tv.screenshot({path:`${dir}/sumo-lobby-tv.png`});await phone.screenshot({path:`${dir}/sumo-lobby-phone.png`});
 for(const map of ['island-ring','rooftop-rumble','figure-eight']){
 await completePhoneTutorial(phone);
 if(map==='rooftop-rumble'){
 await phone.$eval(`[data-map="${map}"]`,el=>el.scrollIntoView({block:'center'}));await (await phone.$(`[data-map="${map}"]`))!.tap();await sleep(300);
 await phone.$eval('[data-testid="start-sumo"]',el=>el.scrollIntoView({block:'center'}));await (await phone.$('[data-testid="start-sumo"]'))!.tap();
 }else{
 await tv.$eval(`[data-map="${map}"]`,el=>(el as HTMLButtonElement).click());await sleep(300);
 await tv.$eval('[data-testid="start-sumo"]',el=>(el as HTMLButtonElement).click());
 }
 await tv.waitForFunction(()=>!document.querySelector('[data-testid="sumo-lobby"]'),{timeout:25000});await sleep(5000);
 if(map==='island-ring'){
 const gas=await phone.$('.remote-pedals button:last-child');const box=await gas!.boundingBox();assert(box);
 await phone.mouse.move(box.x+box.width/2,box.y+box.height/2);await phone.mouse.down();await sleep(350);
 const speed=await tv.evaluate(()=>Math.abs((Object.values((window as any).__SUMO_KARTS__).find((k:any)=>!k.isBot) as any).speed));
 await gas!.evaluate(el=>el.dispatchEvent(new PointerEvent('pointercancel',{bubbles:true,pointerId:1})));await phone.mouse.up();await sleep(800);
 const stopped=await tv.evaluate(()=>Math.abs((Object.values((window as any).__SUMO_KARTS__).find((k:any)=>!k.isBot) as any).speed));assert(speed>0&&stopped<.5,'Pointer cancellation releases gas');console.log('PASS cancelled pointer releases gas');
 }
 await tv.evaluate(()=>Object.values((window as any).__SUMO_KARTS__).forEach((k:any)=>k.isBot=true));
 await tv.screenshot({path:`${dir}/${map}-tv.png`});await phone.screenshot({path:`${dir}/${map}-phone.png`});
 await phone.setViewport({width:320,height:568,isMobile:true,hasTouch:true});await sleep(500);await phone.screenshot({path:`${dir}/${map}-compact.png`});await phone.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
 console.log('RUNNING',map);
 const interval=setInterval(async()=>{try{console.log(map,await tv.evaluate(()=>Object.values((window as any).__SUMO_KARTS__).map((k:any)=>({id:k.id,alive:k.isAlive,x:Math.round(k.x),z:Math.round(k.z),speed:Math.round(k.speed)}))));}catch{}},20000);
 try{if(process.env.PARTY_VISUAL_ONLY)await tv.evaluate(()=>Object.values((window as any).__SUMO_KARTS__).forEach((k:any,i)=>{if(i){k.x=1000;k.z=1000;}}));await tv.waitForFunction(()=>document.body.innerText.includes('CHANGE MAP'),{timeout:240000});}finally{clearInterval(interval);}
 console.log('ROUND FINISHED',map);await tv.screenshot({path:`${dir}/${map}-results.png`});
 if(map==='island-ring'){
 await click(tv,'REPLAY');await completePhoneTutorial(phone);await tv.click('[data-testid="start-sumo"]');await tv.waitForFunction(()=>!document.querySelector('[data-testid="sumo-lobby"]'),{timeout:25000});
 const reset=await tv.evaluate(()=>Object.values((window as any).__SUMO_KARTS__).every((k:any)=>k.isAlive&&k.fallTimer===0&&k.ramCooldown===0));assert(reset,'Replay must reset karts');
 await sleep(3500);await tv.evaluate(()=>Object.values((window as any).__SUMO_KARTS__).forEach((k:any,i)=>{if(i){k.x=1000;k.z=1000;}}));await tv.waitForFunction(()=>document.body.innerText.includes('CHANGE MAP'),{timeout:10000});
 }
 if(map==='figure-eight'){await click(tv,'PLAZA');await sleep(1000);}else{await click(tv,'CHANGE MAP');await tv.waitForSelector('[data-testid="sumo-lobby"]');}
 }
 assert.equal(errors.length,0,errors.join('\n'));
 }finally{await browser.close();await mobile.close();}
}
main().then(()=>{console.log('PASS browser checks; no page errors');process.exit(0);}).catch(e=>{console.error(e);process.exit(1);});
