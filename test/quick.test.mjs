import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PassThrough} from 'node:stream';
import {EventEmitter} from 'node:events';
import {args,childEnv,prepare,userEvent} from '../desktop/quick.mjs';
import {splitAnswer,layout} from '../ui/flow.js';
import {createSegmenter} from '../ui/vad.js';
import * as speech from '../desktop/speech.mjs';
test('Quick for every run with no tools or session files',()=>{
 const a=args();
 assert.equal(a[a.indexOf('--model')+1],'haiku');
 assert.equal(a[a.indexOf('--effort')+1],'low');
 assert.equal(a[a.indexOf('--tools')+1],'');
 assert.ok(a.includes('--no-session-persistence')&&a.includes('--strict-mcp-config'));
 assert.deepEqual(childEnv({PATH:'abc',ANTHROPIC_API_KEY:'no',PRIVATE:'no'}),{PATH:'abc'});
});
test('bounded previous turns, attachment only by request',()=>{
 const history=[{q:'old',a:'omit'},{q:'kept',a:'answer'},{q:'also',a:'answer'}];
 const text=userEvent({question:'hello',history});
 assert.ok(text.includes('kept')&&!text.includes('omit'));
 assert.equal(JSON.parse(text).message.content.length,1);
 assert.equal(JSON.parse(userEvent({question:'?',image:'abc'})).message.content[1].source.data,'abc');
});
test('diagram syntax stays off screen, supported arrows and safe labels',()=>{
 assert.deepEqual(splitAnswer('Why.\nFLO'),{text:'Why.',labels:[]});
 assert.deepEqual(splitAnswer('Okay\nFLOW: One → Two -> Three'),{text:'Okay',labels:['One','Two','Three']});
 assert.equal(splitAnswer('FLOW: X').labels.length,0);
 assert.equal(splitAnswer('FLOW: A -> B -> C -> D -> E -> F -> G').labels.length,6);
});
test('diagram wraps on a second row without overlap',()=>{
 for(const n of [2,3,4,5,6]){
  const rects=layout(Array(n).fill('label'));
  for(const [i,b] of rects.entries()){
    assert.ok(b.x>=0&&b.x+b.w<=480);
    if(i) assert.ok(rects[i-1].x===b.x||rects[i-1].y===b.y);
  }
 }
});
test('short hesitations form one utterance and silence produces none',()=>{
 const chunks=[];
 const seg=createSegmenter({hangMs:850,onPiece:p=>chunks.push(p)});
 let clock=0;
 for(const [ms,value] of [[900,0],[900,.05],[600,0],[900,.05],[1200,0]]) {
   seg.push(new Float32Array(ms*16).fill(value),clock);
   clock+=ms;
 }
 assert.equal(chunks.length,1);
 assert.ok(chunks[0].samples.length>=2400*16);
});
function fake(){
 const proc=Object.assign(new EventEmitter(),{stdin:new PassThrough(),stdout:new PassThrough(),stderr:new PassThrough(),exitCode:null,kill(){this.killed=true;}});
 const turn=prepare({executable:'test',launch:()=>proc});
 const send=obj=>proc.stdout.write(JSON.stringify(obj)+'\n');
 return {proc,turn,send};
}
test('streamed text ends in one final answer',async()=>{
 const {turn,send}=fake();
 const events=[];
 const reply=turn.ask({question:'why?'},s=>events.push(s));
 send({type:'system',subtype:'init',tools:[]});
 for(const text of ['A','B'])send({type:'stream_event',event:{delta:{type:'text_delta',text}}});
 send({type:'result',result:'AB'});
 assert.equal(await reply,'AB');
 assert.deepEqual(events,['A','AB']);
});
test('extra tools fail closed before answering',async()=>{
 const {turn,send}=fake();
 const reply=turn.ask({question:'why?'});
 send({type:'system',subtype:'init',tools:['Bash']});
 await assert.rejects(reply,/Unexpected agent/);
});
test('cancel stops a turn and suppresses late text',async()=>{
 const {proc,turn,send}=fake();
 const reply=turn.ask({question:'why?'},()=>assert.fail('late event'));
 turn.stop();
 send({type:'result',result:'late'});
 await assert.rejects(reply,/Stopped/);
 assert.equal(proc.killed,true);
});
test('warm start initializes the CLI without sending a question or consuming the turn',async()=>{
 const {proc,turn,send}=fake();
 const first=proc.stdin.read()?.toString();
 try{
  assert.ok(first,'Expected an initialization frame before typing');
  const boot=JSON.parse(first);
  assert.equal(boot.type,'control_request');
  assert.equal(boot.request.subtype,'initialize');
  assert.equal(proc.stdin.read(),null);
  send({type:'control_response',response:{subtype:'success',request_id:boot.request_id}});
  const response=turn.ask({question:'Explain a queue'});
  assert.equal(JSON.parse(proc.stdin.read().toString()).type,'user');
  send({type:'system',subtype:'init',tools:[]});
  send({type:'result',result:'A queue processes the oldest item first.'});
  assert.match(await response,/oldest/);
 }finally{turn.stop();}
});
test('a warm initialization refusal cannot consume or leak a question',async()=>{
 const {proc,turn,send}=fake();
 try{
  const boot=JSON.parse(proc.stdin.read()?.toString()||'{}');
  send({type:'control_response',response:{subtype:'error',request_id:boot.request_id,error:'fixture'}});
  assert.equal(turn.done,true);
  assert.equal(proc.stdin.read(),null);
 }finally{turn.stop();}
});
test('local recognition starts in the first quarter second of a pause without splitting a 600 ms hesitation',()=>{
 const early=[],pieces=[];
 const seg=createSegmenter({hangMs:720,onPreview:p=>early.push(p),onPiece:p=>pieces.push(p)});
 const push=(ms,amp,at)=>seg.push(new Float32Array(ms*16).fill(amp),at);
 push(900,.055,0);push(240,0,900);
 assert.equal(early.length,1);
 assert.equal(pieces.length,0);
 push(360,0,1140);push(720,.05,1500);push(750,0,2220);
 assert.equal(early.length,2);
 assert.equal(pieces.length,1);
 assert.equal(pieces[0].samples.length,2220*16);
 assert.equal(pieces[0].samples,early[1].samples);
 assert.notEqual(pieces[0].samples,early[0].samples);
});
test('short noise does not initiate recognition',()=>{
 const seg=createSegmenter({onPreview:()=>assert.fail('noise'),onPiece:()=>assert.fail('noise')});
 seg.push(Float32Array.from({length:1600},()=>.5),0);
 seg.push(new Float32Array(16000),100);
});
test('the decoder receives a small silent tail without altering the original speech',()=>{
 assert.equal(typeof speech.withTail,'function');
 const samples=Float32Array.from([0.1,0.2,-0.3]);
 const pcm=speech.withTail(samples);
 assert.deepEqual(pcm.slice(0,3),samples);
 assert.ok(pcm.length>=3+1280);
 assert.ok(pcm.slice(3).every(n=>n===0));
});
test('a resumed utterance never dispatches an obsolete draft after a local transcription delay',async()=>{
 const {listen}=await import('../ui/listen.js');
 const saved=Object.getOwnPropertyDescriptors(globalThis);
 let tap,resolveFirst;
 const first=new Promise(resolve=>resolveFirst=resolve);
 const ctxNode={connect(){return ctxNode;},gain:{}};
 let loads=0;
 const output=[];
 const controller=new AbortController();
 const replace=(name,value)=>Object.defineProperty(globalThis,name,{value,configurable:true});
 try{
  replace('AudioContext',class {
   audioWorklet={async addModule(){}};
   createGain(){return ctxNode;}
   createMediaStreamSource(){return ctxNode;}
   async resume(){}
   async close(){}
  });
  replace('AudioWorkletNode',class { constructor(){tap=this.port={};} });
  const track={stop(){}};
  replace('navigator',{mediaDevices:{async getUserMedia(){return {getAudioTracks:()=>[track],getTracks:()=>[track]};}}});
  replace('window',{companion:{async transcribe(samples){
   if(!samples)return {text:''};
   return ++loads===1?first:{text:'How does caching affect reads?'};
  }}});
  const stop=await listen({kind:'mic',onText:t=>output.push(t),onLevel:()=>{},onVoice:()=>{},onStatus:()=>{},onError:assert.fail,signal:controller.signal});
  const feed=(n,level)=>{for(let i=0;i<n;i++) tap.onmessage({data:new Float32Array(960).fill(level)});};
  await new Promise(resolve=>setImmediate(resolve)); // wait until the local recognizer reports ready
  feed(15,.1);feed(10,0);
  assert.equal(loads,1);
  assert.deepEqual(output,[]);
  feed(15,.1);feed(13,0);
  resolveFirst({text:'How does'});
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(output,['How does caching affect reads?']);
  assert.equal(ctxNode.gain.value,0);
  stop();
 }finally{
  controller.abort();
  for(const key of ['window','navigator','AudioContext','AudioWorkletNode']){
   if(saved[key])Object.defineProperty(globalThis,key,saved[key]);else delete globalThis[key];
  }
 }
});
test('only a verified model can reach native inference, even on corrupt downloads', async()=>{
 assert.equal(typeof speech.verifiedModel,'function');
 const {mkdtemp,readFile,writeFile,rm}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const dir=await mkdtemp(join(tmpdir(),'ck-check-'));
 try{
  const dest=join(dir,'test.bin');
  const sha='ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
  await writeFile(dest,'bad');
  await assert.rejects(speech.verifiedModel(dest,sha,3,async()=>new Response('bad')),/integrity/);
  assert.equal(await readFile(dest,'utf8'),'bad');
  await speech.verifiedModel(dest,sha,3,async()=>new Response('abc'));
  assert.equal(await readFile(dest,'utf8'),'abc');
  await speech.verifiedModel(dest,sha,3,()=>assert.fail('unexpected second fetch'));
 }finally{await rm(dir,{recursive:true,force:true});}
});
