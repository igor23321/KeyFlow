import {pinyin} from 'pinyin-pro'
// Fixed recordings wherever possible. Out-of-bank text is handled locally;
// neither a neural model nor an online speech service is fetched on demand.
const normalizeGender=value=>value==='male'?'male':'female'
export const withVoicePreference=record=>({...record,voiceGender:normalizeGender(record?.voiceGender)})
export const lessonAudioPath=(id,gender)=>'./examples/'+normalizeGender(gender)+'/'+encodeURIComponent(id)+'.wav'
export function normalizeVoiceText(value){
 const text=String(value??'').normalize('NFKC').trim().replace(/[\p{Cf}\uFE00-\uFE0F\u{E0100}-\u{E01EF}]/gu,'')
 // Do not discard numbers, Latin text or other scripts: that could change a
 // custom name/phrase into an entirely unrelated recorded word.
 return text.replace(/[\s\p{P}]/gu,'')
}
export const voiceActionId=text=>'word:'+normalizeVoiceText(text)
const getRecording=(bank,key)=>Object.hasOwn(bank,key)&&typeof bank[key]==='string'&&bank[key]?bank[key]:null
export function recordedParts(bank,text){
 const chars=Array.from(text)
 if(!chars.length||chars.length>60||!/^[\p{Script=Han}]+$/u.test(text))return null
 const best=new Array(chars.length+1);best[chars.length]=[]
 const max=Math.min(chars.length,Math.max(1,...Object.keys(bank).map(key=>Array.from(key).length)))
 // Find a complete segmentation with as few recorded clips as possible.
 // Never speak only the known half of a custom word.
 for(let i=chars.length-1;i>=0;i--){
   for(let j=Math.min(chars.length,i+max);j>i;j--){
     const key=chars.slice(i,j).join('')
     // An isolated reading of a polyphonic character cannot safely stand in
     // for that character within an unknown word or phrase.
     if(j===i+1){
       const readings=pinyin(key,{multiple:true,type:'array'})
       if(readings.length!==1||/\p{Script=Han}/u.test(readings[0]))continue
     }
     const part=getRecording(bank,key)
     if(part&&best[j]&&(!best[i]||best[i].length>best[j].length+1))best[i]=[part,...best[j]]
   }
 }
 return best[0]||null
}
const sourceOf=base64=>'data:audio/mpeg;base64,'+base64

async function joinRecordings(parts,{signal}={}){
 const AC=globalThis.AudioContext||globalThis.webkitAudioContext
 if(!AC)throw new Error('В этом браузере нельзя объединить записи.')
 const ctx=new AC()
 try{
   const pieces=[]
   for(const base64 of parts){
     if(signal?.aborted)throw new DOMException('Отменено','AbortError')
     const bytes=Uint8Array.from(atob(base64),char=>char.charCodeAt(0))
     const data=(await ctx.decodeAudioData(bytes.buffer)).getChannelData(0)
     // Remove edge padding without chopping quiet initial/final phonemes.
     const threshold=.006,margin=Math.round(ctx.sampleRate*.045)
     let start=0,end=data.length
     while(start<end&&Math.abs(data[start])<threshold)start++
     while(end>start&&Math.abs(data[end-1])<threshold)end--
     if(end<=start)throw new Error('Не удалось прочитать фрагмент.')
     pieces.push(data.slice(Math.max(0,start-margin),Math.min(data.length,end+margin)))
   }
   const size=pieces.reduce((n,p)=>n+p.length,0)
   if(!size||size>ctx.sampleRate*90)throw new Error('Длинную фразу лучше разделить на слова.')
   const buffer=new ArrayBuffer(44+size*2),view=new DataView(buffer)
   const ascii=(offset,str)=>Array.from(str,(c,i)=>view.setUint8(offset+i,c.charCodeAt(0)))
   ascii(0,'RIFF');view.setUint32(4,36+size*2,true);ascii(8,'WAVEfmt ')
   view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true)
   view.setUint32(24,ctx.sampleRate,true);view.setUint32(28,ctx.sampleRate*2,true)
   view.setUint16(32,2,true);view.setUint16(34,16,true);ascii(36,'data');view.setUint32(40,size*2,true)
   let offset=44
   for(const piece of pieces)for(const sample of piece){view.setInt16(offset,Math.max(-32768,Math.min(32767,Math.round(sample*32767))),true);offset+=2}
   return new Blob([buffer],{type:'audio/wav'})
 }finally{await ctx.close().catch(()=>{})}
}

// Enumerate only installed, local-service Mandarin voices. Never request a
// language pack or allow synthesis of private text by a remote voice.
export function availableLocalVoice(text,gender,{signal,onEnded,onError,onNotice,synth=globalThis.speechSynthesis,Utterance=globalThis.SpeechSynthesisUtterance}={}){
 if(!Utterance||!synth?.getVoices||signal?.aborted)return false
 const isMandarin=value=>{
   const lang=String(value||'').replaceAll('_','-')
   return /^(?:zh(?:-(?:CN|TW|SG|Hans|Hant))?(?:-(?:CN|TW|SG))?|cmn(?:-(?:CN|TW|SG|Hans|Hant))?(?:-(?:CN|TW|SG))?)$/i.test(lang)
 }
 const voices=synth.getVoices().filter(v=>v.localService===true&&isMandarin(v.lang))
 if(!voices.length)return false
 const male=/\b(male|kang-kang|kangkang|yunxi|yunyang|yunhao|yunfeng|li-mu|limu)\b/i
 const female=/\b(female|huihui|hui-hui|ting-ting|tingting|xiaoxiao|xiaoyi|hanhan|yaoyao|yu-shu|yushu)\b/i
 const matches=v=>(gender==='male'?male:female).test(v.name||'')
 const mainland=v=>/^(?:zh[-_](CN|Hans)|cmn)/i.test(v.lang)
 const voice=voices.find(v=>matches(v)&&mainland(v))||voices.find(matches)||voices.find(mainland)||voices[0]
 const utterance=new Utterance(text);utterance.voice=voice;utterance.lang=voice.lang
 utterance.onend=()=>{if(!signal?.aborted)onEnded?.()}
 utterance.onerror=()=>{if(!signal?.aborted)onError?.(new Error('Голос устройства недоступен. Готовой записи для этого слова пока нет.'))}
 const cancel=()=>{utterance.onend=null;utterance.onerror=null;synth.cancel()}
 signal?.addEventListener('abort',cancel,{once:true})
 onNotice?.(matches(voice)?'Резервная озвучка: голос устройства.':'Резервная озвучка: голос устройства может отличаться от выбранного.')
 synth.speak(utterance)
 return true
}

