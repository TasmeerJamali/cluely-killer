import {app,BrowserWindow,desktopCapturer,globalShortcut,ipcMain,screen} from 'electron';
import {fork} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {findClaude,prepare,childEnv} from './quick.mjs';

const smoke=process.argv.includes('--smoke');
const liveTest=smoke&&process.argv.includes('--live-question');
const profile=path.join(app.getPath('appData'),smoke?'Cluely Killer QA':'Cluely Killer');
app.setPath('userData',profile);
const ui=new URL('../ui/index.html',import.meta.url);
let win,work,active,warm,voice,screenshot,expiry;
let sequence=0, shortcuts=false;
const pending=new Map();
const history=[];

function stop(){
  active?.stop();
  active=null;
}
function discard(){
  clearTimeout(expiry);
  screenshot=null;
}
function clear(){
  stop();
  warm?.stop();
  warm=null;
  discard();
  history.length=0;
  voice?.kill();
}
function worker(){
  if(voice&&!voice.killed) return voice;
  const proc=fork(fileURLToPath(new URL('./speech.mjs',import.meta.url)),[],{
    serialization:'advanced',windowsHide:true,stdio:['ignore','ignore','ignore','ipc'],
    env:{...childEnv(),ELECTRON_RUN_AS_NODE:'1'}
  });
  voice=proc;
  proc.on('message',item=>pending.get(item.id)?.finish(item));
  const end=()=>{
    if(voice===proc) voice=null;
    for(const entry of pending.values()) if(entry.proc===proc) entry.finish({error:'Voice stopped. Select Listen to retry.'});
  };
  proc.on('exit',end);
  proc.on('error',end);
  return proc;
}
function speech(samples){
  if(samples!==null && (!(samples instanceof Float32Array)||samples.length>480000)) return {error:'Please ask a shorter question.'};
  if(pending.size>=3) return {error:'Speech is falling behind. Pause and retry.'};
  const proc=worker(),id=++sequence;
  return new Promise(resolve=>{
    const timer=setTimeout(()=>{proc.kill();finish({error:'Speech timed out. Please retry.'});},samples?35000:180000);
    function finish(result){clearTimeout(timer);pending.delete(id);resolve(result);}
    pending.set(id,{proc,finish});
    proc.send({id,samples},err=>{if(err) finish({error:'Voice unavailable. Restart listening.'});});
  });
}

function toggle(){
  if(!win||win.isDestroyed()) return;
  if(win.isVisible()) win.hide();
  else {win.show();win.focus();}
}
function valid(event){
  if(!win||win.isDestroyed()||event.sender!==win.webContents||event.senderFrame!==win.webContents.mainFrame||event.senderFrame.url!==ui.href) throw Error('Invalid sender');
}
function warmUp(){
  if((smoke&&!liveTest)||active||(warm&&!warm.done)) return;
  try{warm=prepare({cwd:work});}catch{}
}
function register(){
  const action=(name,fn)=>ipcMain.on(name,(event,...args)=>{valid(event);fn(...args);});
  const handle=(name,fn)=>ipcMain.handle(name,(event,...args)=>{valid(event);return fn(...args);});
  action('stop',stop);
  action('clear',clear);
  action('discard',discard);
  action('toggle',toggle);
  action('dismiss',()=>app.quit());
  action('warm',warmUp);
  handle('capabilities',()=>({model:!!findClaude(),shortcuts,windows:process.platform==='win32',protected:win.isContentProtected()}));
  handle('speech',speech);
  handle('capture',async()=>{
    if(smoke||process.platform!=='win32') return {error:'Screen questions require Windows.'};
    discard();
    const id=String(screen.getDisplayMatching(win.getBounds()).id);
    const sources=await desktopCapturer.getSources({types:['screen'],thumbnailSize:{width:1500,height:1000}});
    const frame=sources.find(s=>s.display_id===id)?.thumbnail;
    if(!frame||frame.isEmpty()) return {error:'Screen capture unavailable.'};
    const data=frame.toJPEG(82);
    screenshot={data:data.toString('base64'),expires:Date.now()+60000};
    expiry=setTimeout(()=>{
      discard();
      if(!win.isDestroyed())win.webContents.send('expired');
    },60000);
    return {preview:frame.resize({width:220}).toDataURL()};
  });
  handle('ask',async ({id,question,diagram,attach})=>{
    if(!Number.isSafeInteger(id)||typeof question!=='string'||!question.trim()||question.length>6000) return {error:'Enter a question up to 6,000 characters.'};
    const image=attach&&screenshot?.expires>Date.now()?screenshot.data:null;
    discard();
    if(attach&&!image) return {error:'Screen attachment expired. Capture the screen again.'};
    stop();
    if(smoke&&!liveTest) {
      win.webContents.send('partial',id,'Fixture answer');
      return {answer:'Fixture answer.\nFLOW: Client -> Cache -> Origin'};
    }
    let turn;
    try{
      turn=warm&&!warm.done?warm:prepare({cwd:work});
      warm=null;
      active=turn;
      const answer=await turn.ask({question,diagram:!!diagram,history,image},text=>{
        if(active===turn&&!win.isDestroyed()) win.webContents.send('partial',id,text);
      });
      if(active!==turn) return {error:'Stopped.'};
      history.push({q:question,a:answer});
      if(history.length>2) history.shift();
      active=null;
      if(!win.isDestroyed()&&(win.isVisible()||liveTest))warmUp();
      return {answer};
    }catch(error){return {error:error.message};}
    finally{if(active===turn)active=null;}
  });
}

