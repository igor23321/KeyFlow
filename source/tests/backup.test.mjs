import {test} from 'node:test'
import assert from 'node:assert/strict'
import {makeBackup,readBackup,mergeBackup,commitRestore} from '../src/backup.js'
function fixture(){
 const w={id:'w1',zh:'机场',ru:'аэропорт',py:'jī chǎng',context:'去机场',num:1,marked:true,known:true,review:{at:23456,due:'2027-01-02',level:2}}
 const s={id:'s1',name:'Урок',type:'text',time:12345,date:'2026-12-30',duration:0,phrases:['去机场'],words:[w]}
 return {name:'Аня',pinyin:true,reduceMotion:true,skip:['我'],voiceGender:'male',activity:['2026-12-30'],sessions:[s]}
}
const pack=d=>JSON.parse(makeBackup(d,'male','zipformer'))
const read=d=>readBackup(JSON.stringify(d))
test('backup round-trip includes the profile, preferences, lessons, text, bookmarks and schedule',()=>{
 const original=fixture(),backup=read(pack(original))
 const res=mergeBackup({...fixture(),name:'',sessions:[],activity:[]},backup,true)
 assert.deepEqual(res.data,original)
 assert.deepEqual([res.avatar,res.engine,res.sessions,res.words],['male','zipformer',1,1])
 assert.equal(backup.sessions[0].words[0].review.level,2)
})
test('repeat import is idempotent and keeps local edits, new terms and latest progress',()=>{
 const remote=pack(fixture()),local=fixture(),w=local.sessions[0].words[0]
 local.name='Алексей';local.sessions[0].name='Мой урок';w.ru='мой перевод';w.review.at=42
 local.activity=['2026-12-29']
 remote.sessions[0].words.push({...remote.sessions[0].words[0],id:'w2',zh:'飞机',ru:'самолёт'})
 const b=read(remote)
 const res=mergeBackup(local,b,false)
 assert.equal(res.sessions,0);assert.equal(res.words,1);assert.equal(res.data.name,'Алексей')
 assert.equal(res.data.sessions[0].name,'Мой урок')
 assert.equal(res.data.sessions[0].words[0].ru,'мой перевод')
 assert.deepEqual(res.data.activity,['2026-12-29','2026-12-30'])
 assert.equal(res.data.sessions[0].words[0].review.at,23456)
 assert.equal(w.review.at,42)
 assert.deepEqual(mergeBackup(res.data,b,false).data,res.data)
})
test('untrusted, broken, excessively large and inconsistent backups never reach storage',()=>{
 for(const bad of ['{','null','"hello"', '{}','[]', 'x'.repeat(12*1024*1024)])assert.throws(()=>readBackup(bad))
 for(const mutate of [b=>b.version=2,b=>b.sessions[0].type='other',b=>b.sessions[0].id='" onclick="bad',b=>b.sessions.push(b.sessions[0]),b=>b.sessions[0].words[0].zh='</button>',b=>b.sessions[0].words[0].review.due='2026-02-31',b=>b.sessions[0].words[0].review.level=-99,b=>b.profile.avatar='https://invalid.example/photo',b=>b.activity=['2026-13-13'],b=>b.sessions[0].words.push(b.sessions[0].words[0])]){
  const item=pack(fixture());mutate(item);assert.throws(()=>read(item))
 }
})
test('storage quota failures roll back every affected key and leave the profile intact',()=>{
 const map=new Map([['data','old'],['avatar','old-avatar']])
 const store={getItem:k=>map.get(k)??null,setItem:(k,v)=>{if(v==='full')throw Error('quota');map.set(k,v)},removeItem:k=>map.delete(k)}
 assert.throws(()=>commitRestore(store,{avatar:'new',engine:'new',data:'full'}))
 assert.deepEqual([...map],[['data','old'],['avatar','old-avatar']])
 commitRestore(store,{avatar:'new',data:'new-data'})
 assert.equal(map.get('data'),'new-data')
})
