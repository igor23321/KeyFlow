import {transcriptTokens,saveToken,addText} from './transcript.js'
import {reviewList,rate,whenNext,intervalDays,shiftDay,syncLearning} from './review.js'
import {makeBackup,readBackup,mergeBackup,commitRestore,maxBackupBytes} from './backup.js'
import {retryState,completeReplay} from './asr-attempt.js'
import {preference,setEngine,savedOffline} from './zip-asr.js'
import {pulse,moveWord,dragWord,returnWord,swipeDirection,selectTab,inviteMic,arriveAtMic,revealAnswer,revealCards,stopMotion,makeSignal,drawSignal} from './motion.js'
import {dailyWords,untilTomorrow,perDay} from './daily.js'
import {sessionTitle,textTitle,recordingTitle,sessionDateLabel} from './session-title.js'
import {avatarKey,avatarSource,makePortrait} from './avatar.js'
import {Upload,Archive,Camera,ImagePlus,Trees,Coffee,LibraryBig,House,BookOpen,History,Settings2,Settings,User,AudioLines,Mic,Volume2,FileAudio,Layers,ArrowUpRight,ChevronRight,ChevronDown,ChevronLeft,ChevronUp,Play,Pause,Bookmark,Sparkles,Flame,X,Plus,Search,Download,Pencil,Trash2,Check,Square,ArrowLeft,RotateCcw,CalendarDays,Headphones,Text,NotebookText,GraduationCap,Clock3,ShieldCheck,CheckCheck,Copy,Star,ChartNoAxesColumn,Info,Smartphone,LoaderCircle,Radio,FileText,BookMarked,CircleHelp,Languages,Share,Ellipsis,WifiOff,TriangleAlert} from 'lucide'
import {spell,gloss,definition,makeSession,add,dump,uid,dateKey} from './core.js'
import {stop} from './words.js'
import {record,decode,prepare} from './audio.js'
import {createVoicePlayback,lessonAudioPath,withVoicePreference,voiceActionId} from './voice.js'
import {lessonDurations} from './example-durations.js'
const $=q=>document.querySelector(q)
const page=$('#root'),modal=$('#modal'),file=$('#audiofile')
const esc=(x='')=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
const icon=(shape,size=22,attrs='')=>`<svg width="${size}" height="${size}" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" ${attrs}>${shape.map(([tag,o])=>`<${tag} ${Object.entries(o).map(([k,v])=>`${k}="${v}"`).join(' ')}/>`).join('')}</svg>`
const circle=(action,shape,label,cl='',sz=21)=>`<button data-do="${action}" class="circle ${cl}" aria-label="${esc(label)}">${icon(shape,sz)}</button>`
const pad=x=>String(x).padStart(2,'0')
const clock=x=>pad(Math.floor(x/60))+':'+pad(Math.floor(x%60))
const time=sessionDateLabel
const plur=(n,a,b,c)=>n+' '+(n%100>=11&&n%100<=14?c:n%10===1?a:n%10>1&&n%10<5?b:c)
const count=n=>plur(n,'слово','слова','слов')
// Keep data visually and semantically grouped without separator glyphs.
const durationMeta=value=>({duration:value})
const dateMeta=s=>({date:time(s)})
function metaParts(...values){
 return values.filter(Boolean).map(item=>typeof item==='object'&&'date' in item
   ? `<span class="meta-date">${esc(item.date)}</span>` : typeof item==='object'
   ? `<span class="meta-duration">${icon(Clock3,13)}<span class="visually-hidden">Длительность: </span>${esc(item.duration)}</span>`
   : `<span>${esc(item)}</span>`).join(' ')
}
const storage='keyflow.v2'
const blank=()=>({sessions:[],skip:stop,name:'',activity:[],pinyin:true,reduceMotion:false,voiceGender:'female'})
let data,readError=false,lastSaved=null
try{lastSaved=localStorage.getItem(storage);data=withVoicePreference(JSON.parse(lastSaved)||blank())}catch{data=blank();readError=true}
const motionQuery=window.matchMedia('(prefers-reduced-motion: reduce)')
function syncMotionPreference(){
 document.documentElement.dataset.motion=data.reduceMotion||motionQuery.matches?'reduced':'full'
 if(document.documentElement.dataset.motion==='reduced')stopMotion()
}
syncMotionPreference()
if(motionQuery.addEventListener)motionQuery.addEventListener('change',syncMotionPreference)
else motionQuery.addListener?.(syncMotionPreference)
let timer
function toast(msg){
 const el=$('#alert');el.textContent=msg;el.classList.add('show')
 clearTimeout(timer);timer=setTimeout(()=>el.classList.remove('show'),3500)
}
function save(active=false){
 if(active&&!data.activity.includes(dateKey()))data.activity.push(dateKey())
 syncLearning(words())
 try{const raw=JSON.stringify(data);localStorage.setItem(storage,raw);lastSaved=raw;return true}
 catch{toast('Не удалось сохранить данные. Скачайте резервную копию в профиле.');return false}
}
const words=()=>data.sessions.flatMap(s=>s.words)
syncLearning(words())
const all=()=>[...new Set(words().map(x=>x.zh))]
const session=id=>data.sessions.find(x=>x.id===id)
const word=id=>words().find(x=>x.id===id)
const owner=id=>data.sessions.find(x=>x.words.some(w=>w.id===id))
function dayOffset(i){const d=new Date();d.setDate(d.getDate()+i);return dateKey(d)}
function streak(){
 let i=data.activity.includes(dateKey())?0:1,n=0
 while(data.activity.includes(dayOffset(-i++)))n++
 return n
}
const topics=[
 ['supermarket','В супермаркете','Покупки'],
 ['station','На вокзале','Транспорт'],
 ['university','В университете','Учёба'],
 ['park','Прогулка в парке','Досуг'],
 ['friends','В библиотеке','Встречи'],
 ['cafe','Утро в кофейне','Еда']
]
let today=dateKey(),selection=dailyWords(),midnightTimer
const current=()=>selection[dayShift]
function syncCalendar(){
 clearTimeout(midnightTimer)
 const now=new Date(),date=dateKey(now)
 if(today!==date){
  today=date
  dayShift=0
  selection=dailyWords(now)
  if($('#daily')){
   if(playing.startsWith('word:'))stopPlay()
   refreshDaily()
   refreshReviewCount()
   const progressPanel=$('.homegrid .progress')
   if(progressPanel)progressPanel.outerHTML=progress()
  }
 }
 midnightTimer=setTimeout(syncCalendar,untilTomorrow(now)+30)
}
window.addEventListener('pageshow',syncCalendar)
window.addEventListener('focus',syncCalendar)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncCalendar()})
let dayShift=0,filter='',query='',marked=false,playing='',job=null,deck=[],total=0,flip=false,installEvent=null
let prev='home'
const route=()=>location.hash.slice(1).split('/')[0]||'home'
const param=()=>location.hash.slice(1).split('/')[1]||''
let lastRenderedRoute=null
const routeKey=()=>location.hash.slice(1)||'home'
function routeClass(){
 const key=routeKey(),changed=lastRenderedRoute!==null&&lastRenderedRoute!==key
 lastRenderedRoute=key
 return changed?' class="motion-route-enter"':''
}
const navigate=(r,reset=true)=>{
 if(reset&&r==='words'){filter='';query='';marked=false}
 if(location.hash==='#'+r)render();else location.hash=r
}
function pop(title,body,cls=''){
 modal.innerHTML=`<div class="row heading"><h2 id="modal-heading">${esc(title)}</h2>${circle('close',X,'Закрыть','soft')}</div>${body}`
 modal.className=cls
 if(!modal.open)modal.showModal()
 modal.scrollTop=0
}
function close(){modal.close();stopPlay()}
modal.addEventListener('click',e=>{if(e.target===modal){const r=modal.getBoundingClientRect();if(e.clientY<r.top||e.clientY>r.bottom||e.clientX<r.left||e.clientX>r.right)close()}})
modal.addEventListener('cancel',()=>stopPlay())
// Separate storage keeps profile photos out of every speech autosave.
function getAvatar(){
 try{return localStorage.getItem(avatarKey)||'female'}catch{return 'female'}
}
const avatar=(value=getAvatar())=>`<img src="${avatarSource(value)}" alt="" data-kind="${value==='male'?'male':avatarSource(value).startsWith('data:')?'photo':'female'}">`
function repaintAvatar(){
 const value=getAvatar()
 for(const host of page.querySelectorAll('header .avatar,.identity .avatar'))host.innerHTML=avatar(value)
}
function chooseAvatar(){
 const previous=getAvatar(),custom=avatarSource(previous).startsWith('data:')?previous:''
 let pending=custom?'photo':previous==='male'?'male':'female',photo=custom
 const pick=(key,label)=>`<button type="button" class="portrait" data-kind="${key}" aria-pressed="${key===pending}">
  <span class="portrait-icon"><span class="avatar">${key==='photo'&&!photo?icon(ImagePlus,27):avatar(key==='photo'?photo:key)}</span><i>${icon(Check,14)}</i></span>
  <span>${label}</span></button>`
 pop('Аватар',`<div class="portrait-choices" role="group" aria-label="Выберите аватар">
    ${pick('female','Женский')}${pick('male','Мужской')}${pick('photo','Своё фото')}
   </div>
   <input type="file" id="photo-file" hidden accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif">
   <button id="replace-photo" class="link" ${photo?'':'hidden'}>${icon(ImagePlus,18)}Выбрать другое фото</button>
   <p role="status" id="photo-note" class="note">Фото останется в этом браузере.</p>
   <button id="save-photo" type="button" class="pill dark full">Сохранить</button>`,'portrait-dialog')
 const input=$('#photo-file'),note=$('#photo-note'),saveButton=$('#save-photo'),change=$('#replace-photo')
 const options=[...modal.querySelectorAll('.portrait')]
 const select=key=>{
  pending=key
  for(const button of options)button.setAttribute('aria-pressed',String(button.dataset.kind===key))
  note.textContent='Фото останется в этом браузере.'
 }
 options.forEach(button=>button.onclick=()=>{
  const key=button.dataset.kind
  if(key==='photo'&&!photo)input.click()
  else select(key)
 })
 change.onclick=()=>input.click()
 input.onchange=async()=>{
  const file=input.files[0]
  if(!file)return
  input.value=''
  const controls=[saveButton,change,...options]
  controls.forEach(button=>button.disabled=true)
  note.textContent='Готовлю фото…'
  try{
   photo=await makePortrait(file)
   if(!modal.open||!input.isConnected)return
   options[2].querySelector('.avatar').innerHTML=avatar(photo)
   change.hidden=false
   select('photo')
  }catch(error){note.textContent=error.message||'Не удалось открыть фото.'}
  finally{controls.forEach(button=>button.disabled=false)}
 }
 saveButton.onclick=()=>{
  try{localStorage.setItem(avatarKey,pending==='photo'?photo:pending)}
  catch{note.textContent='Не удалось сохранить аватар. Проверьте свободное место в браузере.';return}
  repaintAvatar()
  close()
  pulse($('.identity .avatar'))
 }
}