async function start(){
  work=fs.mkdtempSync(path.join(os.tmpdir(),'ck-session-'));
  const area=screen.getPrimaryDisplay().workArea;
  const width=Math.min(576,area.width),height=Math.min(582,area.height-10);
  win=new BrowserWindow({
    title:'Cluely Killer',width,height,x:area.x+Math.floor((area.width-width)/2),y:area.y+10,
    minWidth:390,minHeight:340,show:false,frame:false,alwaysOnTop:true,backgroundColor:'#080809',
    webPreferences:{preload:path.join(import.meta.dirname,'preload.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false,webviewTag:false,backgroundThrottling:!smoke,offscreen:smoke}
  });
  win.setContentProtection(true);
  win.setMenu(null);
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  win.webContents.on('will-navigate',e=>e.preventDefault());
  const session=win.webContents.session;
  session.setPermissionRequestHandler((web,name,reply,details)=>{
    if(win.isDestroyed()||web!==win.webContents||web.getURL()!==ui.href||
       !details.isMainFrame||details.requestingUrl!==ui.href) return reply(false);
    const kinds=details.mediaTypes||[];
    // Electron checks display-capture before dispatching a playback request
    // to the user-gesture gate below. Camera access remains disabled.
    const microphone=name==='media'&&kinds.length===1&&kinds[0]==='audio';
    const playback=name==='display-capture'&&kinds.includes('audio')&&kinds.includes('video');
    reply(microphone||playback);
  });
  session.setDisplayMediaRequestHandler((req,reply)=>{
    if(win.isDestroyed()||req.frame!==win.webContents.mainFrame||req.frame?.url!==ui.href||
       !req.audioRequested||!req.videoRequested||!req.userGesture) return reply(null);
    // getDisplayMedia requires video. Supply only our own panel for the
    // temporary track. listen.js immediately stops it and uses audio alone.
    reply({video:req.frame,audio:'loopback'});
  });
  win.on('show',warmUp);
  win.on('focus',warmUp);
  win.on('hide',()=>{warm?.stop();warm=null;discard();win.webContents.send('hidden');});
  win.on('closed',()=>app.quit());
  register();
  if(!process.argv.includes('--start-hidden'))warmUp();
  if(!smoke) shortcuts=globalShortcut.register('CommandOrControl+Shift+Space',toggle);
  await win.loadURL(ui.href);
  if(smoke) {
    const {run}=await import('../test/smoke.mjs');
    try{await run(win,liveTest);app.quit();}catch(e){console.error(e);clear();app.exit(1);}
    return;
  }
  if(process.argv.includes('--start-hidden')){
    if(!shortcuts){
      console.error('Ctrl + Shift + Space is unavailable. Start normally instead.');
      app.exit(2);
    }
  }else win.showInactive();
}
if(!app.requestSingleInstanceLock()) app.quit();
else{
  app.on('second-instance',()=>{if(win){win.show();win.focus();}});
  app.whenReady().then(start).catch(err=>{console.error(err.message);app.exit(1);});
  app.on('will-quit',()=>{
    globalShortcut.unregisterAll();
    clear();
    try{fs.rmdirSync(work);}catch{} // only our empty, per-session working directory
  });
}
