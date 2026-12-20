// Stream prose immediately. Keep an unfinished diagram instruction off the answer card.
export function splitAnswer(raw) {
  const lines=raw.replace(/\r/g,'').split('\n');
  const mark=lines.findIndex(line=>/^\s*(?:\*\*)?FLOW\s*:/i.test(line));
  let labels=[];
  if(mark!==-1){
    const line=lines.splice(mark)[0].replace(/^.*?:\s*/, '').replace(/[*\x60]/g,'');
    labels=line.split(/\s*(?:->|→|=>)\s*/).map(s=>s.trim().slice(0,28)).filter(Boolean).slice(0,6);
  } else if ('FLOW:'.startsWith(lines.at(-1).trim().toUpperCase())) lines.pop();
  return {text:lines.join('\n').trim(),labels:labels.length>=2?labels:[]};
}

export function layout(labels){
  const columns=labels.length===2 || labels.length===4 ? 2 : 3;
  const width=480/columns;
  return labels.map((label,i)=>{
    const row=Math.floor(i/columns);
    const col=row%2?columns-1-i%columns:i%columns;
    return {label,x:col*width+16,y:row*84+9,w:width-32,h:54};
  });
}
