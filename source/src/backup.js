import {avatarSource} from './avatar.js'
import {syncLearning} from './review.js'
export const maxBackupBytes=12*1024*1024
const bad='Файл повреждён или создан в другом формате. Выберите резервную копию KeyFlow.'
const check=ok=>{if(!ok)throw new Error(bad)}
const record=v=>{check(v&&typeof v==='object'&&!Array.isArray(v));return v}
const str=(v,max=1000)=>{check(typeof v==='string'&&v.length<=max);return v}
const bool=v=>{check(typeof v==='boolean');return v}
const list=(v,fn)=>{check(Array.isArray(v));return v.map(x=>fn(x))}
const choice=(v,values)=>{check(values.includes(v));return v}
function date(v){
 check(/^\d{4}-\d{2}-\d{2}$/.test(str(v,10)))
 const d=new Date(v+'T00:00:00Z')
 check(Number.isFinite(+d)&&d.toISOString().slice(0,10)===v)
 return v
}
const stamp=v=>{check(Number.isSafeInteger(v)&&v>=0&&v<253402300800000);return v}
function unique(v,seen){
 check(/^[A-Za-z0-9_-]+$/.test(str(v,128))&&!seen.has(v))
 seen.add(v);return v
}
export function makeBackup(data,avatar,engine){
 const {name,pinyin,reduceMotion,skip,voiceGender,activity,sessions}=data
 return JSON.stringify({format:'KeyFlow',version:1,createdAt:Date.now(),profile:{name,pinyin,reduceMotion,skip,voiceGender,avatar,engine},sessions,activity})
}
export function readBackup(source){
 if(typeof source!=='string'||source.length>maxBackupBytes)throw new Error(bad)
 let backup
 try{backup=record(JSON.parse(source))}catch{throw new Error(bad)}
 check(backup.format==='KeyFlow')
 if(backup.version!==1)throw new Error('Эта версия копии не поддерживается. Обновите KeyFlow и повторите попытку.')
 // Whitelist primitive fields, including every value used in a route or a button attribute.
 const p=record(backup.profile),ids=new Set(),words=new Set()
 check(p.avatar==='female'||p.avatar==='male'||(typeof p.avatar==='string'&&avatarSource(p.avatar)===p.avatar))
 const profile={avatar:p.avatar,name:str(p.name),pinyin:bool(p.pinyin),reduceMotion:bool(p.reduceMotion),
   voiceGender:choice(p.voiceGender,['male','female']),engine:choice(p.engine,['zipformer','vosk']),skip:list(p.skip,x=>str(x,5000))}
 function word(item){
  const w=record(item)
  check(/^\p{Script=Han}+$/u.test(str(w.zh,80)))
  check(Number.isSafeInteger(w.num)&&w.num>0)
  const out={id:unique(w.id,words),zh:w.zh,ru:str(w.ru),py:str(w.py),num:w.num,marked:bool(w.marked),known:bool(w.known)}
  if(w.context!=null)out.context=str(w.context,5000)
  if(w.edited!=null)out.edited=bool(w.edited)
  if(w.review!=null){
   const r=record(w.review)
   check(Number.isInteger(r.level)&&r.level>=0&&r.level<=6)
   out.review={at:stamp(r.at),due:date(r.due),level:r.level}
  }
  return out
 }
 function session(item){
  const s=record(item)
  check(Number.isFinite(s.duration)&&s.duration>=0&&s.duration<1e9)
  const out={id:unique(s.id,ids),name:str(s.name,4096),type:choice(s.type,['mic','text','file','day','manual','practice']),
   time:stamp(s.time),date:date(s.date),duration:s.duration,phrases:list(s.phrases,x=>str(x,100000)),words:list(s.words,word)}
  if(s.customTitle!=null)out.customTitle=bool(s.customTitle)
  return out
 }
 return {profile,createdAt:stamp(backup.createdAt),sessions:list(backup.sessions,session),activity:list(backup.activity,date)}
}
// Never overwrite a local name, translation, or existing phrase. A duplicate
// session can contribute new words and newer review results without cloning it.
export function mergeBackup(current,backup,restoreProfile=false){
 const data=structuredClone(current)
 const {avatar,engine,...prefs}=backup.profile
 if(restoreProfile)Object.assign(data,prefs)
 const byId=new Map(data.sessions.map(s=>[s.id,s]))
 const termIds=new Map(data.sessions.flatMap(s=>s.words.map(w=>[w.id,s.id])))
 let sessions=0,words=0,updated=0
 for(const s of backup.sessions){
  let target=byId.get(s.id)
  if(!target){
   target={...s,words:[]};data.sessions.push(target);byId.set(s.id,target);sessions++
  }else if(target.type!==s.type)throw new Error('В копии обнаружены несовместимые сессии.')
  const terms=new Map(target.words.map(w=>[w.zh,w]))
  for(const w of s.words){
   const old=terms.get(w.zh)
   if(old){
    if(w.review&&(!old.review||w.review.at>old.review.at)){old.review={...w.review};updated++}
    continue
   }
   if(termIds.has(w.id)){
    if(termIds.get(w.id)===target.id)continue // this card was renamed locally
    throw new Error('Не удалось однозначно определить сессию для карточки.')
   }
   const copy=structuredClone(w)
   target.words.push(copy);terms.set(copy.zh,copy);termIds.set(copy.id,target.id);words++
  }
 }
 data.activity=[...new Set([...data.activity,...backup.activity])].sort()
 if(sessions)data.sessions.sort((a,b)=>b.time-a.time)
 syncLearning(data.sessions.flatMap(s=>s.words))
 return {data,sessions,words,updated,...(restoreProfile?{avatar,engine}:{})}
}
// Storage.setItem is atomic per key. Write the main record last, roll back
// earlier settings if the browser reports a full or unavailable store.
export function commitRestore(storage,values){
 const undo=[]
 try{
  for(const [key,value] of Object.entries(values)){
   const old=storage.getItem(key)
   if(old===value)continue
   storage.setItem(key,value)
   undo.push([key,old])
  }
 }catch(error){
  for(const [key,value] of undo.reverse()){
   if(value===null)storage.removeItem(key)
   else storage.setItem(key,value)
  }
  throw error
 }
}
