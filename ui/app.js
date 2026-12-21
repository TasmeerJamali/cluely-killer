import {Face} from './face.js';
import {draw} from './sketch.js';
import {splitAnswer} from './flow.js';
import {listen} from './listen.js';
const $=id=>document.getElementById(id);
const api=window.companion;
const face=new Face($('face'));
const entry=$('entry');
let generation=0, busy=false, sketch=false, attachment=false, lastQuestion='';
let hearing=null, autoTimer, lastVoice=0, listenId=0, audioConfigured=false, starting=false, opening;
let answerStart=0, firstText=0;
const msg=text=>{$('message').textContent=text;};
const moods=()=>face.setMood(busy?'thinking':hearing||starting?'listening':'idle');
function state(isBusy){
  busy=isBusy;
  $('answer').classList.toggle('busy',busy);
  $('send').classList.toggle('stop',busy);
  $('send').querySelector('use').setAttribute('href',busy?'#stop':'#up');
  const label=busy?'Stop answering':'Answer';
  $('send').title=label;
  $('send').setAttribute('aria-label',label);
  moods();
}
function attach(on){
  attachment=on;
  $('attachment').hidden=!on;
  if(!on) $('preview').removeAttribute('src');
}
function chooseSketch(on){
  sketch=on;
  $('sketch').setAttribute('aria-pressed',String(on));
}
function render(raw,final=false){
  const {text,labels}=splitAnswer(raw);
  $('answer').textContent=text;
  if(final&&labels.length){
    const [lead,...rest]=text.split(/\n\s*\n|(?<=[.?!])\s+(?=[A-Z])/u);
    $('answer').textContent=lead;
    $('more').textContent=rest.join(' ');
    $('more').hidden=!rest.length;
    $('drawing').hidden=false;
    draw($('drawing'),labels);
  }
}
function cancel(){
  generation++;
  api.stop();
  state(false);
  msg('Stopped.');
}
async function submit(question=entry.value.trim(),diagram=sketch,followUp=false,spokenAt=0){
  clearTimeout(autoTimer);
  if(!question&&attachment) question='Explain the question on this screen.';
  if(!question){msg('Enter a question first.');entry.focus();return;}
  if(busy) cancel();
  const id=++generation;
  const useScreen=attachment&&!followUp;
  if(followUp&&attachment){attach(false);api.discard();}
  if(!followUp){
    lastQuestion=question;
    entry.value='';
    attach(false);
    chooseSketch(false);
  }
  $('start').hidden=true;
  $('turn').hidden=false;
  $('question').textContent=lastQuestion;
  $('answer').textContent='';
  $('more').textContent='';
  $('more').hidden=true;
  $('drawing').replaceChildren();
  $('drawing').hidden=true;
  $('actions').hidden=true;
  $('scroll').scrollTop=0;
  $('label').textContent='Thinking…';
  msg('');
  state(true);
  answerStart=spokenAt||performance.now();
  firstText=0;
  try{
    const result=await api.ask({id,question,diagram,attach:useScreen});
    if(id!==generation) return;
    if(result.error) throw Error(result.error);
    render(result.answer,true);
    const elapsed=performance.now()-answerStart;
    $('label').textContent='First text '+((firstText||elapsed)/1000).toFixed(1)+'s · Done '+(elapsed/1000).toFixed(1)+'s';
    $('actions').hidden=false;
    if(diagram&&$('drawing').hidden) msg('No diagram returned. Try “Sketch this answer”.');
  }catch(error){
    if(id!==generation) return;
    $('label').textContent='Question';
    if(!entry.value)entry.value=lastQuestion;
    msg(error.message);
  }finally{
    if(id===generation)state(false);
  }
}
api.onText((id,s)=>{
  if(id===generation&&busy){
    render(s);
    if(!firstText&&$('answer').textContent.trim()) firstText=performance.now()-answerStart;
    $('label').textContent='Answering…';
  }
});
$('form').onsubmit=e=>{e.preventDefault();if(busy) cancel();else submit();};
entry.oninput=()=>{
  clearTimeout(autoTimer);
  if(entry.value.trim())api.warm();
};
entry.onkeydown=e=>{
  if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();submit();}
};
$('try').onclick=()=>submit('How does a cache miss work?',true);
$('sketch').onclick=()=>chooseSketch(!sketch);
$('drawAgain').onclick=()=>submit('Sketch the previous explanation in one short sentence and a diagram. Original question: '+lastQuestion.slice(0,5500),true,true);
$('shorten').onclick=()=>submit('Shorten the last answer to two sentences. Original question: '+lastQuestion.slice(0,5500),false,true);
$('remove').onclick=()=>{api.discard();attach(false);msg('');};
$('attach').onclick=async()=>{
  stopListening();
  const my=generation;
  try{
    const snap=await api.capture();
    if(my!==generation||document.hidden)return;
    if(snap.error){msg(snap.error);return;}
    $('preview').src=snap.preview;
    attach(true);
    msg('Review before sending. This screen expires in 60 seconds.');
    entry.focus();
  }catch{msg('Could not capture the screen.');}
};
function stopListening(){
  ++listenId;
  clearTimeout(autoTimer);
  opening?.abort();
  opening=null;
  hearing?.();
  hearing=null;
  starting=false;
  $('listen').classList.remove('active');
  $('listen').querySelector('span').textContent='Listen';
  moods();
}
function schedule(endedAt){
  clearTimeout(autoTimer);
  if(!$('auto').checked||!entry.value.trim()||attachment)return;
  const my=listenId;
  function check(){
    if(my!==listenId||!hearing||!entry.value.trim()||attachment)return;
    // Don't submit an earlier, slow transcript over resumed speech. Allow
    // enough slack for a single audio block at the boundary.
    if(lastVoice>endedAt+120)return;
    if(busy){autoTimer=setTimeout(check,100);return;}
    submit(entry.value.trim(),sketch,false,endedAt);
  }
  autoTimer=setTimeout(check,0);
}
async function begin(){
  stopListening();
  opening=new AbortController();
  const my=listenId;
  const kind=document.querySelector('input[name=audio]:checked').value;
  api.warm();
  lastVoice=0;
  starting=true;
  moods();
  $('listen').classList.add('active');
  $('listen').querySelector('span').textContent=kind==='call'?'Stop PC':'Stop mic';
  msg('Opening audio…');
  try{
    const release=await listen({kind,signal:opening.signal,
      onLevel:v=>{if(my===listenId)face.setLevel(v);},
      onVoice:()=>{
        if(my!==listenId)return;
        const now=performance.now();
        if(now-lastVoice>2000)api.warm();
        lastVoice=now;
      },
      onStatus:text=>{if(my===listenId&&!busy)msg(text);},
      onError:text=>{if(my===listenId){stopListening();msg(text);}},
      onText:(text,endedAt)=>{
        if(my!==listenId)return;
        entry.value=(entry.value.trim()+' '+text).trim().slice(0,6000);
        entry.scrollTop=entry.scrollHeight;
        schedule(endedAt);
      }
    });
    if(my!==listenId){release();return;}
    hearing=release;
    starting=false;
    moods();
  }catch(e){if(my===listenId){stopListening();msg(e.message);}}
}
$('listen').onclick=()=>{
  if(hearing||starting){stopListening();msg('Listening stopped.');}
  else if(audioConfigured) begin();
  else $('audio').showModal();
};
$('source').onclick=()=>{stopListening();msg('');$('audio').showModal();};
$('cancel').onclick=()=>$('audio').close();
$('auto').onchange=()=>{$('consent').textContent=$('auto').checked?'Each completed speech turn will be sent to Claude automatically.':'Review the transcript, then press Enter to send it to Claude.';};
$('begin').onclick=()=>{$('audio').close();audioConfigured=true;begin();};
$('clear').onclick=()=>{
  stopListening();
  generation++;
  api.clear();
  state(false);
  lastQuestion=entry.value='';
  $('answer').textContent=$('more').textContent=$('question').textContent='';
  $('drawing').replaceChildren();
  $('turn').hidden=true;
  $('start').hidden=false;
  attach(false);chooseSketch(false);msg('');entry.focus();
};
$('hide').onclick=()=>api.toggle();
$('quit').onclick=()=>api.dismiss();
api.onHidden(()=>{stopListening();attach(false);msg('');});
api.onExpired(()=>{if(attachment){attach(false);msg('Screen expired. Capture it again to attach.');}});
$('info').onclick=()=>$('privacy').showModal();
$('closeInfo').onclick=()=>$('privacy').close();
document.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||document.querySelector('dialog[open]'))return;
  if(busy)cancel();
  else if(hearing||starting){stopListening();msg('Listening stopped.');}
  else if(caps.shortcuts) api.toggle();
});
const caps=await api.capabilities();
$('hide').hidden=!caps.shortcuts;
$('attach').hidden=!caps.windows;
$('protection').textContent=caps.windows&&caps.protected?'Windows capture protection requested. Some sharing and recording tools may still show the panel. Check your sharing preview.':'Capture protection is unavailable. The panel may appear in recordings.';
$('keys').textContent=caps.shortcuts?'Ctrl + Shift + Space hides or restores the panel. Hiding stops listening. Enter sends. Shift + Enter adds a line.':'Shortcut unavailable. Reopen the app to restore a hidden panel. Enter sends. Shift + Enter adds a line.';
if(!caps.model)msg('Install Claude Code and sign in to use live answers.');
await document.fonts.load('21px Hand');
draw($('sample'),['Request','Cache miss','Database']);
entry.focus();
