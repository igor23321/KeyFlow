/* All model files and inference stay on this origin, in one dedicated worker. */
let rec,stream,active=null,last='',finalizeStream,signalSinceEndpoint,signal
const say=(type,more={})=>postMessage({type,id:active,...more})
async function initialize(){
 importScripts('runtime.js','api.js');({finalizeStream,signalSinceEndpoint}=await import('./stream.js'))
 const response=await fetch('manifest.json');if(!response.ok)throw Error('Для первой загрузки нужен интернет.')
 const manifest=await response.json();const all=Object.values(manifest.files).reduce((s,f)=>s+f.size,0);let progress=0
 async function read(name){
  const f=manifest.files[name];const result=new Uint8Array(f.size);let offset=0
  for(const p of f.parts){
   const url=new URL(p.name,location.href);const r=await fetch(url);if(!r.ok)throw Error('Не удалось загрузить модель. Проверьте подключение.')
   const b=new Uint8Array(await r.arrayBuffer());const sum=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('')
   if(b.length!==p.size||sum!==p.sha256){try{await (await caches.open('kf-zip-0615-ms1')).delete(url)}catch{}throw Error('Файл модели повреждён. Повторите загрузку.')}
   result.set(b,offset);offset+=b.length;progress+=b.length;say('loading',{value:Math.floor(progress/all*93)})
  }
  if(offset!==f.size)throw Error('Модель загрузилась не полностью.')
  return result
 }
 const cfg={wasmBinary:await read('wasm'),print:()=>{},printErr:()=>{}}
 const m=await Module(cfg).ready;delete cfg.wasmBinary
 const paths={tokens:'tokens.txt',decoder:'decoder.onnx',joiner:'joiner.onnx',encoder:'encoder.onnx'}
 for(const [key,path] of Object.entries(paths))m.FS_createDataFile('/',path,await read(key),true,false,true)
 say('loading',{value:96});rec=createOnlineRecognizer(m,{featConfig:{sampleRate:16000,featureDim:80},modelConfig:{transducer:{encoder:'/encoder.onnx',decoder:'/decoder.onnx',joiner:'/joiner.onnx'},tokens:'/tokens.txt',numThreads:1,provider:'cpu',debug:0,modelingUnit:'cjkchar'},decodingMethod:'greedy_search',maxActivePaths:4,enableEndpoint:1,rule1MinTrailingSilence:2.4,rule2MinTrailingSilence:1.2,rule3MinUtteranceLength:20});if(!rec.handle)throw Error('Не удалось запустить локальное распознавание.')
 for(const path of Object.values(paths))m.FS_unlink('/'+path);say('ready')
}
function release(){if(stream)stream.free();stream=null;active=null;last='';signal=null}
function append(data){
 for(let i=0;i<data.length;i+=1600){const block=data.subarray(i,i+1600);signal.observe(block);stream.acceptWaveform(16000,block);let changed=false;while(rec.isReady(stream)){rec.decode(stream);changed=true}
  if(!changed)continue
  const text=(rec.getResult(stream).text||'').trim()
  if(rec.isEndpoint(stream)){if(text&&signal.audible())say('line',{text});rec.reset(stream);signal.reset();last='';say('partial',{text:''})}
  else if(signal.audible()&&text!==last){last=text;say('partial',{text})}
 }
}
self.onmessage=async({data:d})=>{try{
 if(d.type==='init'){await initialize();return}
 if(d.type==='start'){release();stream=rec.createStream();signal=signalSinceEndpoint();active=d.id;return}
 if(!stream||d.id!==active)return
 if(d.type==='feed'){append(d.samples);say('ack',{count:d.samples.length})}
 if(d.type==='finish'){const text=signal.audible()?finalizeStream(rec,stream):'';if(text)say('line',{text});say('complete');release()}
 if(d.type==='release')release()
 }catch(e){say('failure',{message:e?.message||String(e)});release()}}
