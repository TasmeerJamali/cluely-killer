import rough from '../node_modules/roughjs/bundled/rough.esm.js';
import {layout} from './flow.js';

const ns='http://www.w3.org/2000/svg';
function make(tag,properties){
  const item=document.createElementNS(ns,tag);
  for(const [name,value] of Object.entries(properties)) item.setAttribute(name,value);
  return item;
}

// The sketch card's pen traces the strokes in order, respecting reduced motion.
function drawIn(node,delay){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for(const p of node.querySelectorAll('path')){
    const fill=p.getAttribute('fill');
    if(fill&&fill!=='none') continue;
    const len=p.getTotalLength();
    if(!len) continue;
    p.style.strokeDasharray=String(len);
    p.animate([{strokeDashoffset:String(len)},{strokeDashoffset:'0'}],{duration:210,delay,fill:'backwards',easing:'ease-out'});
  }
}

export function draw(host,labels){
  const boxes=layout(labels);
  const svg=make('svg',{viewBox:'0 0 480 '+(boxes.at(-1).y+64),role:'img','aria-label':labels.join(' then ')});
  host.replaceChildren(svg);
  const pen=rough.svg(svg);
  const ink={stroke:'#2b3039',strokeWidth:1.8,roughness:0.85,seed:54};
  boxes.forEach(({x,y,w,h,label},i)=>{
    const block=pen.rectangle(x,y,w,h,{...ink,fill:i===0?'#d5f4d9':i===boxes.length-1?'#e2e8fe':'#fffefa',fillStyle:'solid',seed:i+19});
    svg.append(block);
    drawIn(block,i*75);
    const text=make('text',{x:x+w/2,y:y+h/2,'font-size':21,'text-anchor':'middle','dominant-baseline':'central',fill:'#202936','font-family':'Hand, Barlow, sans-serif'});
    text.textContent=label;
    svg.append(text);
    const words=label.split(' ');
    if(text.getComputedTextLength()>w-10&&words.length>1){
      const split=Math.ceil(words.length/2);
      text.replaceChildren();
      [words.slice(0,split),words.slice(split)].forEach((part,j)=>{
        const line=make('tspan',{x:x+w/2,y:y+h/2+(j?10:-10)});
        line.textContent=part.join(' ');
        text.append(line);
      });
    }
    const lines=text.children.length?[...text.children]:[text];
    const max=Math.max(...lines.map(t=>t.getComputedTextLength()));
    if(max>w-10) text.setAttribute('font-size',21*(w-10)/max);
    const next=boxes[i+1];
    if(!next) return;
    const dx=Math.sign(next.x-x),dy=Math.sign(next.y-y);
    const a=[x+w/2+dx*(w/2+3),y+h/2+dy*(h/2+3)];
    const b=[next.x+w/2-dx*(w/2+4),next.y+h/2-dy*(h/2+4)];
    const point=side=>[b[0]-dx*7+dy*side,b[1]-dy*7+dx*side];
    const line=pen.linearPath([a,b,point(-4),b,point(4)],{...ink,roughness:0.48,stroke:'#27724e',strokeWidth:2});
    svg.append(line);
    drawIn(line,i*75+50);
  });
}
