import {dictionary} from './words.js'

export const perDay=5
const terms=Object.keys(dictionary)
// Mix adjacent topics once, identically on every device. The shipped
// vocabulary is checked against both recording banks in the release tests.
let seed=20261109
for(let i=terms.length-1;i>0;i--){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0
  const j=Math.floor(seed/4294967296*(i+1))
  ;[terms[i],terms[j]]=[terms[j],terms[i]]
}
const mod=(n,size)=>((n%size)+size)%size
export function dailyWords(local=new Date()){
  // The day ordinal comes from local calendar fields, not elapsed local hours.
  const day=Date.UTC(local.getFullYear(),local.getMonth(),local.getDate())/86400000
  const start=day*perDay
  const turn=Math.floor(start/terms.length)
  return Array.from({length:perDay},(_,slot)=>terms[mod(start+mod(slot+turn,perDay),terms.length)])
}
export function untilTomorrow(now=new Date()){
  const midnight=new Date(now)
  midnight.setHours(24,0,0,0)
  return +midnight-+now
}
