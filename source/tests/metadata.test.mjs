import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {sessionTitle,recordingTitle,textTitle,sessionDateLabel} from '../src/session-title.js'
const time = new Date(2026, 11, 29, 9, 8).getTime()

test('new generated titles read normally without ornamental separators', () => {
 assert.equal(textTitle(' 北 京 大学。'), 'Текст: 北京大学。')
 assert.equal(recordingTitle(time),'Запись в 09:08')
})

test('old generated names remain unchanged in storage and display naturally', () => {
 const rec={type:'mic',name:'Запись · 09:08',time}
 const txt={type:'text',name:'Текст · 我想去北京。',phrases:['我想去北京']}
 for(const [s,out] of [[rec,'Запись в 09:08'],[txt,'Текст: 我想去北京。']]){
  const original=JSON.stringify(s)
  assert.equal(sessionTitle(s),out)
  assert.equal(JSON.stringify(s),original)
 }
})

test('authors keep their own punctuation, brackets or separators in titles', () => {
 for(const s of [{type:'text',name:'Текст · Работа',phrases:['你好']},
 {type:'file',name:'Запись · 09:08',time},
 {type:'mic',name:'Запись · 06:12',time},
 {type:'text',name:'Текст · 你好',phrases:['你好'],customTitle:true},
 {type:'mic',name:'Запись · 09:08',time,customTitle:true}]){
 assert.equal(sessionTitle(s),s.name)
 }
})

test('app templates and stylesheet never generate ornamental separator characters', () => {
 for(const file of ['src/app.js','dist/index.html','dist/style.css']){
  const text=readFileSync(new URL('../'+file,import.meta.url),'utf8')
  assert.doesNotMatch(text,/[·•‧∙⁃]|&(?:middot|bull);|&#(?:183|8226|x(?:b7|2022));/iu)
 }
})

test('recorded auto title shows the time only once in the history and picker', () => {
 const date=new Date(time).toLocaleDateString('ru-RU',{day:'numeric',month:'short'})
 for(const name of ['Запись в 09:08','Запись · 09:08']){
  assert.equal(sessionDateLabel({type:'mic',name,time}),date)
 }
 const full=new Date(time).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
 assert.equal(sessionDateLabel({type:'mic',name:'Урок',time}),full)
 assert.equal(sessionDateLabel({type:'mic',name:'Запись в 09:08',time,customTitle:true}),full)
 assert.equal(sessionDateLabel({type:'file',name:'Запись в 09:08',time}),full)
})

test('legacy microphone labels also display correctly after a timezone change', () => {
 const s={type:'mic',time:Date.parse('2026-12-28T16:23:48.500Z'),date:'2026-12-29',name:'Запись · 00:23'}
 assert.equal(sessionTitle(s),recordingTitle(s.time))
 assert.equal(sessionTitle({...s,customTitle:true}),s.name)
 assert.equal(sessionTitle({...s,name:'Запись · 00:24'}),'Запись · 00:24')
 assert.equal(s.name,'Запись · 00:23')
})
