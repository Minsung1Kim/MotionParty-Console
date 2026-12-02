import assert from 'node:assert/strict';
import puppeteer, { type Page } from 'puppeteer-core';
import { io } from 'socket.io-client';

const origin=process.env.TEST_URL??'http://localhost:3000';
async function hasProp(page:Page,name:string,present:boolean) {
  await page.waitForFunction((key,expected)=>(window as any).roomScenes.some((scene:any)=>scene.getObjectByName(key))===expected,{},name,present);
}
async function verify(){
  const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--use-angle=metal','--disable-renderer-backgrounding','--disable-background-timer-throttling']});
  const host=io(origin,{transports:['websocket']});
  try{
    const tv=await browser.newPage(),phone=await (await browser.createBrowserContext()).newPage();
    const errors:string[]=[];
    for(const page of [tv,phone]){
      page.on('pageerror',e=>errors.push(String(e)));
      await page.evaluateOnNewDocument(`
        window.roomScenes=[];
        window.__THREE_DEVTOOLS__=new EventTarget();
        window.__THREE_DEVTOOLS__.addEventListener('observe',e=>{if(e.detail.isScene)window.roomScenes.push(e.detail);});
      `);
    }
    await phone.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
    await tv.goto(origin+'/tv');await tv.waitForSelector('[data-stage="boot"] button');
    await tv.click('[data-stage="boot"] button');await tv.waitForSelector('.safety-card button');await tv.click('.safety-card button');
    await tv.waitForFunction(()=>/^[A-Z2-9]{4}$/.test(document.querySelector('[data-room-code]')?.textContent??''));
    const room=await tv.$eval('[data-room-code]',el=>el.textContent);
    await new Promise<void>(resolve=>{host.once('player:joined',()=>resolve());host.emit('player:join',{roomCode:room,nickname:'HOST'});});
    await tv.select('[aria-label="Room content mode"]','mature');
    await phone.goto(origin+'/play?room='+room);await phone.waitForSelector('button[type="submit"]');await phone.tap('button[type="submit"]');
    await phone.waitForSelector('.remote-shell[data-content-mode="mature"]');
    await tv.keyboard.press('m');await tv.waitForSelector('[data-stage="channels"]');
    for(const title of ['BLOOD CIRCUIT','BLOODWATER DERBY','SLAUGHTER RING','LAST RITES TOUR','SKULL ALLEY','DEADEYE GROVE']){
      assert((await tv.$eval('.channel-grid',el=>el.textContent))?.includes(title));
    }
    await tv.keyboard.press('Escape');
    for(const [id,prop] of [['BASS_DERBY','after-hours-blood'],['SUMO_ISLAND','after-hours-ram'],['BOWLING_CLUB','after-hours-skull'],['ARCHERY_GROVE','after-hours-skull']]){
      host.emit('host:launch_game',{gameId:id});
      await Promise.all([hasProp(tv,prop,true),hasProp(phone,prop,true)]);
      host.emit('host:set_content_mode','clean');
      await Promise.all([hasProp(tv,prop,false),hasProp(phone,prop,false)]);
      host.emit('host:return_plaza');await tv.waitForSelector('.host-dock');
      host.emit('host:set_content_mode','mature');await tv.waitForSelector('[data-content-mode="mature"]');
      console.log('PASS both scenes toggle '+id);
    }
    assert.deepEqual(errors,[]);
  }finally{host.disconnect();await browser.close();}
}
verify().catch(error=>{console.error(error);process.exitCode=1;});
