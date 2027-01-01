import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
globalThis.document={addEventListener(){},documentElement:{dataset:{motion:'full'}}}
const m=await import('../src/motion.js')
test('small drags follow the finger, long drags have symmetric resistance',()=>{
 for(const x of [-48,-14,0,14,48])assert.equal(m.dragOffset(x),x)
 assert.equal(m.dragOffset(-100),-m.dragOffset(100))
 assert.ok(m.dragOffset(100)>48 && m.dragOffset(100)<100)
 assert.ok(m.dragOffset(10000)<=112)
})
test('scrolling and accidental touches keep the word, deliberate drags work both ways',()=>{
 for(const [x,y,out] of [[43,0,null],[52,80,null],[-120,110,null],[44,2,'prev'],[-63,1,'next']])
  assert.equal(m.swipeDirection(x,y),out)
})
test('voice history comes to rest after silence and rejects invalid input',()=>{
 const level=m.makeSignal()
 assert.equal(level(NaN)[13],0)
 assert.equal(level(.81)[13].toFixed(1),'0.9')
 for(let i=0;i<13;i++)level(0)
 assert.ok(level(0).every(v=>v===0))
})
test('idle home is finite and tab geometry is not tweened',()=>{
 const css=readFileSync('dist/style.css','utf8')
 assert.equal(/animation:[^;}]*infinite|transition:[^;}]*\bwidth\b/.test(css),false)
 assert.ok(!readFileSync('src/app.js','utf8').includes('nav.offsetWidth'))
})
test('motion opt-out leaves daily navigation functional without visual residue',()=>{
 document.documentElement.dataset.motion='reduced'
 const next={animate(){assert.fail('animation started')}}
 let current
 m.moveWord({replaceWith(node){current=node}},next,'next')
 assert.equal(current,next)
 document.documentElement.dataset.motion='full'
})
test('a departing review example keeps body type when detached from the study deck',()=>{
 const css=readFileSync('dist/style.css','utf8')
 assert.ok(/(?:^|\n)\.review-card \.example-line\[lang\]\{[^}]*font-size:var\(--type-body\)/.test(css))
})