function nav(r){
 const active=navRoute(r)
 return `<nav aria-label="Разделы">${[['home',House,'Главная'],['words',BookOpen,'Словарь'],['history',History,'История'],['profile',User,'Профиль']].map(([to,i,l])=>`<button data-do="go:${to}" aria-label="${l}" ${active===to?'aria-current="page"':''}><span>${icon(i,20)}</span><b>${l}</b></button>`).join('')}</nav>`
}
const mobileNavQuery=window.matchMedia('(max-width: 740px)')
const navRoute=r=>r==='detail'?'history':r==='review'?(prev==='home'?'home':'words'):r
function prepareNav(nav){
 if(!nav)return
 if(!mobileNavQuery.matches){delete nav.dataset.navReady;return}
 nav.dataset.navReady='true'
 const widths=[...nav.querySelectorAll('b')].map(label=>label.getBoundingClientRect().width)
 const widest=Math.ceil(Math.max(...widths))
 if(widest>0)nav.style.setProperty('--nav-label-width',widest+'px')
}
function updateNav(nav,r){
 if(!nav)return
 const selected=nav.querySelector('[aria-current]')
 const buttons=[...nav.querySelectorAll('button')]
 const next=buttons.find(button=>button.dataset.do==='go:'+navRoute(r))
 if(selected===next||(!selected&&!next))return
 selectTab(buttons,selected,next)
}
mobileNavQuery.addEventListener?.('change',()=>prepareNav($('header nav')))
document.fonts?.ready.then(()=>prepareNav($('header nav')))
const logo=`<a class="brand" href="#home" aria-label="KeyFlow, главная"><img src="logo.svg" alt="">KeyFlow</a>`
const header=r=>`<header>${logo}${nav(r)}<div class="tools"><button class="language" data-do="language" aria-label="Китайский язык">${flag}<span>Китайский</span>${icon(ChevronDown,16)}</button>${circle('settings',Settings,'Настройки')}<button data-do="go:profile" class="avatar" aria-label="Мой профиль">${avatar()}</button></div></header>`
const flag=`<svg class="flag" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="#ed3936"/><path fill="#ffe15c" d="M7.4 5.2l.98 3.08h3.25L9 10.1l1 3.15-2.6-1.91-2.6 1.91 1-3.15-2.64-1.82h3.26z"/><g fill="#ffe15c"><circle cx="12.2" cy="4.4" r=".94"/><circle cx="15" cy="6.9" r=".94"/><circle cx="15" cy="10.25" r=".94"/><circle cx="12.5" cy="13" r=".94"/></g></svg>`
function mascot(){
 const spark=`<svg class="dec" viewBox="0 0 48 48" aria-hidden="true"><path fill="currentColor" d="M23 2q2 19 21 21-19 2-21 21Q21 25 2 23 21 21 23 2"/></svg>`
 return `<div class="mascot" aria-hidden="true"><div class="rings"></div><div class="wave">${[10,20,45,75,47,19,43,33,13,6,6,12,16,30,44,76,45,22,10].map(n=>`<i style="height:${n}%"></i>`).join('')}</div>${spark}${spark}${spark}<img src="art/panda.webp" alt="" fetchpriority="high"></div>`
}
const listenGlyph=`<svg aria-hidden="true" viewBox="0 0 64 64" fill="none">
 <rect x="21" y="5" width="22" height="37" rx="11" fill="currentColor"/>
 <path d="M13 29v2a19 19 0 0 0 38 0v-2M32 50v8m-9 0h18" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/>
</svg>`
function shortCuts(){
 return `<div class="shortcuts">${[['file',FileAudio,'Аудиофайл','violet'],['text',Text,'Ввести текст','mint'],['review',Layers,'Повторение','sun']].map(([action,i,l,c])=>`<button class="quick ${c}" data-do="${action}"><span class="badge">${icon(i,24)}${action==='review'?reviewCount():''}</span><span>${l}</span>${icon(ArrowUpRight,19,'class="corner"')}</button>`).join('')}</div>`
}
function lessonArt(id,i){
 return i<3?`<img src="art/${id}.webp" alt="">`:icon([Trees,LibraryBig,Coffee][i-3],25)
}
function lessonDuration(id){return clock(Math.round(lessonDurations[data.voiceGender][id]))}
function lessonPlay(i,id,label,cl='play'){
 const on=playing===id
 return `<div class="lesson-play">${circle('play:'+i,on?Pause:Play,on?'Пауза':label,cl,18)}<small class="lesson-time" aria-label="Длительность: ${lessonDuration(id)}">${lessonDuration(id)}</small></div>`
}
function lessonRows(n=3){
 return topics.slice(0,n).map(([id,title,theme],i)=>`<article class="lesson"><button class="art a${i}" data-do="example:${i}" aria-label="Урок «${title}»">${lessonArt(id,i)}</button><button class="lesson-title" data-do="example:${i}"><strong>${title}</strong><small>${theme}</small></button>${lessonPlay(i,id,'Слушать «'+title+'»')}</article>`).join('')
}
function dailyFace(){
 const zh=current()
 return `<div class="wordface" data-size="${zh.length}"><div><strong lang="zh-CN">${zh}</strong>${circle('speak:'+zh,Volume2,'Произношение','green',21)}</div><span>${spell(zh)}</span><p>${gloss(zh)}</p></div>`
}
function daily(){
 const saved=words().some(w=>w.zh===current()&&w.marked)
 return `<div class="row"><h2>${icon(Sparkles,23)}Слово дня</h2>${circle('daily',Bookmark,saved?'Снять отметку':'Сохранить слово','soft '+(saved?'saved':''))}</div>
 <div class="word-stage" aria-live="polite" aria-atomic="true">${dailyFace()}</div>
 <div class="daily-bottom">${circle('prev',ChevronLeft,'Предыдущее слово','glass',20)}<span class="daily-counter" role="status" aria-live="polite">${dayShift+1} из ${selection.length}</span>${circle('next',ChevronRight,'Следующее слово','glass',20)}</div>`
}
function updateDailyBookmark(){
 const saved=words().some(w=>w.zh===current()&&w.marked)
 const button=$('[data-do="daily"]')
 button.classList.toggle('saved',saved)
 button.setAttribute('aria-label',saved?'Снять отметку':'Сохранить слово')
}
function refreshDaily(direction){
 cancelDaily()
 const panel=$('#daily')
 if(!panel)return
 if(playing.startsWith('word:'))stopPlay()
 const template=document.createElement('template')
 template.innerHTML=dailyFace()
 panel.querySelector('.daily-out')?.remove()
 moveWord(panel.querySelector('.wordface'),template.content.firstElementChild,direction)
 panel.querySelector('.daily-counter').textContent=`${dayShift+1} из ${selection.length}`
 updateDailyBookmark()
}
function week(){
 const mon=(new Date().getDay()+6)%7
 return `<div class="week">${['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map((d,i)=>{
   const check=data.activity.includes(dayOffset(i-mon))
   return `<div class="${i===mon?'today':''} ${check?'done':''}"><span>${d}</span><b>${check?icon(Check,17):Number(dayOffset(i-mon).slice(-2))}</b></div>`
 }).join('')}</div>`
}
function stats(){
 return `<div class="stats">${[[BookOpen,all().length,'В словаре','violet'],[Headphones,data.sessions.length,'Сессий','mint'],[CheckCheck,new Set(words().filter(w=>w.known).map(w=>w.zh)).size,'Знаю','sun']].map(([i,n,s,c])=>`<div class="${c}"><span class="badge">${icon(i,19)}</span><strong>${n}</strong><small>${s}</small></div>`).join('')}</div>`
}
function progress(){
 return `<section class="pane progress"><div class="row"><h2>Мой прогресс</h2><button class="streak" data-do="go:profile">${icon(Flame,19)}${plur(streak(),'день','дня','дней')}</button></div>${week()}${stats()}</section>`
}
function home(){
 return `<div class="home-start">
 <section class="listen-home" aria-labelledby="home-question">
  <button class="listen-button" data-do="listen" aria-label="Начать слушать">
   <span class="listen-halo" aria-hidden="true"></span>
   <span class="listen-core">${listenGlyph}</span>
  </button>
  <h1 id="home-question">Что послушаем <span>сегодня?</span></h1>
 </section>
 ${shortCuts()}
 <button class="more-home" data-do="explore" aria-label="К практике и слову дня" aria-controls="home-materials">${icon(ChevronDown,24)}</button>
 </div>
 <div class="homegrid" id="home-materials">
 <section class="practice"><div class="row"><h2 tabindex="-1">Для практики</h2><button data-do="practice" class="link">Все уроки ${icon(ChevronRight,17)}</button></div><div class="lessons">${lessonRows()}</div></section>
 <section class="pane daily" id="daily">${daily()}</section>
 ${progress()}</div>`
}
function empty(i,title,hint,extra=''){
 return `<section class="pane empty"><span class="largeicon">${icon(i,31)}</span><h2>${title}</h2><p>${hint}</p>${extra}</section>`
}
const heading=(title,extra='')=>`<div class="row welcome"><h1>${esc(title)}</h1>${extra}</div>`
const submit=(action,label,i,cl='dark')=>`<button class="pill ${cl}" data-do="${action}">${i?icon(i,20):''}${label}</button>`
const drills=()=>submit('listen','Начать слушать',Mic,'lime')
const typeInfo={mic:[Mic,'Живая речь','mint'],text:[Text,'Текст','sun'],file:[FileAudio,'Аудиофайл','violet'],practice:[Headphones,'Практика','violet'],manual:[Pencil,'Вручную','mint'],day:[Sparkles,'Слова дня','sun']}
function historyPage(){
 return heading('История')+(data.sessions.length?`<section class="list">${data.sessions.map(s=>{
   const [i,t,c]=typeInfo[s.type]
   return `<button class="lesson ${c}" data-do="go:detail/${s.id}"><span class="badge">${icon(i)}</span><span class="lesson-title"><strong>${esc(sessionTitle(s))}</strong><small class="meta-line">${metaParts(dateMeta(s),count(s.words.length),s.duration&&durationMeta(clock(s.duration)))}</small></span>${icon(ChevronRight)}</button>`
 }).join('')}</section>`:empty(History,'Здесь будут ваши занятия','Запишите речь, загрузите аудио или разберите текст. Каждая сессия сохранится на этом устройстве.',drills()))
}
const flat=s=>s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/\s/g,'')
const visible=()=>data.sessions.filter(s=>!filter||s.id===filter).map(s=>({...s,words:s.words.filter(w=>(!marked||w.marked)&&(!query||flat(w.zh+w.py+definition(w)).includes(flat(query))))})).filter(s=>s.words.length)
const wcard=w=>`<article class="wcard"><div class="row"><button class="han" data-do="edit:${w.id}" lang="zh-CN">${esc(w.zh)}</button>${circle('mark:'+w.id,Bookmark,w.marked?'Снять отметку':'Отметить','soft '+(w.marked?'saved':''),18)}</div>
 ${data.pinyin?`<p class="py">${esc(w.py)}</p>`:''}<p class="ru">${esc(definition(w))||'Перевод не добавлен'}</p>
 <div class="row foot">${circle('speak:'+w.zh,Volume2,'Произношение','green',19)}${w.num>1?`<small>×${w.num}</small>`:''}${w.known?icon(CheckCheck,19):''}${circle('edit:'+w.id,Pencil,'Изменить слово','soft',17)}</div></article>`
