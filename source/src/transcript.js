import {add,gloss,spell,splitText,uid} from './core.js'

// The five highlighted keywords are a selection. Every word in the source
// stays accessible, including stop words and words with no dictionary entry.
export function transcriptTokens(text){
 const result=[]
 for(const m of text.matchAll(/\p{Script=Han}+|[^\p{Script=Han}]+/gu)){
  const [block]=m
  if(!/\p{Script=Han}/u.test(block)){result.push({text:block,word:false});continue}
  for(const part of splitText(block))result.push({text:part,word:true})
 }
 return result
}
export function saveToken(session,zh){
 if(!/^\p{Script=Han}{1,40}$/u.test(zh))return null
 const old=session.words.find(w=>w.zh===zh)
 if(old)return old
 const context=session.phrases.find(p=>p.includes(zh))
 if(!context)return null
 const w={id:uid(),zh,py:spell(zh),ru:gloss(zh),context:context.slice(0,500),num:1,known:false,marked:false}
 session.words.unshift(w)
 return w
}

// Analyse sentences separately for keyword selection. Keep the original text
// intact for tap-to-translate, copying and transferring between devices.
export function addText(session,text,skip){
 const start=session.phrases.length
 for(const part of text.split(/[。！!？?\n]+/))add(session,part,skip)
 session.phrases.splice(start,session.phrases.length-start,text)
}
