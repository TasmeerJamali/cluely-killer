import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PassThrough} from 'node:stream';
import {EventEmitter} from 'node:events';
import {args,childEnv,prepare,userEvent} from '../desktop/quick.mjs';
import {splitAnswer,layout} from '../ui/flow.js';
import {createSegmenter} from '../ui/vad.js';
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