const cards=list=>`<div class="cards">${list.map(w=>wcard(w)).join('')}</div>`
function wordResults(){
 const list=visible()
 return list.length?list.map(s=>`<section class="group"><div class="row"><button data-do="go:detail/${s.id}" class="link session-link">${esc(sessionTitle(s))} ${icon(ChevronRight,17)}</button><small>${count(s.words.length)}</small></div>${cards(s.words)}</section>`).join(''):words().length?empty(Search,'Ничего не найдено','Измените запрос или сбросьте фильтры.',submit('go:words','Сбросить фильтры',RotateCcw,'soft')):empty(BookOpen,'Словарь пока пуст','Слова из ваших занятий появятся здесь. Можно добавить первое слово вручную.',drills())
}
function chooseSession(){
 const entries=[null,...data.sessions]
 const option=(s,index)=>{
  const [glyph,,theme]=s?(typeInfo[s.type]||typeInfo.manual):[Layers,'','mint']
  const selected=(s?.id||'')===filter
  return `<button type="button" class="lesson ${theme}" aria-pressed="${selected}" data-option="${index}">
    <span class="badge">${icon(selected?Check:glyph,20)}</span>
    <span class="lesson-title"><strong>${s?esc(sessionTitle(s)):'Все сессии'}</strong>
    <small class="meta-line">${s?metaParts(dateMeta(s),count(s.words.length)):metaParts(count(words().length))}</small></span>
    </button>`
 }
 pop('Выбор сессии',`<div class="session-list" role="group" aria-label="Фильтр по сессиям">${entries.map(option).join('')}</div>`,'session-dialog')
 const list=$('.session-list'),options=[...list.querySelectorAll('button')]
 const selected=list.querySelector('[aria-pressed="true"]')
 selected?.focus({preventScroll:true})
 selected?.scrollIntoView({block:'nearest'})
 list.onclick=event=>{
  const button=event.target.closest('button[data-option]')
  if(!button)return
  const s=entries[Number(button.dataset.option)]
  filter=s?.id||''
  const trigger=$('#session')
  trigger.querySelector('span').textContent=sessionTitle(s)||'Все сессии'
  trigger.classList.toggle('filtered',!!filter)
  close()
  $('#results').innerHTML=wordResults()
  trigger.focus({preventScroll:true})
  pulse(trigger.querySelector('svg'))
  revealCards($('#results'))
 }
 list.onkeydown=event=>{
  const i=options.indexOf(document.activeElement)
  const target={ArrowDown:(i+1)%options.length,ArrowUp:(i-1+options.length)%options.length,Home:0,End:options.length-1}[event.key]
  if(typeof target==='number'){event.preventDefault();options[target].focus()}
 }
}
function glossary(){
 if(filter&&!session(filter))filter=''

 return heading('Словарь',`<div class="tools">${circle('export',Download,'Экспорт')}${circle('add',Plus,'Добавить слово','lime')}</div>`)+`<div class="filters"><label class="search">${icon(Search,20)}<input type="search" aria-label="Поиск" id="query" placeholder="Слово, пиньинь или перевод" value="${esc(query)}"></label><button id="session" data-do="sessions" aria-haspopup="dialog" class="select${filter?' filtered':''}"><span>${esc(sessionTitle(session(filter))||'Все сессии')}</span>${icon(ChevronDown,18)}</button>${circle('marked',Bookmark,'Только отмеченные',marked?'saved':'')}${submit('filteredReview','Повторить',Layers)}</div>
 <div id="results">${wordResults()}</div>`
}
function transcript(s){
 const selected=new Set(s.words.map(w=>w.zh))
 return transcriptTokens(s.phrases.join('。')).map(({text,word})=>{
  if(!word)return esc(text)
  const saved=selected.has(text)
  return `<button type="button" class="transcript-term${saved?' selected':''}" data-do="lookup:${esc(text)}" aria-haspopup="dialog">${esc(text)}</button>`
 }).join('')
}
function lookupTerm(zh){
 const s=session(param())
 if(!s||!s.phrases.some(p=>p.includes(zh)))return
 const saved=s.words.find(w=>w.zh===zh)
 const ru=saved?definition(saved):gloss(zh)
 const helper=ru?'':`<p class="note">Перевода пока нет. Можно вписать свой.</p>`
 pop(saved?'Слово в сессии':'Разбор слова',`<div class="lookup">
  <strong lang="zh-CN">${esc(zh)}</strong>
  <div class="lookup-sound">${esc(saved?.py||spell(zh))}${circle('speak:'+zh,Volume2,'Произношение','green')}</div>
  ${ru?`<p>${esc(ru)}</p>`:helper}
 </div>
 <div class="stack">${saved?submit('edit:'+saved.id,'Изменить слово',Pencil,'soft full'):ru?
 submit('take:'+zh,'Добавить в словарь',Plus,'lime full'):submit('translate:'+zh,'Добавить с переводом',Pencil,'lime full')}</div>`,'lookup-panel')
}
function takeTerm(zh){
 const s=session(param())
 if(!s||!saveToken(s,zh))return
 const panel=$('.transcript p'),y=panel.scrollTop
 const stored=save(true)
 close();render(false)
 $('.transcript p').scrollTop=y
 if(stored)toast('Слово добавлено в эту сессию')
}

