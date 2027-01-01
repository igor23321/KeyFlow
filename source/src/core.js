import {sessionTitle} from './session-title.js'
import {pinyin} from 'pinyin-pro'
import {dictionary,stop} from './words.js'
import lexicon from './lexicon.json' with {type:'json'}

// Keep the learning bank separate. Looking up a gloss must not change token boundaries.
export const gloss=zh=>Object.hasOwn(dictionary,zh)?dictionary[zh]:Object.hasOwn(lexicon,zh)?lexicon[zh]:''
export const definition=w=>w.ru||(!w.edited?gloss(w.zh):'')
export const spell=zh=>pinyin(zh,{toneSandhi:false})
export const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2)
export const dateKey=(date=new Date())=>new Date(+date-date.getTimezoneOffset()*60000).toISOString().slice(0,10)
const chunker=Intl.Segmenter?new Intl.Segmenter('zh-CN',{granularity:'word'}):null
// Longest matching indexed compound, bounded work per character. Avoid
// swallowing a verb and an object that should be separate keyword cards.
const compounds=new Set([...Object.keys(dictionary),...Object.keys(lexicon)].filter(t=>
 t.length>=3&&t.length<=10&&!['早上好','买东西','去过','喝咖啡','我想去','一起去玩','看电影','说中文'].includes(t)))
const maxCompound=10
function termAt(text,start,min){
 for(let length=Math.min(maxCompound,text.length-start);length>=min;length--){
  const word=text.slice(start,start+length)
  if(length>=3?compounds.has(word):gloss(word))return word
 }
}
function joinRecognizedCompounds(text){
  // Vosk may segment a dictionary term into adjacent tokens (e.g. 北京 大学).
  // Match whole neighboring tokens; keep punctuation and unrelated terms intact.
  return text.replace(/\p{Script=Han}+(?:[ \t]+\p{Script=Han}+)+/gu,run=>{
    const tokens=run.split(/[ \t]+/),output=[]
    for(let i=0;i<tokens.length;){
      let term=tokens[i],end=i+1
      for(let j=i+1;j<tokens.length&&term.length<maxCompound;j++){
        term+=tokens[j]
        if(compounds.has(term))end=j+1
      }
      output.push(tokens.slice(i,end).join(''));i=end
    }
    return output.join(' ')
  })
}
export function splitText(text){
  const words=[]
  for(const block of text.match(/\p{Script=Han}+/gu)||[]){
    let i=0,from=0
    function flush(end){
      const str=block.slice(from,end)
      if(!str)return
      if(gloss(str)){words.push(str);return}
      if(chunker){for(const x of chunker.segment(str)){
          if(/^[我你他她它][想爱要会去在是有能]$/.test(x.segment))words.push(...x.segment)
          else words.push(x.segment)
        }}
      else for(let j=0;j<str.length;){
        const word=termAt(str,j,2)||String.fromCodePoint(str.codePointAt(j))
        words.push(word);j+=word.length
      }
    }
    while(i<block.length){
      const compound=termAt(block,i,3)
      if(!compound){i++;continue}
      flush(i);words.push(compound);i+=compound.length;from=i
    }
    flush(i)
  }
  return words
}
export function extract(text,skip=stop){
  const ignored=new Set(skip), counts=new Map()
  const terms=splitText(text)
  for(const [i,word] of terms.entries()){
    const next=terms[i+1]
    if(word.length>=2&&next?.length>word.length&&next.startsWith(word))continue
    if(ignored.has(word)||word.length>40)continue
    counts.set(word,(counts.get(word)||0)+1)
  }
  const sorted=[...counts].sort(([a,f],[b,g])=>g-f||Math.min(b.length,3)-Math.min(a.length,3))
  const best=new Set(sorted.slice(0,5).map(([zh])=>zh))
  return [...counts].filter(([zh])=>best.has(zh)).map(([zh,num])=>({zh,num,py:spell(zh),ru:gloss(zh)}))
}
export function makeSession(type,name){
  return {id:uid(),date:dateKey(),time:Date.now(),type,name,phrases:[],words:[],duration:0}
}
export function add(session,text,skip=stop){
  if(!/\p{Script=Han}/u.test(text))return []
  const line=text.trim().replace(/\s+/g,'')
  session.phrases.push(line)
  const output=[]
  const tokens=['mic','file','practice'].includes(session.type)?joinRecognizedCompounds(text):text
  for(const item of extract(tokens,skip)){
    let w=session.words.find(w=>w.zh===item.zh)
    if(w)w.num+=item.num
    else{
      w={...item,id:uid(),context:line.slice(0,500),marked:false,known:false}
      session.words.push(w)
    }
    output.push(w)
  }
  return output
}
export function dump(sessions,anki=false){
  const clean=x=>String(x).replace(/\s+/g,' ').trim().replace(/^[=+@-]/,"'$&")
  const quote=x=>'"'+clean(x).replaceAll('"','""')+'"'
  const out=anki?[]:['\ufeffСлово,Пиньинь,Перевод,Дата,Сессия']
  for(const s of sessions) for(const w of s.words){
    out.push(anki?[clean(w.zh),[clean(w.py),clean(definition(w))].filter(Boolean).join(' — ')].join('\t'):[w.zh,w.py,definition(w),s.date,sessionTitle(s)].map(quote).join(','))
  }
  return out.join('\r\n')
}
