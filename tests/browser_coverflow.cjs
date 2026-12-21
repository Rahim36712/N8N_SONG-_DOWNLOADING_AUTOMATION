/* Regression: CSS canvas size must not grow with the high-DPI drawing buffer.
   Run against tests/preview_server.py --clean --artwork, never a real library. */
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.AURADISC_PREVIEW_URL || 'http://127.0.0.1:5057';

async function dimensions(page, frameId) {
  await page.waitForSelector(`#${frameId}.aura-cf-ready > canvas`);
  return page.locator(`#${frameId}`).evaluate(frame => {
    const canvas=frame.querySelector('canvas');
    const f=frame.getBoundingClientRect(),c=canvas.getBoundingClientRect();
    return {frame:{x:f.x,y:f.y,width:f.width,height:f.height},
      canvas:{x:c.x,y:c.y,width:c.width,height:c.height},buffer:canvas.width,
      dpr:devicePixelRatio};
  });
}
function aligned(value) {
  for(const key of ['x','y','width','height']) {
    assert.ok(Math.abs(value.frame[key]-value.canvas[key])<1,
      `DPR ${value.dpr}: canvas ${key} ${value.canvas[key]} differs from frame ${value.frame[key]}`);
  }
  assert.ok(Math.abs(value.buffer-value.frame.width*Math.min(value.dpr,1.5))<2);
}

(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined});
  try {
    for(const profile of [
      {width:1920,height:1080,deviceScaleFactor:1},
      {width:1536,height:864,deviceScaleFactor:1.25},
      {width:1280,height:800,deviceScaleFactor:1.5},
      {width:1440,height:900,deviceScaleFactor:2},
      {width:390,height:844,deviceScaleFactor:3}
    ]) {
      const page=await browser.newPage({viewport:{width:profile.width,height:profile.height},deviceScaleFactor:profile.deviceScaleFactor});
      const errors=[];page.on('pageerror',error=>errors.push(error.message));
      await page.route('**/api/library',route=>route.fulfill({json:{status:'success',library:Array.from({length:54},(_,i)=>({
        filename:`Record ${i+1}.wav`,title:`Evening sessions ${i+1}`,artist:'The Olive Quartet',format:'WAV',duration_sec:12,duration_fmt:'00:12',size_mb:.18
      }))}}));
      await page.route('**/api/stream/**',route=>route.continue({url:base+'/api/stream/Plain%20Text.wav'}));
      await page.goto(base);
      await page.waitForFunction(()=>App.library.length===54);
      await page.waitForSelector('.experience-pick');
      assert.equal(await page.locator('.experience-pick').count(),4,'quick picks stay bounded for a large library');
      await page.locator('[data-listening-view="receiver"]').click();
      aligned(await dimensions(page,'cf-frame'));
      if (profile.deviceScaleFactor === 1) {
        const card = page.locator('#cf-cards-container [data-idx="1"]');
        await card.click();
        await page.waitForFunction(()=>App.currentIndex===1);
        const frame = page.locator('#cf-frame');
        await frame.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
        const box = await frame.boundingBox();
        const x = box.x + box.width * .59;
        const y = box.y + box.height * .36;
        await page.mouse.move(x,y);
        await page.mouse.down();
        await page.mouse.move(x-270,y,{steps:12});
        await page.mouse.up();
        await page.waitForFunction(()=>App.currentIndex>1 && App.currentIndex<=4);
        await page.evaluate(()=>playTrack(0));
        await page.waitForFunction(()=>App.currentIndex===0);
      }
      // Confirm this check catches the original bug rather than merely counting elements.
      if(profile.deviceScaleFactor===2) {
        const oldSizing=await page.addStyleTag({content:'.aura-cf-webgl{width:auto!important;height:auto!important}'});
        const broken=await dimensions(page,'cf-frame');
        assert.ok(broken.canvas.width>broken.frame.width*1.4,'old sizing must reproduce the enlargement');
        await oldSizing.evaluate(node=>node.remove());
        aligned(await dimensions(page,'cf-frame'));
      }
      await page.locator('#cf-btn-next').click();
      await page.waitForFunction(()=>App.currentIndex===1);
      aligned(await dimensions(page,'cf-frame'));
      await page.locator('#cf-btn-prev').click();
      await page.waitForFunction(()=>App.currentIndex===0);
      // Receiver must still recover after another scene releases its GPU context.
      await page.locator('[data-listening-view="vinyl"]').click();
      await page.locator('[data-listening-view="receiver"]').click();
      aligned(await dimensions(page,'cf-frame'));
      if(profile.deviceScaleFactor===1.25) {
        await page.locator('#stage-engine').screenshot({path:path.resolve(__dirname,'../assets/coverflow-54tracks-hidpi.png')});
      }
      await page.locator('#fullscreen-np-btn').click();
      aligned(await dimensions(page,'fs-cf-frame'));
      await page.locator('#fs-cf-btn-next').click();
      await page.waitForFunction(()=>App.currentIndex===1);
      aligned(await dimensions(page,'fs-cf-frame'));
      await page.keyboard.press('Escape');
      await page.locator('[data-listening-view="receiver"]').scrollIntoViewIfNeeded();
      aligned(await dimensions(page,'cf-frame'));
      await page.setViewportSize({width:profile.width>600?1100:430,height:profile.height});
      await page.waitForFunction(()=>{
        const frame=document.getElementById('cf-frame');
        return Math.abs(frame.clientWidth-frame.querySelector('canvas').getBoundingClientRect().width)<1;
      });
      aligned(await dimensions(page,'cf-frame'));
      assert.deepEqual(errors,[]);
      await page.close();
      console.log(`PASS 54 tracks at DPR ${profile.deviceScaleFactor}: receiver/fullscreen bounds, navigation, view switch, resize`);
    }
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
