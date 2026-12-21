import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
export async function run(win,liveTest){
  const run=js=>win.webContents.executeJavaScript(js);
  assert.equal(win.isAlwaysOnTop(),true);
  if(process.platform==='win32') assert.equal(win.isContentProtected(),true);
  const waitFor=async expr=>{
    for(let i=0;i<(liveTest?550:65);i++){
      if(await run(expr))return;
      await delay(100);
    }
    throw Error('UI condition failed: '+expr);
  };
  await waitFor("document.querySelectorAll('#sample svg text').length===3");
  assert.equal(win.webContents.isCurrentlyAudible(),false);
  const capture=async name=>{
    await delay(950);
    if(process.env.CK_QA_DIR){
      const png=(await win.webContents.capturePage()).toPNG();
      fs.writeFileSync(path.join(process.env.CK_QA_DIR,name+'.png'),png);
    }
  };
  await capture('practice');
  if(process.env.CK_SYNTHETIC_SPEECH){
    const wav=fs.readFileSync(process.env.CK_SYNTHETIC_SPEECH);
    const offset=wav.indexOf('data')+8;
    const audio=new Int16Array(wav.buffer,wav.byteOffset+offset,wav.readUInt32LE(offset-4)/2);
    const samples=Float32Array.from(audio,n=>n/32768);
    const result=await run('window.companion.transcribe(new Float32Array('+JSON.stringify([...samples])+'))');
    assert.ok(/database index/i.test(result.text),result.error||'Could not recognize the synthetic phrase');
    console.log('PASS: local speech worker recognized database index.');
  }
  if(liveTest){
    const start=Date.now();
    await run("document.getElementById('try').click()");
    await waitFor("document.getElementById('answer').innerText.length>0");
    const first=Date.now()-start;
    await waitFor("!document.getElementById('actions').hidden");
    const nodes=await run("document.querySelectorAll('#drawing svg text').length");
    assert.ok(nodes>=2);
    assert.equal(win.webContents.isCurrentlyAudible(),false);
    assert.match(await run("document.getElementById('label').textContent"),/First text [\d.]+s .*Done [\d.]+s/);
    const visible=await run("document.getElementById('drawing').getBoundingClientRect().bottom <= document.getElementById('scroll').getBoundingClientRect().bottom");
    console.log(JSON.stringify({first,elapsed:Date.now()-start,nodes,visible}));
    await capture('live');
    return;
  }
  await run("document.getElementById('try').click()");
  await waitFor("document.querySelectorAll('#drawing svg text').length===3");
  assert.equal(await run("document.getElementById('answer').innerText"),'Fixture answer.');
  assert.match(await run("document.getElementById('label').textContent"),/First text [\d.]+s .*Done [\d.]+s/);
  assert.equal(win.webContents.isCurrentlyAudible(),false);
  assert.equal(await run("document.getElementById('entry').value"),'');
  await capture('answer');
  await run("document.getElementById('clear').click();document.getElementById('listen').click()");
  assert.ok(await run("document.getElementById('audio').open"));
  await run("document.getElementById('cancel').click();document.getElementById('sketch').click()");
  assert.equal(await run("document.getElementById('sketch').getAttribute('aria-pressed')"),'true');
  await run("document.getElementById('entry').value='Example';document.getElementById('send').click()");
  await waitFor("document.querySelectorAll('#drawing svg text').length===3");
  await run("document.getElementById('clear').click()");
  assert.ok(await run("document.getElementById('turn').hidden"));
  assert.equal(await run("document.getElementById('question').innerText"),'');
  assert.equal(await run("document.body.scrollWidth>window.innerWidth"),false);
  await run("const a=new AudioContext({sampleRate:16000}); a.audioWorklet.addModule('./ears-worklet.js').then(()=>a.close())");
  console.log('PASS: app, capture flag, typed answer, sketch, clearing, audio settings and audio processor.');
}