function detail(s){
 if(!s)return historyPage()
 return `<div class="row detail-title">${circle('go:history',ArrowLeft,'К истории')}<h1>${esc(sessionTitle(s))}</h1>${circle('rename:'+s.id,Pencil,'Переименовать')}${circle('deleteSession:'+s.id,Trash2,'Удалить сессию')}</div>
 <p class="detail-note meta-line">${metaParts(typeInfo[s.type][1],dateMeta(s),s.duration&&durationMeta(clock(s.duration)))}</p>
 ${s.phrases.length?`<div class="pane transcript"><div class="row"><h2>Текст</h2>${circle('copy:'+s.id,Copy,'Копировать текст','soft',18)}</div><p lang="zh-CN">${transcript(s)}</p></div>`:''}
 <div class="row section-heading"><h2>${count(s.words.length)}</h2><div class="tools">${circle('add:'+s.id,Plus,'Добавить слово')}${circle('export:'+s.id,Download,'Экспорт')}${submit('sessionReview:'+s.id,'Повторить',Layers,'lime')}</div></div>${cards(s.words)}`
}
function profile(){
 const menu=[['editName',User,'Имя профиля'],['avatar',Camera,'Изменить аватар'],['settings',Settings,'Настройки'],['install',Smartphone,'Установить на устройство'],['offline',WifiOff,'Подготовить офлайн-режим'],['backup',Archive,'Резервная копия'],['exportAll',Download,'Экспортировать словарь']]
 return heading('Профиль')+`<div class="profilegrid"><div><section class="pane identity"><button class="edit-portrait" data-do="avatar" aria-label="Выбрать аватар"><span class="avatar">${avatar()}</span><i>${icon(Camera,15)}</i></button><div><h2>${esc(data.name)||'Мой профиль'}</h2><p>${flag} Китайский язык</p></div>${circle('editName',Pencil,'Изменить имя','soft')}</section>${progress()}</div><div><section class="pane menulist">${menu.map(([key,i,title])=>`<button data-do="${key}">${icon(i)}<span>${title}</span>${icon(ChevronRight,18)}</button>`).join('')}</section>
 <div class="privacy">${icon(ShieldCheck,24)}<p>Аудио обрабатывается на устройстве. Словарь и история хранятся в этом браузере. Скачайте копию перед сменой устройства. <a href="./lexicon-credits.txt" target="_blank" rel="noopener">Источники словаря</a></p></div></div></div>`
}
function settings(){
 stopPlay()
 pop('Настройки',`<fieldset class="voice-field"><legend>Голос озвучки</legend>
 <div class="voice-options">${[['female','Женский'],['male','Мужской']].map(([value,label])=>`<label><input type="radio" name="voiceGender" value="${value}" ${value===data.voiceGender?'checked':''}><span>${label}</span></label>`).join('')}</div>
 <button type="button" class="voice-preview" data-do="previewVoice" aria-pressed="false">${icon(Volume2,17)}<span>Послушать пример</span></button>
 <small id="voice-status" role="status"></small></fieldset>
 <fieldset class="voice-field"><legend>Распознавание речи</legend>
 <div class="voice-options">${[['vosk','Лёгкое'],['zipformer','Точное']].map(([value,label])=>`<label><input type="radio" name="asrEngine" value="${value}" ${preference()===value?'checked':''}><span>${label}</span></label>`).join('')}</div>
 <small>Лёгкое: Vosk, около 50 МБ. Точное: Zipformer, около 100 МБ при первом запуске. Ему нужно больше оперативной памяти. Для слабого телефона лучше лёгкое.</small></fieldset>
 <label class="row switch">Показывать пиньинь<input id="pin" type="checkbox" ${data.pinyin?'checked':''}></label>
 <label class="row switch">Уменьшить движение<input id="motion" type="checkbox" ${data.reduceMotion?'checked':''}></label>
 <label>Стоп-слова<textarea id="skip" rows="4" placeholder="Например, 我 你 的">${esc(data.skip.join(' '))}</textarea></label>
 <p class="note">Разделите пробелами слова, которые не нужно добавлять из новых фраз.</p>
 <button class="link" data-do="defaults">Вернуть исходный список</button>
 <div class="stack">${submit('saveSettings','Сохранить',Check)}${submit('install','Установить KeyFlow',Smartphone,'soft')}</div>`)
}
function wordEditor(w=null,sid='',prefill=''){
 pop(w?'Изменить слово':'Добавить слово',`<form id="edit" data-id="${w?.id||''}" data-sid="${sid||filter}">
 <label>Иероглифы<input id="zh" required autocomplete="off" placeholder="你好" maxlength="40" lang="zh-CN" value="${esc(w?.zh||prefill)}"></label>
 <label>Пиньинь<input id="py" placeholder="nǐ hǎo" maxlength="120" value="${esc(w?.py||(prefill&&spell(prefill)))}"></label>
 <label>Перевод<input id="ru" placeholder="здравствуй" maxlength="200" value="${esc(w?definition(w):gloss(prefill))}"></label>
 ${w?.context?`<div class="quote" lang="zh-CN">${esc(w.context)}</div>`:''}<p class="warning"></p>
 <div class="row form-actions">${w?circle('delete:'+w.id,Trash2,'Удалить слово','soft'):''}<button class="pill dark full" type="submit">${icon(Check,19)}Сохранить</button></div></form>`)
 $('#zh').addEventListener('input',()=>{
   const value=$('#zh').value.trim()
   $('#py').value=spell(value)
   $('#ru').value=gloss(value)
 })
 $('#edit').onsubmit=e=>{
   e.preventDefault()
   const zh=$('#zh').value.trim()
   if(!/^\p{Script=Han}+$/u.test(zh))return warn('Введите слово китайскими иероглифами.')
   let s=w?owner(w.id):session(sid||filter)||manual('manual','Вручную')
   if(s.words.some(x=>x.zh===zh&&x.id!==w?.id))return warn('Такое слово уже есть в этой сессии.')
   const value={zh,edited:true,py:$('#py').value.trim()||spell(zh),ru:$('#ru').value.trim()}
   if(w){
     if(w.zh!==zh){delete w.review;w.known=false}
     Object.assign(w,value)
   }
   else{s.words.unshift({...value,id:uid(),num:1,marked:false,known:false,context:s.phrases.find(p=>p.includes(zh))?.slice(0,500)});query='';marked=false}
   const stored=save(true);close();render(false);if(stored)toast('Слово сохранено')
 }
}
function warn(msg){if($('#modal .warning'))$('#modal .warning').textContent=msg;else toast(msg)}
function manual(type,name){
 let s=data.sessions.find(x=>x.type===type)
 if(!s){s=makeSession(type,name);data.sessions.unshift(s)}
 return s
}
function inputName(s){
 pop(s?'Название сессии':'Имя профиля',`<form><label>${s?'Название':'Как вас зовут?'}<input id="name" maxlength="50" value="${esc(s?sessionTitle(s):data.name)}" required></label><p class="warning"></p><button class="pill dark full">Сохранить</button></form>`)
 $('#modal form').onsubmit=e=>{
   e.preventDefault()
   const name=$('#name').value.trim()
   if(!name)return warn('Заполните поле.')
   if(s){s.name=name;s.customTitle=true}else data.name=name
   save();close();render(false)
 }
}
function inputText(){
 pop('Ввести текст',`<form><label>Фраза на китайском<textarea id="phrase" rows="5" maxlength="5000" placeholder="Вставьте или напишите текст…" required lang="zh-CN"></textarea></label>
 <label>Название сессии<input id="title" maxlength="60" placeholder="Необязательно"></label><p class="warning"></p>
 <button class="pill dark full">${icon(Sparkles,19)}Выделить слова</button></form>`)
 $('#modal form').onsubmit=e=>{
   e.preventDefault()
   const text=$('#phrase').value.trim()
   if(!/\p{Script=Han}/u.test(text))return warn('Нужен текст с китайскими иероглифами.')
   const title=$('#title').value.trim()
   const s=makeSession('text',title||textTitle(text))
   if(title)s.customTitle=true
   addText(s,text,data.skip)
   data.sessions.unshift(s);save(true);close();navigate('detail/'+s.id)
 }
}
const dailyBatch=12
let scheduled=false,missed=new Set()
function reviewCount(){
 const n=reviewList(words(),dateKey()).length
 return n?`<b class="ready-count" aria-label="На сегодня ${count(n)}">${n>99?'99+':n}</b>`:''
}
function refreshReviewCount(){
 const badge=$('.quick[data-do="review"] .badge')
 if(!badge)return
 badge.querySelector('.ready-count')?.remove()
 badge.insertAdjacentHTML('beforeend',reviewCount())
}
function startReview(list,todayOnly=false){
 if(!todayOnly&&!list.length)return toast('В этом списке пока нет слов для повторения.')
 if(route()!=='review')prev=location.hash.slice(1)||'home'
 scheduled=todayOnly
 missed=new Set()
 deck=reviewList(list,dateKey(),!scheduled)
 if(scheduled)deck=deck.slice(0,dailyBatch)
 total=deck.length;flip=false
 navigate('review')
}
function nextLabel(day){
 const now=dateKey()
 if(day===shiftDay(now,1))return 'завтра'
 return new Date(day+'T12:00:00').toLocaleDateString('ru-RU',{day:'numeric',month:'long'})
}
function reviewEnd(){
 const collection=words(),day=dateKey()
 const ready=reviewList(collection,day).length,next=whenNext(collection,day)
 const title=total?'Готово!':collection.length?'На сегодня всё':'Карточек пока нет'
 const lines=[]
 if(total)lines.push(`Повторили ${count(total)}.${missed.size?' Ещё раз разобрали '+count(missed.size)+'.':''}`)
 if(ready)lines.push(`На сегодня осталось ${count(ready)}.`)
 else if(next)lines.push('Следующее повторение '+nextLabel(next)+'.')
 else if(!collection.length)lines.push('Выберите урок или разберите свой текст. Слова появятся здесь.')
 const action=ready?submit('review','Продолжить',Layers,'lime'):collection.length?submit('reviewAll','Повторить всё',RotateCcw,'soft'):submit('practice','Открыть практику',Headphones,'lime')
 return `<section class="review review-end"><div class="row">${circle('return',ArrowLeft,'Вернуться')}<h2>Повторение</h2><span class="end-spacer"></span></div>
 <div class="pane empty" role="status"><span class="largeicon">${icon(collection.length?CheckCheck:Layers,28)}</span>
 <h2>${title}</h2><p>${lines.join(' ')}</p>
 <div class="stack">${action}${collection.length?submit('go:words','К словарю',BookOpen):submit('text','Ввести текст',Text,'soft')}</div></div></section>`
}
function reviewActions(w){
 if(!flip)return submit('speak:'+w.zh,'Послушать',Volume2,'white')
 const day=dateKey(),n=intervalDays(w,day)
 const label=n===1?'завтра':'через '+plur(n,'день','дня','дней')
 return `<button class="pill white grade" data-do="again"><span>${icon(RotateCcw,17)}Ещё раз</span><small>в этом раунде</small></button>
 <button class="pill lime grade" data-do="know"><span>${icon(Check,18)}Помню</span><small>${label}</small></button>`
}
function reviewExample(w){
 const phrase=w.context||owner(w.id)?.phrases.find(p=>p.includes(w.zh))
 if(!phrase||phrase===w.zh||!phrase.includes(w.zh))return ''
 const pos=phrase.indexOf(w.zh),end=pos+w.zh.length
 return `<span class="example-line" lang="zh-CN">${pos>12?'…':''}${esc(phrase.slice(Math.max(0,pos-12),pos))}<mark>${esc(w.zh)}</mark>${esc(phrase.slice(end,end+12))}${phrase.length>end+12?'…':''}</span>`
}

