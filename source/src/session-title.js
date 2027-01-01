// Adapt only KeyFlow's old built-in labels at their display boundary.
// Never rewrite localStorage, imported filenames, or text explicitly named by a user.
const localTime=ms=>new Date(ms).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})
export const recordingTitle=ms=>'Запись в '+localTime(ms)
export const textTitle=text=>'Текст: '+text.replace(/\s+/gu,'').slice(0,12)
function legacyRecording(s,name){
 const prefix='Запись \u00b7 '
 if(!Number.isFinite(s.time)||!name.startsWith(prefix))return false
 const clock=name.slice(prefix.length)
 if(clock===localTime(s.time))return true
 // A saved calendar date and HH:MM can be in the original time zone.
 // Only accept the old format when that pair fits the actual timestamp.
 if(!/^\d{4}-\d{2}-\d{2}$/.test(s.date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(clock))return false
 const offset=Date.parse(s.date+'T'+clock+'Z')/60000-Math.floor(s.time/60000)
 return offset>=-12*60&&offset<=14*60&&offset%15===0
}
export function sessionTitle(s){
 if(!s)return ''
 const name=s.name??''
 if(s.customTitle||typeof name!=='string')return String(name)
 if(s.type==='mic'&&legacyRecording(s,name))return recordingTitle(s.time)
 const prefix='Текст \u00b7 '
 if(s.type==='text'&&name.startsWith(prefix)){
   const snippet=name.slice(prefix.length),compact=snippet.replace(/[。！!？?\n]+/gu,'')
   if(snippet.length<=12&&/\p{Script=Han}/u.test(compact)&&
      Array.isArray(s.phrases)&&s.phrases.join('').startsWith(compact))return textTitle(snippet)
 }
 return name
}

export function sessionDateLabel(s){
 const includesTime=s.type==='mic'&&!s.customTitle&&/^Запись в \d{2}:\d{2}$/.test(sessionTitle(s))
 const options={day:'numeric',month:'short',...(includesTime?{}:{hour:'2-digit',minute:'2-digit'})}
 return new Date(s.time).toLocaleString('ru-RU',options)
}
