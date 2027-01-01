import test from 'node:test'
import assert from 'node:assert/strict'
import {withVoicePreference,lessonAudioPath,createVoicePlayback,availableLocalVoice,recordedParts,normalizeVoiceText} from '../src/voice.js'

const ok = value=>({ok:true,json:async()=>value})
const defer=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject}}
const tick=()=>new Promise(resolve=>setTimeout(resolve,0))
function harness(overrides={}){
 const audios=[],states=[],errors=[],fetches=[],generated=[],progress=[],revoked=[]
 let id=0
 const deps={fetchBank:async path=>{fetches.push(path);return ok({'你好':path.includes('female')?'ZjE=':'bTE='})},
   createAudio:src=>{const audio={src,pause(){this.paused=true},play:async()=>{audio.played=true}};audios.push(audio);return audio},
   generate:async(text,gender)=>{generated.push([text,gender]);return new Blob(['wav'])},
   makeUrl:()=> 'blob:voice-'+(++id),revokeUrl:url=>revoked.push(url),
   onState:id=>states.push(id),onError:error=>errors.push(error),onProgress:p=>progress.push(p),
   ...overrides}
 const player=createVoicePlayback(deps)
 return {player,audios,states,errors,fetches,generated,progress,revoked}
}

test('migration adds a safe default without erasing any existing or future fields',()=>{
 const old={name:'Маша',sessions:[{id:'one'}],skip:['我'],reduceMotion:true,other:{value:429}}
 assert.deepEqual(withVoicePreference(old),{...old,voiceGender:'female'})
 assert.equal(old.voiceGender,undefined)
 assert.equal(withVoicePreference({...old,voiceGender:'other'}).voiceGender,'female')
 assert.equal(withVoicePreference({...old,voiceGender:'male'}).voiceGender,'male')
})

test('words use separate lazily cached banks and never synthesize on a recorded hit',async()=>{
 const {player,audios,fetches,generated}=harness()
 await player.word('你好');player.stop();await player.word('你好')
 player.setGender('male');await player.word('你好');player.setGender('female');await player.word('你好')
 assert.deepEqual(fetches,['./voice-female.json','./voice-male.json'])
 assert.equal(audios[2].src,'data:audio/mpeg;base64,bTE=')
 assert.equal(audios[3].src,'data:audio/mpeg;base64,ZjE=')
 assert.deepEqual(generated,[])
})

test('lesson preview, explicit example playback and analysis share the selected voice path',async()=>{
 const {player,audios}=harness()
 assert.equal(lessonAudioPath('station','male'),'./examples/male/station.wav')
 await player.lesson('station');player.setGender('male')
 assert.equal(audios[0].paused,true)
 await player.lesson('station','preview')
 assert.equal(audios[1].src,lessonAudioPath('station','male'))
 assert.equal(player.currentId,'preview')
 await player.lesson('station','preview')
 assert.equal(player.currentId,'')
})

test('a late bank response after switching gender cannot interrupt the current voice',async()=>{
 const old=defer(),{player,audios}=harness({fetchBank:async path=>path.includes('female')?old.promise:ok({'你好':'bQ=='})})
 const first=player.word('你好')
 player.setGender('male')
 await player.word('你好')
 old.resolve(ok({'你好':'Zg=='}));await first
 assert.deepEqual(audios.map(a=>a.src),['data:audio/mpeg;base64,bQ=='])
})

test('unknown words use only complete composed recordings; owned Blob URLs are released',async()=>{
 const parts=[],notices=[]
 const {player,audios,revoked,generated}=harness({
   fetchBank:async()=>ok({'陌生':'a','词':'b'}),
   compose:async samples=>{parts.push(samples);return new Blob(['wav'])},onNotice:note=>notices.push(note)
 })
 player.setGender('male');await player.word('陌生词')
 assert.deepEqual(parts,[['a','b']]);assert.equal(audios[0].src,'blob:voice-1')
 assert(notices.some(note=>note.includes('по частям')))
 audios[0].onended();assert.deepEqual(revoked,['blob:voice-1']);assert.equal(player.currentId,'')
 assert.deepEqual(generated,[])
})

test('stop aborts pending local composition and ignores late replies',async()=>{
 const work=defer();let signal
 const {player,audios,revoked,errors,progress}=harness({
   fetchBank:async()=>ok({'陌生':'a','词':'b'}),
   compose:async(parts,opts)=>{signal=opts.signal;return work.promise}
 })
 const pending=player.word('陌生词')
 await tick();player.stop();assert.equal(signal.aborted,true)
 work.resolve(new Blob());await pending
 assert.deepEqual([audios,revoked,errors,progress],[[],[],[],[]])
})

test('a failed bank can be retried and does not silently select browser speech or another voice',async()=>{
 let n=0
 const {player,errors,audios,generated}=harness({fetchBank:async()=>++n===1?{ok:false}:ok({'你好':'YQ=='})})
 await player.word('你好');assert.equal(errors.length,1);assert.deepEqual(generated,[])
 await player.word('你好');assert.equal(audios.length,1)
})