function review(direction=''){
 const w=deck[0]
 if(!w)return reviewEnd()
 return `<section class="review"><div class="row">${circle('return',ArrowLeft,'Выйти из повторения')}<div class="round-label" aria-live="polite"><small>${scheduled?'На сегодня':'Повторение'}</small><h2>${total-deck.length+1} из ${total}</h2></div>${circle('mark:'+w.id,Bookmark,w.marked?'Снять отметку':'Отметить',w.marked?'saved':'')}</div>
 <progress aria-label="Прогресс повторения" max="${total}" value="${total-deck.length+1}"></progress><button class="pane review-card${direction?' motion-enter':''}"${direction?' data-motion-direction="'+direction+'"':''} data-do="flip" data-face="${flip?'back':'front'}" aria-expanded="${flip}">
 <span class="card-inner"><span class="card-face card-front" aria-hidden="${flip}"><span lang="zh-CN">${esc(w.zh)}</span></span><span class="card-face card-back" aria-hidden="${!flip}"><span lang="zh-CN">${esc(w.zh)}</span><span class="py">${esc(w.py)}</span><strong>${esc(definition(w))||'Перевод не добавлен'}</strong>${reviewExample(w)}</span></span>
 <small class="card-caption">${icon(RotateCcw,17)} ${flip?'Скрыть ответ':'Показать ответ'}</small></button>
 <div class="row review-actions">${reviewActions(w)}</div></section>`
}
function flipReview(){
 const card=$('.review-card'),w=deck[0]
 if(!card||!w)return
 flip=!flip
 card.classList.add('motion-flip')
 card.dataset.face=flip?'back':'front'
 card.setAttribute('aria-expanded',String(flip))
 card.querySelector('.card-front').setAttribute('aria-hidden',String(flip))
 card.querySelector('.card-back').setAttribute('aria-hidden',String(!flip))
 card.querySelector('.card-caption').innerHTML=icon(RotateCcw,17)+' '+(flip?'Скрыть ответ':'Показать ответ')
 const actions=$('.review-actions')
 actions.innerHTML=reviewActions(w)
 revealAnswer(card,actions)
}
function departingCard(direction){
 if(document.documentElement.dataset.motion==='reduced')return null
 const original=$('.review-card')
 if(!original)return null
 const rect=original.getBoundingClientRect()
 if(!rect.width||!rect.height)return null
 const ghost=original.cloneNode(true)
 // A quick grade may interrupt the flip. Freeze the visible side of the copy.
 const inner=original.querySelector('.card-inner')
 ghost.querySelector('.card-inner').style.transform=getComputedStyle(inner).transform
 ghost.querySelector('.card-caption').style.opacity=getComputedStyle(original.querySelector('.card-caption')).opacity
 ghost.removeAttribute('id')
 ghost.removeAttribute('data-do')
 ghost.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'))
 ghost.setAttribute('aria-hidden','true')
 ghost.inert=true
 ghost.tabIndex=-1
 ghost.classList.remove('motion-enter','motion-flip')
 ghost.classList.add('motion-exit')
 ghost.dataset.motionDirection=direction
 Object.assign(ghost.style,{position:'fixed',left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px',minHeight:'0',margin:'0',zIndex:'4',pointerEvents:'none'})
 return ghost
}
function showDepartingCard(ghost){
 if(!ghost)return
 page.append(ghost)
 const remove=()=>ghost.remove()
 ghost.addEventListener('animationend',remove,{once:true})
 setTimeout(remove,295)
}
function voiceMessage(text){
 const note=modal.open&&$('#voice-status')
 if(note)note.textContent=text
 else toast(text)
}
const voices=createVoicePlayback({
 gender:data.voiceGender,
 onState(id){playing=id;refreshPlay()},
 onNotice:voiceMessage,
 onError(error){
   if(error?.name==='NotAllowedError'){voiceMessage('Браузер заблокировал звук. Нажмите «Послушать» ещё раз.');return}
   const msg=String(error?.message||'')
   voiceMessage(/[а-яё]/i.test(msg)?msg:'Не удалось включить озвучку. Попробуйте ещё раз.')
 }
})
voices.preload()
function stopPlay(){voices.stop()}
function refreshPlay(){
 document.querySelectorAll('button[data-do^="play:"]').forEach(btn=>{
  const t=topics[btn.dataset.do.split(':')[1]],on=playing===t[0]
  btn.innerHTML=icon(on?Pause:Play,18)
  btn.classList.toggle('on',on);btn.setAttribute('aria-label',(on?'Пауза':'Слушать')+' «'+t[1]+'»')
 })
 document.querySelectorAll('button[data-do^="speak:"]').forEach(btn=>{btn.setAttribute('aria-pressed',String(voiceActionId(btn.dataset.do.slice(6))===playing))})
 const preview=modal.querySelector('[data-do="previewVoice"]')
 if(preview){
   const on=playing==='preview'
   preview.innerHTML=icon(on?Pause:Volume2,17)+'<span>'+(on?'Остановить пример':'Послушать пример')+'</span>'
   preview.setAttribute('aria-pressed',String(on))
 }
}
function speak(zh){return voices.word(zh)}
function example(i){
 stopPlay()
 const [id,title,theme]=topics[i]
 pop(title,`<div class="sample"><span class="art a${i}">${lessonArt(id,i)}</span><div><strong>${theme}</strong><small>Учебная запись</small></div>${lessonPlay(i,id,'Слушать','green')}</div>
 <details><summary>Показать фразу и перевод</summary><p lang="zh-CN">${['我昨天去了超市，买了一些水果和苹果。','今天晚上我想去火车站，明天坐火车去上海。','明天我们坐地铁去北京大学学习中文。','周末我们一起去公园散步，然后去茶馆喝茶。','今天下午，我和朋友一起去图书馆看书。','今天早上，我在咖啡馆喝了一杯咖啡，吃了一些面包。'][i]}</p><p>${['Вчера я ходил в супермаркет и купил фрукты и яблоки.','Сегодня вечером хочу поехать на вокзал, а завтра на поезде в Шанхай.','Завтра поедем на метро в Пекинский университет изучать китайский язык.','В выходные пойдём вместе гулять в парк, а потом зайдём в чайную выпить чаю.','Сегодня днём мы с другом пойдём в библиотеку читать книги.','Сегодня утром в кофейне я выпил чашку кофе и съел немного хлеба.'][i]}</p></details>
 <p class="note">Можно распознать эту запись на устройстве и сохранить слова в словаре.</p>
 ${submit('analyze:'+i,'Разобрать аудио',AudioLines,'dark full')}`)
}
function backupDialog(){
 const stats=`<div class="backup-meta">${icon(BookOpen,20)}<span>${count(all().length)}</span>${icon(History,20)}<span>${plur(data.sessions.length,'сессия','сессии','сессий')}</span></div>`
 pop('Резервная копия',`${stats}
 <p>В файле будут тексты занятий, словарь, расписание повторений и профиль. Аудио в копию не входит.</p>
 <div class="stack">${submit('backupSave','Скачать копию',Download,'dark full')}
 <button id="backup-picker" class="pill soft full">${icon(Upload,20)}Восстановить из файла</button></div>
 <input id="backup-file" type="file" accept=".json,application/json" hidden>
 <p class="note backup-note">Храните файл в надёжном месте. В нём могут быть личные записи и фото.</p>
 <p class="warning" role="alert"></p>`,'backup-panel')
 const input=$('#backup-file'),pick=$('#backup-picker')
 pick.onclick=()=>input.click()
 input.onchange=async()=>{
  const selected=input.files[0];input.value=''
  if(!selected)return
  pick.disabled=true
  try{
   if(selected.size>maxBackupBytes)throw new Error('Файл больше 12 МБ. Выберите копию KeyFlow в формате JSON.')
   const raw=await selected.text()
   if(!input.isConnected||!modal.open)return
   previewBackup(readBackup(raw))
  }catch(error){
   if(input.isConnected)warn(error instanceof DOMException?'Не удалось прочитать файл. Выберите его ещё раз.':error.message)
  }finally{pick.disabled=false}
 }
}
function downloadCopy(){
 const raw=makeBackup(data,getAvatar(),preference())
 const blob=new Blob([raw],{type:'application/json;charset=utf-8'})
 try{
  if(blob.size>maxBackupBytes)throw new Error('Большой размер')
  readBackup(raw)
 }catch{warn('Не удалось подготовить копию. Сохраните словарь через экспорт CSV.');return}
 saveFile('KeyFlow-'+dateKey()+'.json',blob)
}
function previewBackup(backup){
 const current=localStorage.getItem(storage)
 if(current!==lastSaved)throw new Error('В другой вкладке изменились данные. Обновите страницу и заново откройте копию.')
 const summary=mergeBackup(data,backup,false)
 const date=new Date(backup.createdAt).toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric'})
 const fresh=!data.name&&!data.sessions.length&&!data.activity.length&&!current&&!localStorage.getItem(avatarKey)
 pop('Восстановление',`<p>Копия от ${esc(date)}</p>
 <dl class="restore-summary">
  <div><dt>Новых сессий</dt><dd>${summary.sessions}</dd></div>
  <div><dt>Новых карточек</dt><dd>${summary.words}</dd></div>
  <div><dt>Обновлений прогресса</dt><dd>${summary.updated}</dd></div>
 </dl>
 <label class="row switch"><span>Взять профиль и настройки из копии<small>${esc(backup.profile.name||'Мой профиль')}, включая аватар</small></span><input type="checkbox" id="use-profile" ${fresh?'checked':''}></label>
 <p class="note">Текущие занятия и исправленные переводы сохранятся. Для повторений возьмём самый свежий результат.</p>
 <p class="warning" role="alert"></p>
 <div class="stack"><button id="apply-copy" class="pill lime full">${icon(Check,19)}Восстановить</button>
 ${submit('close','Отмена',null,'soft full')}</div>`,'backup-panel')
 $('#apply-copy').onclick=()=>{
  try{
   if(localStorage.getItem(storage)!==current)return warn('Данные изменились в другой вкладке. Обновите страницу и заново откройте копию.')
   const profile=$('#use-profile').checked
   const result=profile?mergeBackup(data,backup,true):summary
   const prefs=profile?{[avatarKey]:result.avatar,'kf-asr-engine':result.engine}:{}
   const raw=JSON.stringify(result.data)
   commitRestore(localStorage,{...prefs,[storage]:raw})
   lastSaved=raw
   data=result.data
   if(profile)setEngine(result.engine)
   readError=false
   stopPlay();voices.setGender(data.voiceGender);voices.preload()
   syncMotionPreference();filter=query='';marked=false;deck=[]
   close();render(false);repaintAvatar()
   toast(`Готово! В словаре ${count(all().length)}`)
  }catch{warn('Не удалось сохранить копию. Проверьте свободное место и разрешения браузера.')}
 }
}
function saveFile(filename,blob){
 const a=document.createElement('a')
 a.download=filename
 a.href=URL.createObjectURL(blob)
 document.body.append(a);a.click();a.remove()
 setTimeout(()=>URL.revokeObjectURL(a.href),10000)
}

let exporting
function exportDialog(list){
 if(!list.some(s=>s.words.length))return toast('Нет слов для экспорта.')
 exporting=list
 pop('Экспорт словаря',`<p>Выбрано ${count(list.reduce((a,s)=>a+s.words.length,0))}.</p><div class="stack">${submit('csv','Таблица CSV',Download)}${submit('tsv','Карточки для Anki (TSV)',Layers,'soft')}</div>`)
}
function download(anki){
 saveFile('KeyFlow.'+(anki?'tsv':'csv'),new Blob([dump(exporting,anki)],{type:anki?'text/tab-separated-values;charset=utf-8':'text/csv;charset=utf-8'}))
 close()
}
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installEvent=event})
async function install(){
 if(installEvent){const event=installEvent;installEvent=null;await event.prompt();return}
 const installed=window.matchMedia('(display-mode:standalone)').matches||navigator.standalone
 pop('Установить KeyFlow',installed?'<p>Приложение уже открыто в отдельном окне.</p>':`<div class="hints"><h3>Chrome на Android</h3><p>Откройте меню браузера и выберите «Добавить на главный экран» или «Установить приложение».</p>
 <h3>Safari на iPhone</h3><p>Нажмите «Поделиться» и выберите «На экран Домой».</p><h3>Компьютер</h3><p>В Chrome или Edge нажмите значок установки в адресной строке, если он доступен.</p></div>`)
}
function render(scroll=true,direction=''){
 const r=route()
 const views={home,words:glossary,history:historyPage,detail:()=>detail(session(param())),profile,review:()=>review(direction)}
 if(r==='listen'&&job)return renderLive()
 page.className=r==='home'?'wrap home':'wrap'
 const main=page.querySelector(':scope > main'),nav=page.querySelector(':scope > header nav')
 const contents=`<main${routeClass()}>${(views[r]||home)()}</main>`
 // Keep the real navigation buttons and their focus through route and data changes.
 if(main&&nav){
  page.querySelectorAll('.motion-exit').forEach(el=>el.remove())
  updateNav(nav,r)
  main.outerHTML=contents
 }else{
  page.innerHTML=header(r)+contents
  prepareNav($('header nav'))
 }
 if(scroll)window.scrollTo(0,0)
 inviteMic($('.listen-button'))
 if(direction&&!deck.length){pulse($('.empty .largeicon'));$('.empty button')?.focus({preventScroll:true})}
}
window.addEventListener('hashchange',()=>{
 if(modal.open)close()
 if(route()!=='listen'&&job)abandon()
 if(route()==='listen'&&job&&lastRenderedRoute===routeKey())return
 stopPlay();render()
})
window.addEventListener('storage',e=>{
 if(e.key===avatarKey){repaintAvatar();return}
 if(e.key!==storage||!e.newValue)return
 let incoming
 try{incoming=withVoicePreference(JSON.parse(e.newValue))}catch{return}
 if(!job&&!modal.open){
  lastSaved=e.newValue;data=incoming;syncLearning(words())
  if(route()==='review'){
   const byId=new Map(words().map(w=>[w.id,w]))
   const first=deck[0]?.id
   deck=deck.map(w=>byId.get(w.id)).filter(Boolean)
   if(first!==deck[0]?.id)flip=false
  }
  voices.setGender(data.voiceGender);voices.preload();syncMotionPreference();render(false);return}
 // Keep the dialog's unsaved edits / the live recording but honor a voice
 // change from a second tab immediately, including ongoing synthesis.
 if(data.voiceGender!==incoming.voiceGender){
   data.voiceGender=incoming.voiceGender;voices.setGender(data.voiceGender);voices.preload()
   const radio=modal.open&&modal.querySelector('input[name=voiceGender][value='+data.voiceGender+']')
   if(radio)radio.checked=true
   if(!job)render(false)
 }
})

