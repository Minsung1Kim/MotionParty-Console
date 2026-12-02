import assert from 'node:assert/strict';
import puppeteer, {type Page} from 'puppeteer-core';
import type {Bone,Scene} from 'three';

const origin=process.env.TEST_URL??'http://localhost:3000';

async function sampleLeg(page:Page){
  return page.evaluate(async()=>{
    const scenes=(window as unknown as {motionScenes:Scene[]}).motionScenes;
    const leg=scenes.flatMap(scene=>scene.getObjectByName('leg-left')??[])[0] as Bone;
    const initial=leg.quaternion.clone();
    const started=performance.now();
    let travel=0;
    do {
      await new Promise(requestAnimationFrame);
      travel=Math.max(travel,initial.angleTo(leg.quaternion));
    }while(performance.now()-started<900);
    return travel;
  });
}

async function main(){
  const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--use-angle=metal','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
  try{
    const tv=await browser.newPage(),phone=await (await browser.createBrowserContext()).newPage();
    for(const page of [tv,phone])await page.evaluateOnNewDocument(`
      window.motionScenes=[];
      window.__THREE_DEVTOOLS__=new EventTarget();
      window.__THREE_DEVTOOLS__.addEventListener('observe',e=>{if(e.detail.isScene)window.motionScenes.push(e.detail);});
    `);
    await phone.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
    await tv.goto(origin+'/tv');
    await tv.click('[data-stage="boot"] button');
    await tv.waitForSelector('.safety-card button');await tv.click('.safety-card button');
    await tv.waitForFunction(()=>/^[A-Z2-9]{4}$/.test(document.querySelector('[data-room-code]')?.textContent??''));
    const code=await tv.$eval('[data-room-code]',el=>el.textContent);
    await phone.goto(origin+'/play?room='+code);
    await phone.tap('button[type="submit"]');
    await phone.waitForSelector('.remote-shell');
    for(const page of [tv,phone])await page.waitForFunction("window.motionScenes.some(s=>s.getObjectByName('leg-left'))");
    await new Promise(resolve=>setTimeout(resolve,4500));
    await phone.keyboard.down('ArrowRight');
    const moving=await Promise.all([sampleLeg(tv),sampleLeg(phone)]);
    await phone.keyboard.up('ArrowRight');
    await new Promise(resolve=>setTimeout(resolve,1300));
    const resting=await Promise.all([sampleLeg(tv),sampleLeg(phone)]);
    for(let i=0;i<2;i++){
      assert(moving[i]>.12,'expected leg swing on screen '+i+' saw '+moving[i]);
      assert(resting[i]<.05,'expected leg to settle on screen '+i+' saw '+resting[i]);
    }
    console.log('PASS plaza leg swing and return to idle in radians',{moving,resting});
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
