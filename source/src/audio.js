import {preference,loadZip} from './zip-asr.js'
// The audio and recognizer never leave this browser.
const chunks=['00','01','02','03','04','05']
const size=43897718, sr=16000
let model,loading,update=()=>{}
function script(){
  if(window.Vosk)return Promise.resolve()
  return new Promise((ok,no)=>{
    const el=document.createElement('script')
    el.src='./speech/engine.js'
    el.onload=()=>window.Vosk?ok():no(new Error('Ошибка модуля распознавания. Обновите страницу.'))
    el.onerror=()=>{el.remove();no(new Error('Не удалось загрузить распознавание. Проверьте подключение.'))}
    document.head.append(el)
  })
}
async function load(){
  update('Загружаю распознавание',0)
  await script()
  let done=0
  const files=[]
  // Download with two concurrent requests. The service worker retains each completed part.
  let index=0
  const next=async()=>{
    while(index<chunks.length){
      const i=index++
      const r=await fetch('./speech/cn-'+chunks[i])
      if(!r.ok)throw new Error('Для первой загрузки модели нужен интернет.')
      const buf=await r.blob()
      if(buf.size!==(i===5?3897718:8000000))throw new Error('Модель загрузилась не полностью. Повторите попытку.')
      files[i]=buf
      done+=buf.size
      update('Загружаю модель',Math.round(done/size*94))
    }
  }
  await Promise.all([next(),next()])
  update('Подготавливаю модель',96)
  const blob=new Blob(files,{type:'application/gzip'})
  return await new Promise((ok,no)=>{
    const m=new window.Vosk.Model(blob,-1)
    const fail=()=>{
      clearTimeout(timer)
      m.worker.terminate()
      no(new Error('Не удалось запустить модель. Закройте лишние вкладки и повторите.'))
    }
    const timer=setTimeout(fail,90000)
    m.worker.addEventListener('error',fail,{once:true})
    m.on('error',fail)
    m.on('load',event=>{
      if(!event.result)return fail()
      clearTimeout(timer)
      m.worker.removeEventListener('error',fail)
      m.worker.addEventListener('error',()=>{model=null;loading=null})
      ok(m)
    })
  })
}
export async function prepare(cb,cancelled=()=>false){
  if(preference()==='zipformer'){
    if(model){try{if(model.terminate)model.terminate();else model.worker?.terminate()}catch{}model=null}
    return loadZip(cb,cancelled)
  }
  update=cb
  if(model?.ready)return model
  if(!loading)loading=load().then(x=>model=x).finally(()=>{loading=null})
  return loading
}
export function ready(){return Boolean(model?.ready)}
function recognizer(m,events){
  if(m.kind==='zipformer')return m.open(events)
  const r=new m.KaldiRecognizer(sr)
  r.setWords(true)
  let ended=false,finish,fail,watch,backlog=0
  const event=msg=>{
    if(ended)return
    backlog=Math.max(0,backlog-1)
    if(msg.result?.text)events.line(msg.result.text)
    if(!msg.result?.text&&!msg.completed)events.partial?.(msg.result?.partial||'')
    if(msg.completed){clearTimeout(watch);finish?.()}
  }
  r.on('partialresult',event)
  r.on('result',event)
  r.on('error',()=>{const err=new Error('Не удалось обработать запись. Повторите попытку.');if(fail)fail(err);else events.error(err)})
  return {
    feed(buf){if(!ended){backlog++;r.acceptWaveformFloat(buf,sr)}},
    queued:()=>backlog,
    finish:()=>new Promise((res,rej)=>{
      finish=res;fail=rej
      watch=setTimeout(()=>rej(new Error('Распознавание заняло слишком много времени.')),60000)
      r.retrieveFinalResult()
    }),
    release(){if(ended)return;ended=true;clearTimeout(watch);r.remove()}
  }
}
export async function decode(file,events){
  if(file.size>64*1024*1024)throw new Error('Выберите файл меньше 64 МБ.')
  if(!file.size)throw new Error('Этот файл пуст.')
  events.status('Читаю аудиофайл')
  let buffer
  try{
    const audio=new OfflineAudioContext(1,1,sr)
    buffer=await audio.decodeAudioData(await file.arrayBuffer())
  }catch{throw new Error('Не удалось открыть аудио. Попробуйте WAV, MP3 или M4A.')}
  if(buffer.duration>600)throw new Error('Разделите запись на отрывки до 10 минут.')
  if(events.cancelled())return
  const buf=buffer.getChannelData(0)
  if(!buf.some(x=>Math.abs(x)>0.003))return
  const m=await prepare(events.status,events.cancelled)
  if(events.cancelled())return
  const r=recognizer(m,events)
  events.cleanup?.(()=>r.release())
  try{
    for(let i=0;i<buf.length;i+=sr*2){
      const since=Date.now()
      while(r.queued()>=3&&!events.cancelled()){
        if(Date.now()-since>60000)throw new Error('Аудио не удалось обработать.')
        await new Promise(res=>setTimeout(res,45))
      }
      if(events.cancelled())return
      events.status('Распознаю речь',Math.round(i/buf.length*100))
      r.feed(buf.subarray(i,i+sr*2))
    }
    await r.finish()
    return buffer.duration
  }finally{r.release()}
}
function resample(data,rate){
  if(rate===sr)return data
  const ratio=rate/sr,out=new Float32Array(Math.round(data.length/ratio))
  for(let i=0;i<out.length;i++){
    const a=Math.round(i*ratio),b=Math.min(data.length,Math.round((i+1)*ratio))
    for(let j=a;j<b;j++)out[i]+=data[j]/(b-a)
  }
  return out
}
export async function record(events){
  if(!navigator.mediaDevices?.getUserMedia)throw new Error('Микрофон недоступен. Откройте сайт через HTTPS в Chrome или Safari.')
  let ctx,stream,source,proc,rec,playing=false,disposed=false,samples=0
  try{ctx=new AudioContext({sampleRate:sr})}catch{ctx=new AudioContext()}
  const closeInput=()=>{
    playing=false
    proc?.disconnect();source?.disconnect()
    stream?.getTracks().forEach(t=>t.stop())
    if(ctx.state!=='closed')ctx.close().catch(()=>{})
  }
  const dispose=()=>{if(disposed)return;disposed=true;closeInput();rec?.release()}
  events.cleanup(dispose)
  try{
    await ctx.resume()
    if(events.cancelled())return dispose()
    const m=await prepare(events.status,events.cancelled)
    if(events.cancelled())return dispose()
    events.status('Разрешите доступ к микрофону')
    stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,noiseSuppression:true,echoCancellation:true,autoGainControl:true}})
    if(events.cancelled()){stream.getTracks().forEach(t=>t.stop());return dispose()}
    if(ctx.state!=='running')await ctx.resume()
    rec=recognizer(m,events)
    source=ctx.createMediaStreamSource(stream)
    function process(raw){
      if(!playing)return
      const data=resample(raw,ctx.sampleRate)
      let energy=0
      for(const x of data)energy+=x*x
      samples+=data.length
      events.level(Math.min(1,Math.sqrt(energy/data.length)*8),samples/sr)
      rec.feed(data)
    }
    if(ctx.audioWorklet){
      try{
        await ctx.audioWorklet.addModule('./capture.js')
        proc=new AudioWorkletNode(ctx,'keyflow-capture')
        proc.port.onmessage=e=>process(e.data)
      }catch{}
    }
    if(!proc){
      proc=ctx.createScriptProcessor(2048,1,1)
      proc.onaudioprocess=e=>process(e.inputBuffer.getChannelData(0))
    }
    if(events.cancelled())return dispose()
    stream.getAudioTracks()[0].onended=()=>{if(playing)events.interrupted()}
    playing=true
    source.connect(proc)
    proc.connect(ctx.destination)
    return async function stop(){
      closeInput()
      try{await rec.finish();return samples/sr}
      finally{dispose()}
    }
  }catch(e){dispose();throw e}
}
