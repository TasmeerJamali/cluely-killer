const {contextBridge,ipcRenderer:ipc}=require('electron');
contextBridge.exposeInMainWorld('companion',{
  warm:()=>ipc.send('warm'),
  ask:input=>ipc.invoke('ask',input),
  stop:()=>ipc.send('stop'),
  clear:()=>ipc.send('clear'),
  discard:()=>ipc.send('discard'),
  toggle:()=>ipc.send('toggle'),
  dismiss:()=>ipc.send('dismiss'),
  transcribe:sample=>ipc.invoke('speech',sample),
  capture:()=>ipc.invoke('capture'),
  capabilities:()=>ipc.invoke('capabilities'),
  onText:fn=>ipc.on('partial',(_,id,s)=>fn(id,s)),
  onHidden:fn=>ipc.on('hidden',()=>fn()),
  onExpired:fn=>ipc.on('expired',()=>fn()),
});
