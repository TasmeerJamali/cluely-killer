import {createSegmenter} from './vad.js';

// Local Whisper only. No recording is opened until Start listening is pressed.
export async function listen({kind,onText,onLevel,onStatus,onError,onVoice,signal}){
  const ctx=new AudioContext({sampleRate:16000});
  let stream,tap,closed=false,queue=Promise.resolve(),count=0;
  function stop(){
    if(closed) return;
    closed=true;
    if(tap) tap.port.onmessage=null;
    stream?.getTracks().forEach(t=>t.stop());
    ctx.close().catch(()=>{});
    onLevel(0);
  }
  const fail=error=>{if(!closed){stop();onError(error);}};
  signal.addEventListener('abort',stop,{once:true});
  try {
    if(kind==='call'){
      const shared=await navigator.mediaDevices.getDisplayMedia({video:true,audio:true});
      shared.getVideoTracks().forEach(t=>t.stop());
      stream=new MediaStream(shared.getAudioTracks());
    }else{
      stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
    }
    if(closed){stream.getTracks().forEach(t=>t.stop());return stop;}
    if(!stream.getAudioTracks().length) throw Error('No audio');
    stream.getAudioTracks()[0].onended=()=>fail('Audio source disconnected.');
    await ctx.audioWorklet.addModule('./ears-worklet.js');
    if(closed) return stop;
    onStatus('Loading local speech recognition…');
    queue=window.companion.transcribe(null).then(result=>{
      if(result.error) fail(result.error);
      else if(!closed) onStatus('Listening…');
    }).catch(()=>fail('Speech recognition unavailable.'));
    const seg=createSegmenter({hangMs:850,minMs:360,maxMs:22000,onPiece(piece){
      if(closed) return;
      if(++count>3) return fail('Audio is arriving too fast. Restart listening.');
      queue=queue.then(async()=>{
        if(closed) return;
        onStatus('Transcribing…');
        const result=await window.companion.transcribe(piece.samples);
        count--;
        if(closed) return;
        if(result.error) return fail(result.error);
        if(result.text) onText(result.text);
        onStatus('Listening…');
      }).catch(()=>fail('Could not transcribe this question.'));
    }});
    tap=new AudioWorkletNode(ctx,'neo-ears-tap');
    tap.port.onmessage=({data})=>{
      let sum=0;
      for(const v of data) sum+=v*v;
      const rms=Math.sqrt(sum/data.length);
      onLevel(Math.min(1,rms*14));
      if(rms>.006) onVoice();
      seg.push(data,Date.now()-data.length/16);
    };
    const silent=ctx.createGain();
    silent.gain.value=0;
    ctx.createMediaStreamSource(stream).connect(tap).connect(silent).connect(ctx.destination);
    await ctx.resume();
    return stop;
  }catch{
    stop();
    throw Error(kind==='call'?'Computer sound unavailable. Try the microphone.':'Check your microphone permission and retry.');
  }
}
