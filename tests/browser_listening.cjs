/* Run against tests/preview_server.py --signal --artwork. Never use real music.
   Set PLAYWRIGHT_MODULE / CHROME_PATH when not installed in the usual locations. */
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.AURADISC_PREVIEW_URL || 'http://127.0.0.1:5057';
const shots = path.resolve(__dirname, '../assets');

(async () => {
  const browser = await chromium.launch({headless:true, executablePath:process.env.CHROME_PATH || undefined});
  const errors = [];
  const page = await browser.newPage({viewport:{width:1440,height:1050}});
  page.on('pageerror', error => errors.push(error.message));
  const external = [];
  page.on('request', request => {if(!request.url().startsWith(base) && /^https?:/.test(request.url()))external.push(request.url());});
  const canvas = '#listening-stage-host > canvas';
  const view = name => page.locator(`[data-listening-view="${name}"]`).click();
  const state = () => page.evaluate(() => ({playing:!audio.paused,filename:App.currentTrack?.filename,time:audio.currentTime,volume:audio.volume}));
  try {
    await page.goto(base);
    await page.waitForFunction(() => App.library.length===3);
    assert.equal(await page.locator('[data-listening-view]').count(),4);
    assert.equal(await page.locator('[data-listening-view="vinyl"]').getAttribute('aria-pressed'),'true','studio is the first impression');
    await view('receiver');
    await page.waitForSelector('#cf-frame.aura-cf-ready');
    await page.locator('#play-btn').click();
    await page.waitForFunction(() => !audio.paused && audio.currentTime>.1);
    await view('vinyl');
    await page.waitForSelector(canvas);
    await page.waitForFunction(() => AuraListening.getFrame().bass>0);
    assert.ok(await page.evaluate(() => Math.max(...AuraListening.getFrame().bins)>30),'FFT must contain real signal');
    assert.equal(await page.locator('.listening-track-title [data-audit]').count(),0,'metadata is plain text');
    for(const angle of ['detail','top','overview']) {
      await page.locator(`[data-listening-angle="${angle}"]`).first().click();
      assert.equal(await page.locator(`[data-listening-angle="${angle}"]`).first().getAttribute('aria-pressed'),'true');
    }
    const captured=page.waitForEvent('download');
    await page.locator('.listening-capture').first().click();
    const download=await captured;
    const stream=await download.createReadStream(),chunks=[];
    for await(const chunk of stream)chunks.push(chunk);
    const png=Buffer.concat(chunks);
    assert.equal(png.subarray(1,4).toString(),'PNG');
    assert.ok(png.length>5000 && png.readUInt32BE(16)>200 && png.readUInt32BE(20)>200,'save a rendered PNG');
    await page.screenshot({path:path.join(shots,'listening-vinyl.png')});
    await view('room');
    await page.waitForSelector(canvas);
    await page.screenshot({path:path.join(shots,'listening-room.png')});
    await view('visualizer');
    for(const style of ['bars','ribbon','orbit','terrain','rings']) {
      await page.locator('#listening-style-stage').selectOption(style);
      await page.waitForSelector(canvas);
      assert.equal(await page.locator('#listening-style-full').inputValue(),style);
    }
    await page.screenshot({path:path.join(shots,'listening-visualizer.png')});
    await page.locator('.listening-lite').first().click();
    assert.equal(await page.locator('.listening-lite').first().getAttribute('aria-pressed'),'true');
    const before = await state();
    await page.locator('#listening-expand').click();
    await page.waitForSelector('#listening-fullscreen:not([hidden])');
    assert.equal(await page.locator('#fs-nowplaying').isVisible(),false);
    assert.equal(await page.locator('#fs-lyrics-stream').isVisible(),false);
    for(const mode of ['room','vinyl','visualizer']) {
      await page.locator('#listening-fs-mode').selectOption(mode);
      await page.waitForSelector('#listening-fullscreen-host > canvas');
    }
    await page.locator('#fs-btn-play').click();
    assert.equal((await state()).playing,false);
    await page.locator('#listening-fs-mode').selectOption('vinyl');
    await page.locator('#listening-fs-mode').selectOption('visualizer');
    assert.equal(await page.locator('#listening-style-full').isVisible(),true,'paused scene switch reveals style controls');
    await page.locator('#fs-btn-play').click();
    await page.waitForFunction(() => !audio.paused);
    await page.locator('#fs-tab-lyrics').click();
    assert.equal(await page.locator('#listening-fullscreen').isVisible(),false);
    await page.locator('#karaoke-atmosphere-toggle').click();
    await page.waitForSelector('#karaoke-atmosphere:not([hidden])');
    assert.equal(await page.locator('#fs-lyrics-stream').isVisible(),true);
    assert.equal(await page.locator('#fs-lyrics-stream [data-audit]').count(),0);
    await page.screenshot({path:path.join(shots,'listening-karaoke.png')});
    await page.locator('#fs-tab-nowplaying').click();
    assert.equal(await page.locator('#karaoke-atmosphere').isVisible(),false);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.getElementById('fullscreen-lyrics-modal').classList.contains('hidden'));
    assert.equal((await state()).filename,before.filename);
    await page.locator('#listening-expand').click();
    await page.waitForFunction(() => !!document.fullscreenElement);
    await page.evaluate(() => document.exitFullscreen());
    await page.waitForFunction(() => document.getElementById('fullscreen-lyrics-modal').classList.contains('hidden'));
    await page.waitForSelector(canvas);
    assert.equal(await page.locator('#listening-fullscreen-host > canvas').count(),0,'native fullscreen exit disposes hidden scene');
    await view('receiver');
    await page.waitForSelector('#cf-frame.aura-cf-ready');
    await page.locator('#cf-btn-next').click();
    await page.waitForFunction(file => App.currentTrack.filename!==file,before.filename);
    const selected = await state();
    await page.locator('#vol-track').focus();
    await page.keyboard.press('ArrowLeft');
    assert.ok((await state()).volume<selected.volume);
    await view('vinyl');
    await page.reload();
    await page.waitForSelector(canvas);
    assert.equal(await page.locator('[data-listening-view="vinyl"]').getAttribute('aria-pressed'),'true');
    assert.equal(await page.locator('.listening-lite').first().getAttribute('aria-pressed'),'true');
    // Host/browser resizing must not change track identity or overflow the viewport.
    await page.setViewportSize({width:390,height:844});
    for(const mode of ['receiver','vinyl','room','visualizer']) {
      await view(mode);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth<=innerWidth+1),'mobile overflow in '+mode);
    }
    await view('room');
    await page.screenshot({path:path.join(shots,'listening-mobile.png'),fullPage:true});
    await page.locator('#listening-expand').click();
    await page.waitForSelector('#listening-fullscreen-host > canvas');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth<=innerWidth+1),'mobile fullscreen overflow');
    await page.screenshot({path:path.join(shots,'listening-mobile-fullscreen.png')});
    await page.keyboard.press('Escape');
    await page.emulateMedia({reducedMotion:'reduce'});
    await view('vinyl');
    await page.waitForSelector(canvas);
    assert.equal(await page.evaluate(() => AuraListening.getFrame().reducedMotion),true);
    // Frequent mode switches must preserve the single audio element/source.
    await page.emulateMedia({reducedMotion:'no-preference'});
    for(let n=0;n<4;n++){await view('room');await view('vinyl');await view('receiver');}
    assert.equal(await page.locator('audio').count(),1);
    assert.deepEqual(external,[],'all runtime resources remain local');
    assert.deepEqual(errors,[],'no browser exceptions');
    console.log('PASS desktop/mobile views, camera angles, PNG export, five visualizers, real FFT, playback, artwork, fullscreen transitions, karaoke, carousel, volume, persistence, reduced motion, mode lifecycle and local assets');

    // A failed WebGL capability must leave audio and CSS album browsing usable.
    const fallback = await browser.newPage();
    const fallbackErrors=[];
    fallback.on('pageerror',error=>fallbackErrors.push(error.message));
    await fallback.addInitScript(() => {window.AudioContext=undefined;window.webkitAudioContext=undefined;const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(kind,...args){return /webgl/i.test(kind)?null:original.call(this,kind,...args);};});
    await fallback.route('**/api/artwork/**',route=>route.fulfill({status:404,body:''}));
    await fallback.goto(base);
    await fallback.waitForFunction(() => App.library.length===3);
    await fallback.locator('[data-listening-view="vinyl"]').click();
    await fallback.waitForSelector('.listening-fallback');
    await fallback.locator('#play-btn').click();
    await fallback.waitForFunction(() => !audio.paused && audio.currentTime>.1);
    await fallback.locator('[data-listening-view="receiver"]').click();
    assert.equal(await fallback.locator('#cf-frame.aura-cf-ready').count(),0);
    assert.deepEqual(fallbackErrors,[]);
    await fallback.close();
    console.log('PASS WebGL, artwork and Web Audio unavailable: fallback, playback and CSS carousel');
    const retry = await browser.newPage();
    await retry.addInitScript(() => {
      const Actual=window.AudioContext;
      window.AudioContext=class {
        constructor() {
          const actual=new Actual();let rejected=false;
          return new Proxy(actual,{get(target,key) {
            if(key==='state'&&!rejected)return 'suspended';
            if(key==='resume')return ()=>{if(!rejected){rejected=true;return Promise.reject(new Error('Fixture interruption'));}return target.resume();};
            const value=Reflect.get(target,key,target);return typeof value==='function'?value.bind(target):value;
          }});
        }
      };
    });
    await retry.goto(base);
    await retry.waitForFunction(() => App.library.length===3);
    await retry.locator('[data-listening-view="vinyl"]').click();
    await retry.locator('#play-btn').click();
    await retry.waitForFunction(() => AuraListening.getFrame().bass>0 && !audio.paused);
    await retry.close();
    console.log('PASS audio context resumes after an initial rejected attempt');
  } finally {await browser.close();}
})().catch(error => {console.error(error);process.exitCode=1;});
