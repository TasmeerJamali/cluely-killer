import {createSegmenter} from './vad.js';

// Local Whisper only. No recording is opened until Start listening is pressed.
export async function listen({kind,onText,onLevel,onStatus,onError,onVoice,signal}){
  let ctx,stream,tap,closed=false,queue=Promise.resolve(),count=0;
  function stop(){
    if(closed) return;
    closed=true;
    if(tap) tap.port.onmessage=null;
    stream?.getTracks().forEach(t=>t.stop());
    ctx?.close().catch(()=>{});
    onLevel(0);
  }
  const fail=error=>{if(!closed){stop();onError(error);}};
  signal.addEventListener('abort',stop,{once:true});
  try {
    if(kind==='call'){
      // Ask during the click, before audio hardware initialization can
      // consume the short-lived user activation on slower machines.
      const shared=await navigator.mediaDevices.getDisplayMedia({video:true,audio:true});
      shared.getVideoTracks().forEach(t=>t.stop());
      stream=new MediaStream(shared.getAudioTracks());
    }else{
      stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
    }
    if(closed){stream.getTracks().forEach(t=>t.stop());return stop;}
    if(!stream.getAudioTracks().length) throw Error('No audio');
    ctx=new AudioContext({sampleRate:16000});
    stream.getAudioTracks()[0].onended=()=>fail('Audio source disconnected.');
    await ctx.audioWorklet.addModule('./ears-worklet.js');
    if(closed) return stop;
    onStatus('Loading local speech recognition…');
    queue=window.companion.transcribe(null).then(result=>{
      if(result.error) fail(result.error);
      else if(!closed) onStatus('Listening…');
    }).catch(()=>fail('Speech recognition unavailable.'));
    // Keep at most one speculative local decode in flight. The voice detector
    // reuses the same object only when that exact pause becomes a boundary.
    let draft, decoding=false, ready=false;
    queue.then(()=>{ready=!closed;});
    const seg=createSegmenter({hangMs:630,minMs:360,maxMs:22000,
      onPreview(piece){
        if(closed||!ready||decoding||count) return;
        decoding=true;
        draft={piece, result:window.companion.transcribe(piece.samples)
          .catch(()=>null).finally(()=>{decoding=false;})};
      },
      onPiece(piece){
        if(closed) return;
        if(++count>3) return fail('Audio is arriving too fast. Restart listening.');
        const preview=draft?.piece===piece?draft.result:null;
        const endedAt=performance.now()-(audioTime-piece.end);
        draft=null;
        queue=queue.then(async()=>{
          if(closed) return;
          onStatus('Transcribing…');
          const early=await preview;
          if(closed)return;
          const result=early&&!early.error?early:await window.companion.transcribe(piece.samples);
          count--;
          if(closed) return;
          if(result.error) return fail(result.error);
          if(result.text) onText(result.text,endedAt);
          onStatus('Listening…');
        }).catch(()=>fail('Could not transcribe this question.'));
      }
    });
    tap=new AudioWorkletNode(ctx,'neo-ears-tap');
    let audioTime=0;
    tap.port.onmessage=({data})=>{
      let sum=0;
      for(const v of data) sum+=v*v;
      const rms=Math.sqrt(sum/data.length);
      onLevel(Math.min(1,rms*14));
      if(rms>.005) onVoice();
      audioTime+=data.length/16;
      seg.push(data,audioTime-data.length/16);
    };
    const silent=ctx.createGain();
    silent.gain.value=0;
    ctx.createMediaStreamSource(stream).connect(tap).connect(silent).connect(ctx.destination);
    await ctx.resume();
    return stop;
  }catch(error){
    stop();
    if(kind==='call'&&['NotAllowedError','InvalidStateError','AbortError'].includes(error?.name)){
      throw Error('Computer audio could not start. Click Listen again and check Windows capture permissions.');
    }
    throw Error(kind==='call'?'Computer sound unavailable. Try the microphone.':'Check your microphone permission and retry.');
  }
}
