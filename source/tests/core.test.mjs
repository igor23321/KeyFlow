import test from 'node:test'
import assert from 'node:assert/strict'
import {extract, makeSession, add, dump, gloss, spell} from '../src/core.js'
test('Не выдаёт слова при тишине, чужой письменности и служебных словах',()=>{
 for (const t of ['','...','hello 12','我 的 了']) assert.deepEqual(extract(t),[])
})
test('Разные реплики дают разные слова, в том числе в сплошном тексте',()=>{
 const market=extract('我 昨天 去 了 超市 买 了 一些 水果 和 苹果')
 assert.deepEqual(market.map(x=>x.zh),['昨天','超市','水果','苹果'])
 const uni=extract('我在北京大学学习中文')
 assert(uni.some(x=>x.zh==='北京大学'))
 assert(uni.some(x=>x.zh==='中文'))
 assert(!uni.some(x=>market.find(y=>y.zh===x.zh)))
 assert.equal(gloss('超市'),'супермаркет')
 assert.equal(spell('中文'),'zhōng wén')
})
test('Фильтры и ограничение на пять ключевых слов',()=>{
 assert.equal(extract('阳光 花园 老师 孩子 汉语 咖啡 太阳 学生').length,5)
 assert.deepEqual(extract('咖啡 学生',['学生']).map(x=>x.zh),['咖啡'])
})
test('Повтор не создаёт дубликат и не меняет перевод, счётчик свой в каждой сессии',()=>{
 const a=makeSession('mic','Первый'), b=makeSession('audio','Второй')
 add(a,'超市 水果 超市');a.words[0].ru='мой вариант'
 add(a,'超市 苹果');add(b,'超市 水果')
 assert.equal(a.words.length,3); assert.equal(a.words.find(x=>x.zh==='超市').num,3)
 assert.equal(a.words.find(x=>x.zh==='超市').ru,'мой вариант')
 assert.equal(b.words[0].num,1); assert.equal(b.words[0].ru,'супермаркет')
 assert.equal(JSON.parse(JSON.stringify(a)).phrases.length,2)
})
test('CSV и Anki содержат реальные строки и защищены от формул',()=>{
 const s=makeSession('text','Правка "цитаты"');add(s,'超市')
 s.words[0].ru='=1+1'
 assert.match(dump([s]),/Слово,Пиньинь,Перевод,Дата,Сессия/)
 assert.match(dump([s]),/"'=1\+1"/)
 assert.match(dump([s]),/""цитаты""/)
 assert.equal(dump([s],true).split('\t').length,2)
})
test('Фраза с запинкой не вытесняет самостоятельные ключевые слова',()=>{
 const ws=extract('明天 我们 坐地铁 去 北京 北京大学 学习 中文').map(w=>w.zh)
 assert(ws.includes('中文')&&ws.includes('北京大学'))
 assert.equal(ws.length,5)
 assert.deepEqual(extract('我想喝咖啡').map(w=>w.zh),['想','喝','咖啡'])
})
test('Распознавание сохраняет учебный термин, даже если Vosk разбил его на соседние токены',()=>{
 const text='明天 我们 坐地铁 去 北京 大学 学习 中文'
 const s=makeSession('practice','Урок')
 const found=add(s,text).map(x=>x.zh)
 assert(found.includes('北京大学'))
 assert(found.includes('中文'))
 assert.equal(s.phrases[0],text.replaceAll(' ',''))
 // Respect explicit boundaries in text entered by a learner and never cross punctuation.
 assert(!add(makeSession('text','Текст'),'北京 大学').some(x=>x.zh==='北京大学'))
 assert(!add(makeSession('mic','Запись'),'北京。 大学').some(x=>x.zh==='北京大学'))
})

test('CSV и Anki выводят подписи без разделительных точек, авторский текст сохраняется',()=>{
 const s=makeSession('text','Текст · 学习')
 s.phrases=['学习']
 s.words=[{zh:'学习',py:'xué xí',ru:'учиться'}]
 assert.match(dump([s]),/Текст: 学习/)
 assert.equal(dump([s],true),'学习\txué xí — учиться')
 assert.match(dump([{...s,customTitle:true}]),/Текст · 学习/)
})
