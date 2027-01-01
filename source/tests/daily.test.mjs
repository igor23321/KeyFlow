import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gloss,spell,dateKey,makeSession,add} from '../src/core.js'
import {dictionary} from '../src/words.js'
import {dailyWords,untilTomorrow,perDay} from '../src/daily.js'
import {avatarSource,centerCrop,checkPhoto} from '../src/avatar.js'
import {createVoicePlayback} from '../src/voice.js'

test('five stable slots, 46 distinct days and 230 different lead words even at year boundaries',()=>{
 const start=new Date(2026,11,29,1,1)
 const days=Array.from({length:460},(_,n)=>{
  const d=new Date(start)
  d.setDate(start.getDate()+n)
  const values=dailyWords(d)
  d.setHours(23,59,59,980)
  assert.deepEqual(values,dailyWords(d))
  assert.equal(new Set(values).size,5)
  assert.equal(values.length,perDay)
  assert.equal(untilTomorrow(d),20)
  return values
 })
 for(let i=0;i<230;i++){
  assert.equal(new Set(days.slice(i,i+46).flat()).size,230)
  assert.equal(new Set(days.slice(i,i+230).map(a=>a[0])).size,230)
 }
 assert.deepEqual(new Set(days.slice(0,46).flat()),new Set(Object.keys(dictionary)))
})

test('calendar uses local midnight and handles DST, leap day and dates before epoch',()=>{
 for(const a of [new Date(2028,1,28,23,59,58),new Date(2026,2,8,0,20),new Date(2026,10,1,0,20),new Date(1969,11,31,23,30)]){
  const b=new Date(+a+untilTomorrow(a))
  assert.equal(b.getHours(),0)
  assert.equal(b.getMinutes(),0)
  assert.notEqual(dateKey(a),dateKey(b))
  assert.equal(new Set([...dailyWords(a),...dailyWords(b)]).size,10)
 }
})

test('every word saves intact and uses the exact prerecorded clip for both voices',async()=>{
 const session=makeSession('day','Слова дня')
 const bank=g=>JSON.parse(readFileSync(new URL('../dist/voice-'+g+'.json',import.meta.url)))
 const banks={female:bank('female'),male:bank('male')}
 let played,errors=[]
 const player=createVoicePlayback({
   fetchBank:async path=>({ok:true,json:async()=>path.includes('female')?banks.female:banks.male}),
   createAudio:src=>({play:async()=>{played=src},pause(){}}),compose:async()=>assert.fail('split recording'),
   localVoice:()=>assert.fail('fallback'),onError:e=>errors.push(e)
 })
 for(const zh of Object.keys(dictionary)){
   assert.ok(spell(zh)&&gloss(zh))
   const added=add(session,zh,[])
   assert.deepEqual(added.map(w=>w.zh),[zh])
   assert.ok(!added[0].known)
   for(const g of ['female','male']){
    player.setGender(g)
    const clip=banks[g][zh]
    assert.ok(clip.length>1000&&banks.female[zh]!==banks.male[zh])
    played=null
    await player.word(zh)
    assert.equal(played==='data:audio/mpeg;base64,'+clip,true,g+' '+zh)
    player.stop()
   }
 }
 assert.deepEqual(errors,[])
})

test('avatar choice cannot inject a URL, and center crop works for portrait and landscape',()=>{
 assert.equal(avatarSource('female'),'art/avatar.webp')
 assert.equal(avatarSource('male'),'art/avatar-male.webp')
 assert.equal(avatarSource('https://elsewhere.invalid/'),'art/avatar.webp')
 assert.equal(avatarSource('data:image/svg+xml;base64,QQ=='),'art/avatar.webp')
 const photo='data:image/jpeg;base64,QUJD'
 assert.equal(avatarSource(photo),photo)
 assert.deepEqual(centerCrop(810,640),[85,0,640,640])
 assert.deepEqual(centerCrop(360,640),[0,140,360,360])
 assert.throws(()=>checkPhoto({type:'text/plain',size:10}))
 assert.throws(()=>checkPhoto({type:'image/png',size:30000000}))
 assert.doesNotThrow(()=>checkPhoto({type:'image/jpeg',size:700000}))
})