function renderLive(){
 const j=job,s=j.s
 const prior=$('.live-body .orb')
 const core=j.type==='mic'?$('.listen-core'):null
 const start=core?.getBoundingClientRect()
 inviteMic(null)
 page.className='wrap live'
 page.innerHTML=`<main${routeClass()}><div class="row cap">${circle('end',ArrowLeft,'Вернуться')}<h2>${icon(AudioLines,22)}${j.type==='mic'?'Живая речь':j.type==='offline'?'Офлайн-режим':'Аудиозапись'}</h2>${circle('help',CircleHelp,'Как это работает')}</div>
 <div class="live-body ${j.phase}"><div class="orb">${mascot()}</div><h1 id="status" role="status">${esc(j.msg)}</h1>
 <div id="audioProgress" class="load">${loadingText(j)}</div>
 <div id="meter" aria-hidden="true">${'<i></i>'.repeat(27)}</div>
 <p class="transline" lang="zh-CN" id="partial">${esc(j.partial||s.phrases.at(-1))}</p>
 <div id="livewords">${j.latest?.length?cards(j.latest):recent(s)}</div>
 <p class="note">${j.phase==='error'?esc(j.error):j.phase==='paused'?(s.phrases.length?'Результаты доступны в истории.':'Речь не обнаружена. Поднесите микрофон ближе и попробуйте ещё раз.'):j.phase==='listening'?'Говорите по-китайски. Делайте паузы между фразами.':j.phase==='finishing'?'Обрабатываю последние слова…':`При первом запуске загрузится около ${preference()==='zipformer'?100:50} МБ. Аудио останется на устройстве.`}</p>
 <div class="liveactions">${j.phase==='listening'?submit('pause','Пауза',Pause,'white')+submit('finish','Завершить',Square):j.phase==='finishing'?'':j.phase==='paused'||j.phase==='error'?submit('retry',j.phase==='paused'?'Продолжить':'Повторить',RotateCcw,'lime')+(j.phase==='error'&&j.zipFailure?submit('retryLight','Использовать Vosk',null,'white'):'')+submit('end',s.phrases.length?'К результатам':'На главную',null,'white'):submit('end','Отменить',X,'white')}</div>
 </div></main>`
 if(prior){
  prior.style.removeProperty('--voice-level')
  $('.orb').replaceWith(prior)
 }else if(j.type==='mic'){
  window.scrollTo(0,0)
  arriveAtMic($('.orb'),start,core?.querySelector('svg'))
 }
}
const recent=s=>s.words.length?cards(s.words.slice(-5)):''
const loadingText=j=>j.phase==='listening'||j.phase==='paused'?clock(j.s.duration):j.phase==='loading'&&Number.isFinite(j.percent)?`<progress max="100" value="${j.percent}"></progress><small>${j.percent}%</small>`:''
function updateVoiceLevel(j,value){
 if(j.phase==='listening')drawSignal($('.live-body'),j.signal,value)
}
function abandon(){
 const j=job
 if(j)updateVoiceLevel(j,0)
 job=null
 if(j)j.dispose?.()
}
function end(){
 const j=job
 if(!j)return
 if(j.phase==='listening')return pause(true)
 if(j.phase==='finishing')return
 abandon()
 location.replace('#'+(j.s.phrases.length?'detail/'+j.s.id:j.type==='offline'?'profile':'home'))
}
function failure(j,e){
 if(job!==j)return
 j.zipFailure=preference()==='zipformer'&&Boolean(e.asrModelError);j.dispose?.();j.phase='error';j.msg=j.type==='mic'?'Не удалось начать':'Не удалось распознать'
 j.error=({NotAllowedError:'Доступ к микрофону закрыт. Разрешите его в настройках сайта.',NotFoundError:'Микрофон не найден. Проверьте подключение.',NotReadableError:'Микрофон занят другим приложением.',TypeError:'Не удалось получить аудио или модель. Проверьте подключение.'})[e.name]||e.message||'Обновите страницу и повторите.'
 renderLive()
}
async function pause(finish=false){
 const j=job
 if(!j||j.phase!=='listening')return
 j.phase='finishing';j.msg='Завершаю распознавание';renderLive()
 try{
   j.s.duration=j.offset+await j.halt()
   if(job!==j)return
   if(j.s.phrases.length)save(true)
   j.phase='paused';j.msg='На паузе';j.partial=''
   if(finish&&j.s.phrases.length)end()
   else renderLive()
 }catch(e){failure(j,e)}
}
async function begin(type='mic',source=null,reuse=null){
 close();abandon()
 const s=retryState(reuse)||makeSession(type,type==='mic'?recordingTitle(Date.now()):type==='practice'?topics[source][1]:source?.name||'Аудио')
 const replay=!!(reuse&&s!==reuse&&session(s.id));
 const j=job={type,s,source,phase:'loading',msg:'Подготовка',percent:0,partial:'',offset:s.duration,signal:makeSignal()}
 if(route()!=='listen')location.hash='listen'
 renderLive();window.scrollTo(0,0)
 const ev={
  cleanup(fn){j.dispose=fn},
  cancelled:()=>j!==job||j.phase==='error',
  interrupted:()=>{if(job===j)pause()},
  error:e=>failure(j,e),
  status(msg,percent){
   if(job!==j)return
   j.msg=msg;j.percent=percent
   const status=$('#status'),progress=$('#audioProgress')
   if(status&&status.textContent!==msg)status.textContent=msg
   const bar=progress?.querySelector('progress')
   if(bar&&j.phase==='loading'&&Number.isFinite(percent)){
    if(bar.value!==percent){bar.value=percent;progress.querySelector('small').textContent=percent+'%'}
   }else if(progress)progress.innerHTML=loadingText(j)
  },
  level(v,t){
   if(job!==j)return
   s.duration=j.offset+t
   updateVoiceLevel(j,v)
   const timer=$('#audioProgress'),time=clock(s.duration)
   if(timer&&timer.textContent!==time)timer.textContent=time
  },
  partial(line){
   if(job!==j)return
   j.partial=line.replace(/\s+/g,'')
   if($('#partial'))$('#partial').textContent=j.partial||s.phrases.at(-1)||''
  },
  line(text){
   if(job!==j||!/\p{Script=Han}/u.test(text))return
   j.latest=add(s,text,data.skip)
   if(!replay){if(!session(s.id))data.sessions.unshift(s);save(true)}
   ev.partial('')
   const region=$('#livewords')
   if(region){
    region.innerHTML=j.latest.length?cards(j.latest):recent(s)
    if(j.latest.length&&j.type==='mic')revealCards(region)
   }
  }
 }
 try{
   if(type==='offline'){
     await prepare(ev.status,ev.cancelled)
     if(job===j){
       const offline=await savedOffline(preference());if(job!==j)return
       end();toast(offline?'Модель сохранена для работы без сети.':'Модель готова, но для следующего запуска может потребоваться интернет.')
     }
   }else if(type==='mic'){
     j.halt=await record(ev)
     if(job!==j)return
     j.phase='listening';j.msg='Слушаю…';renderLive()
   }else{
     let blob=source
     if(type==='practice'){
       const res=await fetch(lessonAudioPath(topics[source][0],data.voiceGender))
       if(!res.ok)throw new Error('Запись недоступна.')
       blob=await res.blob()
     }
     if(job!==j)return
     s.duration=await decode(blob,ev)||0
     if(job!==j||j.phase==='error')return
     if(!s.phrases.length)throw new Error('Китайская речь не обнаружена. Выберите более чёткую запись без фоновой музыки.')
     if(replay)completeReplay(data.sessions,s)
     save(true);end()
   }
 }catch(e){failure(j,e)}
}
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&job?.phase==='listening')pause()
})
window.addEventListener('pagehide',()=>{stopPlay();if(job)abandon()})
window.addEventListener('pageshow',e=>{if(e.persisted&&!job&&route()==='listen')navigate('home')})
function advanceDaily(direction){
 const panel=$('#daily')
 if(!panel)return
 dayShift=(dayShift+(direction==='prev'?-1:1)+perDay)%perDay
 refreshDaily(direction)
}
let dailyGesture=null,suppressDailyClickUntil=0
function cancelDaily(e){
 const g=dailyGesture
 if(!g||(e?.pointerId!=null&&g.pointer!==e.pointerId))return
 dailyGesture=null
 returnWord(g.face)
}
document.addEventListener('pointerdown',e=>{
 if(e.isPrimary===false||e.button!==0){cancelDaily();return}
 suppressDailyClickUntil=0
 cancelDaily()
 const panel=e.target.closest('.daily')
 if(!panel||e.target.closest('button,a,input,select,textarea,[contenteditable]'))return
 dailyGesture={pointer:e.pointerId,x:e.clientX,y:e.clientY,panel,face:panel.querySelector('.wordface:not(.daily-out)'),axis:null}
})
document.addEventListener('pointermove',e=>{
 const g=dailyGesture
 if(!g||g.pointer!==e.pointerId)return
 const dx=e.clientX-g.x,dy=e.clientY-g.y
 if(!g.axis&&Math.max(Math.abs(dx),Math.abs(dy))>=8){
  if(Math.abs(dx)<=Math.abs(dy)*1.25){cancelDaily();return}
  g.axis='x'
  try{g.panel.setPointerCapture(e.pointerId)}catch{}
 }
 if(g.axis==='x'){
  if(e.cancelable)e.preventDefault()
  dragWord(g.face,dx)
 }
},{passive:false})
document.addEventListener('pointerup',e=>{
 const g=dailyGesture
 if(!g||g.pointer!==e.pointerId)return
 dailyGesture=null
 const direction=swipeDirection(e.clientX-g.x,e.clientY-g.y)
 if(!g.face?.isConnected||!direction){returnWord(g.face);return}
 suppressDailyClickUntil=performance.now()+400
 advanceDaily(direction)
})
for(const event of ['pointercancel','lostpointercapture'])document.addEventListener(event,cancelDaily)
window.addEventListener('blur',cancelDaily)
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelDaily()})
function toggleDaily(){
 const zh=current()
 let w=words().find(x=>x.zh===zh&&x.marked)||words().find(x=>x.zh===zh)
 if(!w){
  const s=manual('day','Слова дня')
  w=add(s,zh,[])[0]
 }
 w.marked=!w.marked;save(true);updateDailyBookmark()
 pulse($('[data-do="daily"] svg'))
 $('.homegrid .progress').outerHTML=progress()
 refreshReviewCount()
 toast(w.marked?'Слово добавлено в словарь':'Отметка снята')
}
function handle(cmd,id,el){
 const w=id&&['delete','edit','mark'].includes(cmd)?word(id):null
 switch(cmd){
 case 'go':close();navigate(id);break
 case 'close':close();break
 case 'settings':settings();break
 case 'language':pop('Китайский язык',`<div class="sample">${flag}<div><strong>Путунхуа <span class="native-name" lang="zh-CN">普通话</span></strong><small>Упрощённые иероглифы</small></div>${icon(Check)}</div><p>KeyFlow распознаёт речь на стандартном китайском языке и показывает произношение с тонами.</p>${submit('settings','Настроить словарь',Settings2,'dark full')}`);break
 case 'help':pop('Как это работает','<p>Произносите по одной фразе на китайском. После паузы появятся текст и до пяти ключевых слов. Повторы увеличат счётчик. Ошибки в карточках можно исправить вручную.</p><p>Модель работает на устройстве. Во время записи держите вкладку открытой. Записывайте других только с их согласия.</p>');break
 case 'defaults':$('#skip').value=stop.join(' ');break
 case 'saveSettings':setEngine(document.querySelector('input[name=asrEngine]:checked')?.value);data.pinyin=$('#pin').checked;data.reduceMotion=$('#motion').checked;syncMotionPreference();data.skip=$('#skip').value.trim().split(/[\s,，、]+/).filter(Boolean);save();close();render(false);break
 case 'install':install();break
 case 'explore':
  $('.practice h2').focus({preventScroll:true})
  $('#home-materials').scrollIntoView({block:'start',behavior:document.documentElement.dataset.motion==='full'?'smooth':'instant'})
  break
 case 'listen':begin('mic');break
 case 'offline':begin('offline');break
 case 'pause':pause();break
 case 'finish':pause(true);break
 case 'retryLight':setEngine('vosk');begin(job.type,job.source,job.s);break
 case 'retry':begin(job.type,job.source,job.s);break
 case 'end':end();break
 case 'file':file.click();break
 case 'text':inputText();break
 case 'review':startReview(words(),true);break
 case 'reviewAll':startReview(words());break
 case 'lookup':lookupTerm(id);break
 case 'take':takeTerm(id);break
 case 'translate':wordEditor(null,param(),id);break
 case 'backup':backupDialog();break
 case 'backupSave':downloadCopy();break
 case 'filteredReview':startReview(visible().flatMap(s=>s.words));break
 case 'sessionReview':startReview(session(id).words);break
 case 'return':navigate(prev,false);break
 case 'flip':flipReview();break
 case 'again':case 'know':{
  if(!flip||!deck.length)return
  const outgoing=departingCard(cmd),cur=deck.shift()
  rate(words(),cur.zh,cmd==='know',dateKey())
  if(cmd==='again'){missed.add(cur.zh);deck.push(cur)}
  save(true);flip=false;render(false,cmd)
  $('.review-card')?.focus({preventScroll:true})
  showDepartingCard(outgoing);break
 }
 case 'practice':pop('Все уроки',`<div class="lessons">${lessonRows(6)}</div>`,'lesson-modal');break
 case 'example':example(id);break
 case 'analyze':begin('practice',Number(id));break
 case 'play':voices.lesson(topics[id][0]);break
 case 'previewVoice':voices.lesson('station','preview');break
 case 'prev':case 'next':{const focused=el===document.activeElement;advanceDaily(cmd);if(focused)$('[data-do='+cmd+']')?.focus({preventScroll:true});break}
 case 'daily':toggleDaily();break
 case 'speak':speak(id);break
 case 'add':wordEditor(null,id);break
 case 'edit':wordEditor(w);break
 case 'avatar':chooseAvatar();break
 case 'sessions':chooseSession();break
 case 'editName':inputName(null);break
 case 'rename':inputName(session(id));break
 case 'copy':navigator.clipboard?.writeText(session(id).phrases.join('。')).then(()=>toast('Текст скопирован')).catch(()=>toast('Скопируйте текст вручную.'));break
 case 'delete':{
  if(!confirm('Удалить «'+w.zh+'» из этой сессии?'))return
  const s=owner(id);s.words=s.words.filter(x=>x.id!==id)
  if(!s.words.length&&['manual','day'].includes(s.type))data.sessions=data.sessions.filter(x=>x.id!==s.id)
  save();close();render(false);break
 }
 case 'deleteSession':{
  if(!confirm('Удалить сессию «'+sessionTitle(session(id))+'» и все её слова?'))return
  data.sessions=data.sessions.filter(s=>s.id!==id);filter='';save();navigate('history');break
 }
 case 'mark':{
  if(!w)break
  w.marked=!w.marked;save()
  if(marked&&route()==='words'&&!w.marked){$('#results').innerHTML=wordResults();break}
  el.classList.toggle('saved',w.marked)
  el.setAttribute('aria-label',w.marked?'Снять отметку':'Отметить')
  pulse(el.querySelector('svg'));break
 }
 case 'marked':marked=!marked;el.classList.toggle('saved',marked)
  el.setAttribute('aria-pressed',String(marked));$('#results').innerHTML=wordResults();pulse(el.querySelector('svg'));break
 case 'export':exportDialog(id?[session(id)]:visible());break
 case 'exportAll':exportDialog(data.sessions);break
 case 'csv':case 'tsv':download(cmd==='tsv');break
 }
}
file.addEventListener('change',()=>{const f=file.files[0];file.value='';if(f)begin('file',f)})
document.addEventListener('click',e=>{if(e.detail!==0&&suppressDailyClickUntil>performance.now()&&e.target.closest('.daily')){suppressDailyClickUntil=0;e.preventDefault();return}const el=e.target.closest('button[data-do]');if(!el)return;const [cmd,id]=el.dataset.do.split(':');handle(cmd,id,el)})
document.addEventListener('input',e=>{if(e.target.id==='query'){query=e.target.value;$('#results').innerHTML=wordResults()}})
document.addEventListener('change',e=>{if(e.target.matches('input[name=voiceGender]')){voices.setGender(e.target.value);voices.preload();data.voiceGender=voices.gender;save();if(!job)render(false);if($('#voice-status'))$('#voice-status').textContent=''}})
if('serviceWorker' in navigator&&window.isSecureContext){
 // The preload above can run before the first worker takes control. Once
 // claimed, cache just the currently selected bank for subsequent offline use.
 navigator.serviceWorker.addEventListener('controllerchange',()=>{fetch('./voice-'+voices.gender+'.json').catch(()=>{})})
 navigator.serviceWorker.register('./sw.js').catch(()=>toast('Офлайн-режим недоступен в этом браузере.'))
}
syncCalendar()
if(route()==='listen'||route()==='review')history.replaceState(null,'','#home')
render()
if(readError)toast('Хранилище браузера недоступно. Данные могут не сохраниться.')

