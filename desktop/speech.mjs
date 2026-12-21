import {existsSync} from 'node:fs';
import {mkdir,readFile,stat,rename,writeFile,unlink} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import path from 'node:path';

// Local transcription in a disposable Node worker, separate from the desktop UI.
let recognizer;
const root=path.resolve(import.meta.dirname,'../.models');
const revision='d026532c022fa99fd789d6b32446a1df7b6bfc43';
const base='https://huggingface.co/csukuangfj/sherpa-onnx-whisper-tiny.en/resolve/'+revision+'/';
const models=[
  ['tiny.en-encoder.int8.onnx','0ce578b827c94a961aacb8fa14b02f096504b337e5c94be37c36238cbe3e8bc6',12937772],
  ['tiny.en-decoder.int8.onnx','06c0e6ff6348d427e51839219d1c886c18cfdf411e629e33f5e1679bff9c1527',89853865],
  ['tiny.en-tokens.txt','306cd27f03c1a714eca7108e03d66b7dc042abe8c258b44c199a7ed9838dd930',835554]
];
export async function verifiedModel(file,sha,size,fetchFile=fetch){
  const valid=bytes=>bytes.length===size&&createHash('sha256').update(bytes).digest('hex')===sha;
  if((await stat(file).catch(()=>null))?.size===size&&valid(await readFile(file)))return file;
  const res=await fetchFile(base+path.basename(file),{signal:AbortSignal.timeout(125000)});
  if(!res.ok)throw Error('Speech model unavailable');
  const bytes=Buffer.from(await res.arrayBuffer());
  if(!valid(bytes))throw Error('Model integrity check failed');
  const tmp=file+'.'+randomUUID()+'.tmp';
  try{
    await writeFile(tmp,bytes,{flag:'wx'});
    await rename(tmp,file);
  }finally{await unlink(tmp).catch(()=>{});}
  return file;
}

// Add 80 ms of silence in memory so a clip ending exactly on a voiced
// frame has a trailing boundary. This doesn't add wall-clock waiting.
export function withTail(samples){
  const padded=new Float32Array(samples.length+1280);
  padded.set(samples);
  return padded;
}

async function fastWhisper(){
  const {default:sherpa}=await import('sherpa-onnx-node');
  const dir=path.join(root,'sherpa-tiny.en');
  await mkdir(dir,{recursive:true});
  const [encoder,decoder,tokens]=await Promise.all(models.map(([file,sha,size])=>
    verifiedModel(path.join(dir,file),sha,size)));
  const engine=new sherpa.OfflineRecognizer({
    featConfig:{sampleRate:16000,featureDim:80},
    modelConfig:{
      whisper:{encoder,decoder,language:'en',task:'transcribe',tailPaddings:700},
      tokens,provider:'cpu',numThreads:1
    },
    decodingMethod:'greedy_search'
  });
  return samples=>{
    const stream=engine.createStream();
    stream.acceptWaveform({samples:withTail(samples),sampleRate:16000});
    engine.decode(stream);
    return engine.getResult(stream);
  };
}
async function portableWhisper() {
  const tf=await import('@huggingface/transformers');
  const model='Xenova/whisper-tiny.en';
  const local=path.join(root,model);
  const parts=['config.json','generation_config.json','preprocessor_config.json','tokenizer.json',
    'tokenizer_config.json','onnx/encoder_model_quantized.onnx','onnx/decoder_model_merged_quantized.onnx'];
  const ready=parts.every(file=>existsSync(path.join(local,file)));
  tf.env.allowRemoteModels=!ready;
  return tf.pipeline('automatic-speech-recognition', ready?local:model, {
    device:'cpu',dtype:'q8',cache_dir:root,
    session_options:{intraOpNumThreads:3,interOpNumThreads:1}
  });
}

export async function transcribe(samples) {
  recognizer??=fastWhisper().catch(()=>portableWhisper()).catch(e=>{recognizer=null;throw e;});
  const asr=await recognizer;
  if(!samples) return '';
  const audio = Float32Array.from(samples);
  const result=await asr(audio,{max_new_tokens:Math.ceil(audio.length/2000)+24});
  return result.text.replace(/\[[^\]]*\]|\([^)]*\)/g,' ').replace(/\s+/g,' ').trim();
}

if(process.send) process.on('message',async ({id,samples})=>{
  try { process.send({id,text:await transcribe(samples)}); }
  catch { process.send({id,error:'Local transcription failed. Check the model download and restart listening.'}); }
});