export function createVoicePlayback({
 gender:initialGender='female',fetchBank=path=>fetch(path),createAudio=src=>new Audio(src),
 compose=joinRecordings,localVoice=availableLocalVoice,makeUrl=blob=>URL.createObjectURL(blob),revokeUrl=url=>URL.revokeObjectURL(url),
 onState=()=>{},onError=()=>{},onNotice=()=>{}
}={}){
 let gender=normalizeGender(initialGender),active=null
 const banks=new Map(),readyBanks=new Map(),composites=new Map()
 const remember=(key,value)=>{
   composites.set(key,value)
   let bytes=0
   for(const v of composites.values())bytes+=v.size||0
   while(composites.size>1&&(composites.size>8||bytes>8*1024*1024)){
     const oldest=composites.keys().next().value
     bytes-=composites.get(oldest).size||0;composites.delete(oldest)
   }
 }
 const stop=()=>{
   if(!active)return
   const request=active;active=null
   request.controller.abort()
   if(request.audio){
     request.audio.onended=null;request.audio.onerror=null
     request.audio.pause()
   }
   if(request.ownedUrl)revokeUrl(request.ownedUrl)
   onState('')
 }
 const start=id=>{
   const same=id===active?.id
   stop()
   if(same)return null
   const request={id,gender,controller:new AbortController()}
   active=request;onState(id)
   return request
 }
 const fail=(request,error)=>{
   if(active!==request)return
   stop()
   if(error?.name!=='AbortError')onError(error)
 }
 const output=async(request,src)=>{
   if(active!==request)return
   if(typeof src!=='string')src=request.ownedUrl=makeUrl(src)
   const audio=request.audio=createAudio(src)
   audio.onended=()=>{if(active===request)stop()}
   audio.onerror=()=>fail(request,new Error('Не удалось воспроизвести запись. Проверьте подключение и попробуйте ещё раз.'))
   await audio.play()
 }
 const bankFor=g=>{
   if(!banks.has(g)){
     const task=Promise.resolve().then(async()=>{
       const response=await fetchBank('./voice-'+g+'.json')
       if(!response.ok)throw new Error('Записи пока недоступны.')
       const bank=await response.json()
       if(!bank||typeof bank!=='object'||Array.isArray(bank))throw new Error('Не удалось загрузить записи.')
       const index=Object.create(null)
       for(const [key,value] of Object.entries(bank))if(typeof value==='string'&&value){
         const normalized=normalizeVoiceText(key)
         if(normalized&&(!Object.hasOwn(index,normalized)||key===normalized))index[normalized]=value
       }
       readyBanks.set(g,index);return index
     }).catch(error=>{banks.delete(g);throw error})
     banks.set(g,task)
   }
   return banks.get(g)
 }
 const fallback=(request,text)=>{
   if(active!==request)return
   return localVoice(text,request.gender,{
     signal:request.controller.signal,onEnded:()=>{if(active===request)stop()},
     onError:error=>fail(request,error),onNotice
   })
 }
 return {
   get currentId(){return active?.id||''},
   get gender(){return gender},
   setGender(value){const next=normalizeGender(value);if(next!==gender){stop();gender=next}},
   // Loading prepared recordings is inexpensive and gives iOS a synchronous
   // path on the first click after app startup.
   preload(){bankFor(gender).catch(()=>{})},
   stop,
   async lesson(id,actionId=id){
     const request=start(actionId);if(!request)return
     try{await output(request,lessonAudioPath(id,request.gender))}
     catch(error){fail(request,error)}
   },
   async word(value){
     const raw=String(value??'').trim(),text=normalizeVoiceText(raw);if(!text)return
     const request=start(voiceActionId(text));if(!request)return
     try{
       const key=request.gender+':'+text
       if(composites.has(key)){
         onNotice('Произношение по частям: тоны в сочетании могут отличаться.');await output(request,composites.get(key));return
       }
       let bank
       try{bank=readyBanks.get(request.gender)||await bankFor(request.gender)}catch{
         if(active===request&&!fallback(request,raw))throw new Error('Записи недоступны. Подключитесь к интернету и попробуйте ещё раз.')
         return
       }
       if(active!==request)return
       const recorded=getRecording(bank,text)
       if(recorded){await output(request,sourceOf(recorded));return}
       if(fallback(request,raw))return
       const parts=recordedParts(bank,text)
       if(parts){
         let blob
         try{blob=await compose(parts,{signal:request.controller.signal})}catch{}
         if(active!==request)return
         if(blob){
           remember(key,blob);onNotice('Произношение по частям: тоны в сочетании могут отличаться.');await output(request,blob);return
         }
       }
       throw new Error('Готовой записи для этого слова пока нет, а китайский голос недоступен на устройстве.')
     }catch(error){fail(request,error)}
   }
 }
}