test('stale audio callbacks after switching do not cancel the next audio',async()=>{
 const {player,audios,errors}=harness()
 await player.lesson('station')
 const stale=audios[0].onended
 await player.lesson('park')
 stale();assert.equal(player.currentId,'park');assert.equal(audios[1].paused,undefined)
 audios[1].onerror();assert.equal(player.currentId,'');assert.equal(errors.length,1)
})

test('after local composition a mobile browser can retry from the next tap without rebuilding the WAV',async()=>{
 let runs=0,attempt=0,playedDuringTap=false,duringTap=false
 const {player,errors}=harness({
   fetchBank:async()=>ok({'陌生':'a','词':'b'}),compose:async()=>{runs++;return new Blob(['wav'])},
   createAudio:()=>({pause(){},play:async()=>{
     if(++attempt===1)throw new DOMException('Gesture required','NotAllowedError')
     playedDuringTap=duringTap
   }})
 })
 await player.word('陌生词')
 assert.equal(errors[0].name,'NotAllowedError')
 duringTap=true;const done=player.word('陌生词');duringTap=false
 await done;assert.equal(runs,1);assert.equal(playedDuringTap,true)
})

test('normalize Han punctuation, spacing and variation selectors before checking existing recordings',async()=>{
 const {player,audios,generated}=harness()
 await player.word(' 你　好！\uFE0F ')
 assert.equal(audios[0].src,'data:audio/mpeg;base64,ZjE=')
 assert.deepEqual(generated,[])
})

test('a miss with complete recorded pieces uses those only, while a partially covered word never plays fragmentary audio',async()=>{
 const composites=[],notices=[],fallbacks=[]
 const {player,audios,generated,errors}=harness({
   fetchBank:async()=>ok({'北京':'a','大学':'b','学习':'c','国语':'d'}),
   compose:async(parts,opts)=>{composites.push([...parts]);return new Blob(['wav'])},
   localVoice:(text,gender,opts)=>{fallbacks.push([text,gender]);return false},
   onNotice:n=>notices.push(n)
 })
 await player.word('北京大学学习')
 assert.deepEqual(composites,[['a','b','c']])
 assert(audios[0].src.startsWith('blob:'))
 assert(notices.some(x=>x.includes('частям')))
 await player.word('北京龘')
 assert.equal(audios.length,1)
 assert.deepEqual(fallbacks,[['北京大学学习','female'],['北京龘','female']])
 assert.equal(errors.length,1)
 assert.deepEqual(generated,[])
})


test('complete segmentation chooses the fewest pieces, handles supplementary Han and never returns incomplete words',()=>{
 const bank={'北':'1','北京':'2','大学':'3','京大':'4','学':'5','鲸':'6','行':'7'}
 assert.deepEqual(recordedParts(bank,'北京大学'),['2','3'])
 assert.deepEqual(recordedParts(bank,'北京鲸'),['2','6'])
 assert.equal(recordedParts(bank,'北京龘'),null)
 assert.equal(recordedParts(bank,'北京行'),null)
 assert.equal(recordedParts(bank,'北京A大学'),null)
 assert.equal(normalizeVoiceText('第３课'), '第3课')
})

test('the device fallback never speaks with a remote or Cantonese voice and chooses a local Mandarin gender match',()=>{
 let spoken=[],canceled=0,ended=0,errors=0
 const signal=new AbortController()
 const synth={getVoices:()=>[
  {name:'Remote Female',lang:'zh-CN',localService:false},
  {name:'Cantonese Female',lang:'zh-HK',localService:true},
  {name:'Traditional Hong Kong Female',lang:'zh-Hant-HK',localService:true},
  {name:'Microsoft Huihui',lang:'zh-CN',localService:true},
  {name:'Microsoft Kangkang',lang:'zh-CN',localService:true}
 ],speak:u=>spoken.push(u),cancel:()=>canceled++}
 class Utterance{constructor(text){this.text=text}}
 assert.equal(availableLocalVoice('龘','male',{synth,Utterance,signal:signal.signal,onEnded:()=>ended++,onError:()=>errors++}),true)
 assert(spoken[0].voice.name.includes('Kangkang'))
 spoken[0].onend();assert.equal(ended,1)
 signal.abort();assert.equal(canceled,1)
 assert.equal(availableLocalVoice('龘','female',{synth,Utterance}),true)
 assert(spoken[1].voice.name.includes('Huihui'))
 synth.getVoices=()=>[{name:'Google online',lang:'zh-CN',localService:false}]
 assert.equal(availableLocalVoice('个人信息','female',{synth,Utterance}),false)
 assert.equal(spoken.length,2);assert.equal(errors,0)
})


test('a real local Mandarin voice takes priority over approximate composition for new words',async()=>{
 const events=[]
 const {player,audios}=harness({
   fetchBank:async()=>ok({'北京':'a','大学':'b'}),
   localVoice:(text,gender)=>{events.push([text,gender]);return true},
   compose:async()=>{throw new Error('Should use local voice instead')}
 })
 await player.word('北京大学')
 assert.deepEqual(events,[['北京大学','female']]);assert.equal(audios.length,0)
})
