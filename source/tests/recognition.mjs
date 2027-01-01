// Run the production WASM worker in Node against both voices for all lessons.
// Replaces the hardware and browser I/O only. Needs Node 24 and ffmpeg.
import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
import {resolve} from 'node:path'
import {Worker as Thread} from 'node:worker_threads'
import {resolveObjectURL} from 'node:buffer'
import {record} from '../src/audio.js'
import {add,makeSession} from '../src/core.js'
import {lessonAudioPath} from '../src/voice.js'
import assert from 'node:assert/strict'
import vm from 'node:vm'
globalThis.window=globalThis
const bg=[]
class Worker extends EventTarget{
 constructor(url){
  super()
  this.thread=new Thread("const {parentPort,workerData}=require('node:worker_threads');globalThis.self=globalThis;globalThis.location={href:'blob:http://localhost/worker'};globalThis.addEventListener=(_,cb)=>parentPort.on('message',data=>cb({data}));globalThis.postMessage=data=>parentPort.postMessage(data);globalThis.close=()=>process.exit(0);workerData.text().then(text=>eval(text));",{eval:true,workerData:resolveObjectURL(url)})
  this.thread.on('message',data=>this.dispatchEvent(new MessageEvent('message',{data})))
  this.thread.on('error',e=>{console.error(e.message);process.exit(1)})
  bg.push(this.thread)
 }
 postMessage(d){this.thread.postMessage(d)}
 terminate(){this.thread.terminate()}
}
globalThis.Worker=Worker
const net=globalThis.fetch
globalThis.fetch=url=>url.startsWith('./speech/')?Promise.resolve(new Response(fs.readFileSync('dist/'+url))):net(url)
vm.runInThisContext(fs.readFileSync('dist/speech/engine.js','utf8'))
let capture
globalThis.AudioContext=class{
 constructor(){this.sampleRate=16000;this.state='running'}
 resume(){} async close(){this.state='closed'}
 createMediaStreamSource(){return {connect(){},disconnect(){}}}
 createScriptProcessor(){return capture={connect(){},disconnect(){}}}
}
navigator.mediaDevices={getUserMedia:async()=>({getTracks:()=>[],getAudioTracks:()=>[{}]})}
const missed=[]
try{
 for(const gender of ['female','male'])for(const [sample,expected] of [['supermarket',['超市','水果']],['university',['北京大学','中文']],['station',['火车站']],['park',['公园']],['friends',['朋友']],['cafe',['咖啡']],['silence',[]]]){
  if(gender==='male'&&sample==='silence')continue
  const words=[],session=makeSession('practice',sample)
  const raw=sample==='silence'?null:execFileSync('ffmpeg',['-loglevel','error','-i',resolve(process.env.KEYFLOW_AUDIO_ROOT||'dist',lessonAudioPath(sample,gender)),'-ar','16000','-ac','1','-f','f32le','-'])
  const buf=raw?new Float32Array(raw.buffer,raw.byteOffset,raw.byteLength/4):new Float32Array(48000)
  const stop=await record({line:text=>{console.log(text);words.push(...add(session,text).map(w=>w.zh))},error:e=>{throw e},status(){},cancelled:()=>false,level(){},cleanup(){}})
  for(let i=0;i<buf.length;i+=2048)capture.onaudioprocess({inputBuffer:{getChannelData:()=>buf.subarray(i,i+2048)}})
  await stop()
  console.log(gender,sample,words)
  for(const w of expected)if(!words.includes(w))missed.push([gender,sample,w])
  if(!expected.length)assert.equal(words.length,0)
 }
 assert.deepEqual(missed,[], 'Missing expected lesson words: '+JSON.stringify(missed))
}finally{for(const worker of bg)worker.terminate()}
