import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const js=readFileSync('src/app.js','utf8'),css=readFileSync('dist/style.css','utf8')
const home=js.slice(js.indexOf('function home()'),js.indexOf('function empty('))
test('one direct microphone action precedes the question and the remaining home tools',()=>{
 assert.equal(home.match(/data-do="listen"/g)?.length,1)
 assert.match(home,/button[^>]+data-do="listen"[^>]+aria-label="Начать слушать"/)
 assert.ok(home.indexOf('data-do="listen"')<home.indexOf('Что послушаем'))
 assert.ok(home.indexOf('сегодня?')<home.indexOf('shortCuts()'))
 for (const token of ['shortCuts()','daily()','lessonRows()','progress()'])assert.ok(home.includes(token))
 assert.doesNotMatch(home,/mascot\(|hero\(|Говорите по-китайски|начать говорить/i)
 assert.doesNotMatch(js,/а я выделю ключевые слова|hero \.mascot img/)
 assert.match(js,/case 'listen':begin\('mic'/)
})
test('the mobile discovery button scrolls to the lessons and honors reduced motion',()=>{
 assert.match(home,/data-do="explore"[^>]+aria-controls="home-materials"/)
 assert.match(home,/id="home-materials"/)
 assert.match(js,/case 'explore':[\s\S]*?scrollIntoView.*'smooth':'instant'/)
 assert.doesNotMatch(js,/<button[^>]+\stitle=/)
})
test('all sizes use named roles and support reduced motion',()=>{
 assert.ok(css.includes('--type-body:1rem'))
 assert.ok(css.includes('--type-heading:'))
 for(const rule of css.matchAll(/\bfont-size:([^;}]+)/g)) assert.ok(rule[1].startsWith('var(--type-'),rule[1])
 assert.match(css,/data-motion=full\] \.listen-button/)
 assert.doesNotMatch(css,/\.hero\b|\.intro\b|\.dots\b/)
})
test('release has no dot separators in interface strings or templates',()=>{
 for (const file of ['dist/index.html','dist/style.css','src/app.js','package.json','dist/app.js']){
   // The bundle recognizes two previous versions of automatically generated titles.
   let content=readFileSync(file,'utf8')
   if (file==='dist/app.js') content=content.replace(/"(?:Запись|Текст) · "/gu,'')
   const found=content.match(/[·•‧∙⁃⋅◦]|&(?:middot|bull);|&#(?:183|8226|x(?:b7|2022));/iu)
   assert.equal(found?.[0],undefined,file)
 }
})

