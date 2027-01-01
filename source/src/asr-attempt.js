// A file is replayed from the beginning. Keep the saved partial session untouched
// until its replacement finishes; a paused microphone instead resumes in place.
export function retryState(s){return !s||!['practice','file'].includes(s.type)?s:{...s,phrases:[],words:[],duration:0}}
export function completeReplay(list,s){const i=list.findIndex(x=>x.id===s.id);if(i<0){list.unshift(s);return}
 const previous=new Map(list[i].words.map(w=>[w.zh,w]));for(const word of s.words){const old=previous.get(word.zh);if(old){word.id=old.id;word.known=old.known;word.marked=old.marked}}
 list[i]=s
}
