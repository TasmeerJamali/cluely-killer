import {existsSync} from 'node:fs';
import path from 'node:path';

// Local transcription in a disposable Node worker, separate from the desktop UI.
let recognizer;
async function load() {
  const tf=await import('@huggingface/transformers');
  const model='Xenova/whisper-tiny.en';
  const root=path.resolve(import.meta.dirname,'../.models');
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
  recognizer??=load().catch(e=>{recognizer=null;throw e;});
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
