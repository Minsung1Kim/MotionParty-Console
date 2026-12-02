import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';

const origin=process.env.TEST_URL??'http://localhost:3000';
const output='scratch/blood-circuit';
async function main(){
  const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless:true,args:['--use-angle=metal','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
  try{
    await mkdir(output,{recursive:true});
    const tv=await browser.newPage(),phone=await (await browser.createBrowserContext()).newPage();
    const errors:string[]=[];
    for(const p of [tv,phone])p.on('pageerror',error=>errors.push(String(error)));
    await tv.setViewport({width:1440,height:900});
    await phone.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
    await tv.goto(origin+'/tv',{waitUntil:'networkidle2'});
    await tv.click('[data-stage="boot"] button');
    await tv.waitForSelector('.safety-card button');await tv.click('.safety-card button');
    await tv.waitForFunction(()=>/^[A-Z2-9]{4}$/.test(document.querySelector('[data-room-code]')?.textContent??''));
    const room=await tv.$eval('[data-room-code]',node=>node.textContent);
    await phone.goto(origin+'/play?room='+room,{waitUntil:'networkidle2'});
    await phone.type('#join-name','RALLY');
    await phone.tap('button[type="submit"]');await phone.waitForSelector('.remote-shell');
    assert.equal(await tv.$eval('.host-shell',el=>el.getAttribute('data-content-mode')),'clean');
    await tv.select('[aria-label="Room content mode"]','mature');
    await phone.waitForSelector('.remote-shell[data-content-mode="mature"]');
    await tv.keyboard.press('m');
    await tv.waitForSelector('[data-cartridge="DRIFT_GP"]');await tv.click('[data-cartridge="DRIFT_GP"]');
    await phone.waitForSelector('[data-testid="driver-ready"]');await phone.click('[data-testid="driver-ready"]');
    await tv.waitForFunction(()=>document.querySelector<HTMLButtonElement>('[data-testid="start-track"]')?.disabled===false);
    await tv.click('[data-testid="start-track"]');
    await tv.waitForFunction(()=>Object.values((window as any).__KART_STATES__??{}).some((k:any)=>!k.locked) && !document.querySelector('[data-testid="track-lobby"]'));
    const fire=await phone.waitForSelector('[aria-label="FIRE"]');
    const bounds=await fire!.boundingBox();assert(bounds);
    await phone.mouse.move(bounds.x+bounds.width/2,bounds.y+bounds.height/2);
    await phone.mouse.down();
    await tv.waitForFunction(()=>Object.values((window as any).__KART_STATES__??{}).some((k:any)=>!k.isBot && k.combat.shots>=3));
    await new Promise(resolve=>setTimeout(resolve,1900));
    await phone.screenshot({path:output+'/controller.png'});
    await phone.mouse.up();
    await tv.screenshot({path:output+'/race.png'});
    const shots=()=>tv.evaluate(()=>Object.values((window as any).__KART_STATES__).filter((k:any)=>!k.isBot).map((k:any)=>k.combat.shots)[0]);
    await new Promise(resolve=>setTimeout(resolve,300));const after=await shots();
    await new Promise(resolve=>setTimeout(resolve,500));assert.equal(await shots(),after);
    await tv.select('[aria-label="Room content mode"]','clean');
    await phone.waitForSelector('.remote-shell[data-content-mode="clean"]');
    await phone.waitForSelector('[aria-label="FIRE"]',{hidden:true});
    await tv.waitForFunction(()=>Object.values((window as any).__KART_STATES__).every((k:any)=>k.combat.shots===0 && k.combat.wreckTime===0));
    await phone.keyboard.down('f');await new Promise(resolve=>setTimeout(resolve,700));await phone.keyboard.up('f');
    assert.equal(await shots(),0);
    await tv.select('[aria-label="Room content mode"]','mature');
    await phone.waitForSelector('[aria-label="FIRE"]');
    // A live race with CPU opponents must still reach the finish under combat rules.
    await tv.waitForFunction(()=>document.body.innerText.includes('CHANGE TRACK'),{timeout:210000});
    await tv.screenshot({path:output+'/podium.png'});
    assert.deepEqual(errors,[]);
    console.log('PASS TV and phone race, touch FIRE streams shots and release stops fire, both views rendered.');
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
