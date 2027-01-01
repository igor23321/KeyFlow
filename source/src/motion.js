// Effects are optional. Navigation, study progress and audio never wait for them.
const active=new Set(), byTarget=new WeakMap()
const moving=()=>document.documentElement.dataset.motion==='full'&&!document.hidden
const settle='cubic-bezier(.2,.8,.2,1)'
export function stopMotion(){
 for(const effect of active)effect.cancel()
 active.clear()
 document.querySelectorAll('.motion-exit,.daily-out,.mic-glyph').forEach(el=>el.remove())
 document.querySelectorAll('.wordface').forEach(el=>el.style.removeProperty('transform'))
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopMotion()})
function animate(el,frames,options={}){
 if(!el?.animate||!moving())return
 byTarget.get(el)?.cancel()
 const effect=el.animate(frames,{duration:220,easing:settle,fill:'backwards',...options})
 const clear=()=>{
  active.delete(effect)
  if(byTarget.get(el)===effect)byTarget.delete(el)
 }
 active.add(effect)
 byTarget.set(el,effect)
 effect.finished.then(clear,clear)
 return effect
}
function retire(node,effect){
 const remove=()=>node.remove()
 if(effect)effect.finished.then(remove,remove)
 else remove()
}
export function pulse(el){
 animate(el,[{scale:'.87'},{scale:'1.06',offset:.58},{scale:'1'}],{duration:225})
}
export function revealCards(parent){
 if(!parent||!moving())return
 const cards=parent.querySelectorAll('.wcard,.list .lesson')
 for(let i=0;i<Math.min(5,cards.length);i++){
  animate(cards[i],[{translate:'0 5px',opacity:.36},{translate:'0 0',opacity:1}],{duration:180,delay:15*i})
 }
}
// Snapshot every button before changing the layout just once. A second tap
// picks up the in-flight positions, including a partially revealed label.
export function selectTab(buttons,selected,next){
 const mobile=buttons[0]?.parentElement.dataset.navReady==='true'
 const snapshot=b=>({left:b.getBoundingClientRect().left,clipPath:getComputedStyle(b).clipPath})
 const first=moving()&&buttons[0]?.animate?buttons.map(snapshot):null
 for(const b of buttons)byTarget.get(b)?.cancel()
 selected?.removeAttribute('aria-current')
 next?.setAttribute('aria-current','page')
 if(!first)return
 const last=buttons.map(snapshot)
 buttons.forEach((b,i)=>{
  const dx=first[i].left-last[i].left
  const clipped=mobile&&first[i].clipPath!==last[i].clipPath
  if(!clipped&&Math.abs(dx)<.1)return
  const from={translate:dx+'px 0'},to={translate:'0px 0'}
  if(clipped){from.clipPath=first[i].clipPath;to.clipPath=last[i].clipPath}
  animate(b,[from,to],{duration:245,easing:'cubic-bezier(.22,.72,.24,1)'})
 })
}
export function dragOffset(dx){
 const d=Math.abs(dx)
 return d<=48?dx:Math.sign(dx)*(48+64*Math.tanh((d-48)/64))
}
export function swipeDirection(dx,dy){
 if(Math.abs(dx)<44||Math.abs(dx)<Math.abs(dy)*1.25)return null
 return dx<0?'next':'prev'
}
const offset=x=>'translate3d('+x+'px,0,0)'
export function dragWord(face,dx){
 if(!face?.isConnected||!moving())return
 byTarget.get(face)?.cancel()
 face.style.transform=offset(dragOffset(dx))
}
export function returnWord(face){
 if(!face?.style.transform)return
 const from=face.style.transform
 face.style.removeProperty('transform')
 if(face.isConnected)animate(face,[{transform:from},{transform:offset(0)}],{duration:185})
}
export function moveWord(previous,next,direction){
 if(!previous)return
 if(!moving()||!direction){previous.replaceWith(next);return}
 const x=direction==='prev'?-1:1
 const style=getComputedStyle(previous)
 const from={transform:style.transform,opacity:style.opacity}
 const dx=from.transform==='none'||!window.DOMMatrixReadOnly?0:new DOMMatrixReadOnly(from.transform).m41
 byTarget.get(previous)?.cancel()
 previous.replaceWith(next)
 previous.classList.add('daily-out')
 previous.inert=true
 previous.setAttribute('aria-hidden','true')
 previous.querySelectorAll('[data-do]').forEach(node=>node.removeAttribute('data-do'))
 next.parentElement.append(previous)
 retire(previous,animate(previous,[from,{transform:offset(dx-x*42),opacity:0}],{duration:94,easing:'ease-out'}))
 animate(next,[{transform:offset(x*36),opacity:0},{transform:offset(0),opacity:1}],{duration:153,delay:87})
}
export function revealAnswer(card,actions){
 animate(card.querySelector('.card-caption'),[{opacity:0},{opacity:1}],{duration:130,delay:138})
 for(const button of actions.children)
  animate(button,[{opacity:.3,translate:'0 4px'},{opacity:1,translate:'0 0'}],{duration:155,delay:55})
}
// One invitation per visit. If the microphone leaves the screen, retire the
// pulse instead of running or replaying it while the user studies.
let observer
export function inviteMic(button){
 observer?.disconnect()
 if(!button||!moving())return
 if(!('IntersectionObserver' in window)){button.dataset.invite='';return}
 observer=new IntersectionObserver(entries=>{
  for(const entry of entries){
   if(!entry.target.isConnected)continue
   if(entry.isIntersecting)entry.target.dataset.invite=''
   else if(entry.target.hasAttribute('data-invite')){
    entry.target.removeAttribute('data-invite')
    observer.unobserve(entry.target)
   }
  }
 })
 observer.observe(button)
}
export function arriveAtMic(orb,from,glyph){
 if(!orb||!moving())return
 const image=orb.querySelector('img')
 const now=orb.getBoundingClientRect()
 const hasOrigin=from?.width>0&&from.height>0&&now.width>0&&now.height>0&&from.bottom>0&&from.top<innerHeight
 if(hasOrigin){
  const x=from.left-now.left+(from.width-now.width)/2
  const y=from.top-now.top+(from.height-now.height)/2
  const s=Math.min(from.width/now.width,from.height/now.height)
  animate(orb,[{transform:`translate(${x}px,${y}px) scale(${s})`},{transform:'translate(0,0) scale(1)'}],{duration:345,easing:'cubic-bezier(.23,.66,.23,1)'})
  if(glyph){
   glyph.classList.add('mic-glyph')
   orb.append(glyph)
   retire(glyph,animate(glyph,[{scale:'1',opacity:1},{scale:'.7',opacity:0}],{duration:158,easing:'ease-in'}))
  }
  animate(image,[{scale:'.82',opacity:0},{scale:'1',opacity:1}],{duration:251,delay:60})
 }
 animate(orb.querySelector('.rings'),[{scale:'.83',opacity:0},{scale:'1',opacity:1}],{duration:300,delay:65})
 animate(orb.closest('main').querySelector('.cap'),[{translate:'0 -4px',opacity:.5},{translate:'0 0',opacity:1}])
 for(const el of orb.parentElement.querySelectorAll('#status,.load,.note,.liveactions'))
  animate(el,[{opacity:.22,translate:'0 5px'},{opacity:1,translate:'0 0'}],{delay:72,duration:185})
}
// The current microphone level reaches the middle bar first, then rolls
// toward both ends. A quiet input naturally empties the entire history.
export function makeSignal(){
 const levels=new Float32Array(14)
 return raw=>{
  levels.copyWithin(1,0,13)
  levels[0]=Number.isFinite(raw)&&raw>.018?Math.sqrt(Math.min(1,raw)):0
  return Array.from({length:27},(_,i)=>{
   const distance=Math.abs(i-13)
   return levels[distance]*(1-.043*distance)*(1-.28*(distance%2))
  })
 }
}
export function drawSignal(body,signal,value){
 if(!body)return
 const meter=body.querySelector('#meter')
 const samples=signal(value)
 meter.classList.toggle('audible',samples[13]>0)
 if(!moving())return
 const orb=body.querySelector('.orb'),level=samples[13].toFixed(3)
 if(orb.style.getPropertyValue('--voice-level')!==level)orb.style.setProperty('--voice-level',level)
 samples.forEach((v,i)=>{
  const style=meter.children[i]?.style
  const scale=(.12+v*.88).toFixed(3)
  if(style&&style.getPropertyValue('--signal')!==scale)style.setProperty('--signal',scale)
 })
}
