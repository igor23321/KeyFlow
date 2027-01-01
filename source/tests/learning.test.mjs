import test from 'node:test'
import assert from 'node:assert/strict'
import {gloss,add,makeSession} from '../src/core.js'
import {transcriptTokens,saveToken,addText} from '../src/transcript.js'
import {reviewList,rate,whenNext,intervalDays,shiftDay,syncLearning} from '../src/review.js'
import lexicon from '../src/lexicon.json' with {type:'json'}
const day='2026-12-30'
const card=(zh,id=zh,known=false)=>({id,zh,known,num:1,marked:false})
test('real phrases outside the recording bank have offline Russian glosses',()=>{
 assert.ok(Object.keys(lexicon).length>8500)
 for(const [w,r] of Object.entries({我们:'мы',自行车:'велосипед',护照:'паспорт',医院:'больница',银行:'банк',游泳:'плавать',电影院:'кинотеатр',考试:'экзамен',计算机:'компьютер'}))assert.ok(gloss(w).includes(r),w+' '+gloss(w))
 assert.equal(gloss('龘龘龘'),'')
 assert.equal(gloss('toString'),'')
 const s=makeSession('text','тест')
 add(s,'我们 明天 骑 自行车 去 银行')
 assert.ok(s.words.some(w=>w.zh==='自行车'&&w.ru==='велосипед'))
})
test('transcript segmentation preserves the exact text, punctuation and lesson compounds',()=>{
 const text='明天我们坐地铁去北京大学学习中文。Hello, 12:45! 苹果，苹果'
 const result=transcriptTokens(text)
 assert.equal(result.map(t=>t.text).join(''),text)
 for(const token of ['我们','北京大学','中文','坐地铁'])assert.ok(result.some(t=>t.word&&t.text===token),token)
 assert.equal(result.filter(t=>t.word&&t.text==='苹果').length,2)
 assert.equal(result.some(t=>t.word&&!/^\p{Script=Han}+$/u.test(t.text)),false)
 assert.ok(!transcriptTokens('北京，大学').some(t=>t.text==='北京大学'))
})
test('an omitted word can be saved just once from an actual phrase without changing its text',()=>{
 const s=makeSession('mic','Пример');add(s,'我们 学习 中文')
 const before=JSON.stringify(s.phrases)
 assert.equal(saveToken(s,'飞机'),null)
 const w=saveToken(s,'我们')
 assert.equal(w.context,s.phrases[0]);assert.equal(w.ru,'мы')
 w.ru='мой вариант'
 assert.equal(saveToken(s,'我们').ru,'мой вариант')
 assert.equal(s.words.filter(x=>x.zh==='我们').length,1)
 assert.equal(JSON.stringify(s.phrases),before)
})
test('new and overdue have priority, later words can be practised manually',()=>{
 const first=card('早'),copy=card('早','other'),next=card('晚')
 first.marked=true
 rate([first,copy,next],'早',true,day,100)
 assert.ok(copy.known&&first.known)
 assert.equal(copy.review.due,'2026-12-31')
 assert.deepEqual(reviewList([first,copy,next],day).map(x=>x.zh),['晚'])
 assert.equal(whenNext([first,copy],day),'2026-12-31')
 assert.equal(reviewList([first,copy,next],day,true).length,2)
 assert.equal(reviewList([copy,first,next],'2026-12-31')[0].id,first.id)
 assert.equal(reviewList([card('旧','legacy',true)],day).length,1)
})
test('calendar intervals survive midnight, daylight saving, repeat clicks and wrong answers',()=>{
 assert.equal(shiftDay('2028-02-28',1),'2028-02-29')
 assert.equal(shiftDay('2026-03-08',1),'2026-03-09')
 const w=card('书')
 let due=day
 for(const [i,n] of [1,3,7,14,30,60,60].entries()){
  assert.equal(intervalDays(w,due),n)
  rate([w],w.zh,true,due,i+1)
  const target=shiftDay(due,n)
  assert.equal(w.review.due,target)
  rate([w],w.zh,true,due,i+2)
  assert.equal(w.review.due,target)
  due=target
 }
 rate([w],w.zh,false,day,999)
 assert.equal(w.review.due,day)
 assert.ok(!w.known)
 assert.equal(reviewList([w],day).length,1)
 assert.equal(intervalDays(w,day),1)
})
test('new copies inherit the last grade, a correction resets only a different term',()=>{
 const a=card('学习','a'),b=card('学习','b'),c=card('学习','c')
 rate([a],a.zh,true,day,151);rate([b],b.zh,false,day,173)
 syncLearning([a,b,c])
 assert.equal(a.known,false)
 assert.equal(c.review.at,173)
 rate([c],c.zh,true,day,200)
 syncLearning([a,b,c])
 assert.equal(a.known,true)
 assert.equal(reviewList([a,b,c],day).length,0)
})

test('pasted text keeps punctuation, Latin fragments and line breaks in history and copy',()=>{
 const s=makeSession('text','Конспект')
 const text='明天我们骑自行车去银行！\nLesson 2: 然后去医院看医生？  OK.'
 addText(s,text,[])
 assert.equal(s.phrases.join('。'),text)
 assert.equal(transcriptTokens(s.phrases[0]).map(t=>t.text).join(''),text)
 for(const zh of ['自行车','医院','医生'])assert.ok(s.words.some(w=>w.zh===zh))
 assert.equal(saveToken(s,'飞机'),null)
})
