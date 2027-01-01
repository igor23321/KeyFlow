const uiBase='./speech/zip-v1/'
export const selectedEngine=value=>value==='zipformer'?'zipformer':'vosk'
export const preference=()=>{try{return selectedEngine(localStorage.getItem('kf-asr-engine'))}catch{return 'vosk'}}
let boot=null,engine=null,counter=0
export function setEngine(value){value=selectedEngine(value);try{localStorage.setItem('kf-asr-engine',value)}catch{}if(value!=='zipformer')shutdownZip();return value}
const cancelledError=()=>new DOMException('Загрузка отменена','AbortError')
export function shutdownZip(){const old=engine;engine=null;old?.terminate();boot?.abort()}
export function loadZip(status=()=>{},cancelled=()=>false){
 if(engine)return Promise.resolve(engine)
 if(boot){boot.abort()}
 let abort;const b={abort:()=>abort?.()};boot=b
 return new Promise((ok,no)=>{
  let w,timer,watch,idle;let active,invalid=false,online=false
  function end(e){if(invalid)return;invalid=true;clearTimeout(timer);clearTimeout(idle);clearInterval(watch);w?.terminate();if(boot===b)boot=null;if(engine===holder)engine=null;if(active){const s=active;active=null;s.error(e)}if(!online){if(e.name!=='AbortError')e.asrModelError=true;no(e)}}
  const holder={kind:'zipformer',terminate(){end(cancelledError())},open(events){
    if(invalid)throw Error('Распознавание нужно загрузить снова.')
    clearTimeout(idle);const id=++counter;let pending=0,pendingSamples=0,ended=false,resolve,reject,stall
    function close(){if(ended)return;ended=true;clearTimeout(stall);if(active?.id===id)active=null;pending=0;pendingSamples=0;w.postMessage({type:'release',id});if(!invalid)idle=setTimeout(()=>end(cancelledError()),120000)}
    const s={id,error(e){clearTimeout(stall);if(reject)reject(e);else events.error(e)},on(d){if(ended)return
      if(d.type==='ack'){pending=Math.max(0,pending-1);pendingSamples=Math.max(0,pendingSamples-d.count)}
      if(d.type==='line')events.line(d.text)
      if(d.type==='partial')events.partial?.(d.text)
      if(d.type==='complete'){clearTimeout(stall);resolve?.()}
    }};if(active)throw Error('Уже идёт распознавание.');active=s;w.postMessage({type:'start',id})
    return {feed(buf){if(ended)return;if(pendingSamples>16000*16){end(Error('Устройство не успевает распознавать речь. В настройках можно выбрать лёгкую модель.'));return}const samples=buf.slice();pending++;pendingSamples+=samples.length;w.postMessage({type:'feed',id,samples},[samples.buffer])},queued:()=>pending,finish:()=>new Promise((res,rej)=>{if(ended||invalid)return rej(cancelledError());resolve=res;reject=rej;stall=setTimeout(()=>end(Error('Распознавание не отвечает.')),60000);w.postMessage({type:'finish',id})}),release(){if(reject)reject(cancelledError());close()}}
  }}
  function resetTimer(){clearTimeout(timer);timer=setTimeout(()=>end(Error('Распознавание не загрузилось. Проверьте подключение.')),120000)}
  abort=()=>end(cancelledError());try{if(cancelled())return abort();if(!globalThis.WebAssembly||!globalThis.Worker||!globalThis.crypto?.subtle)throw Error('Устройство не поддерживает эту модель. В настройках можно выбрать лёгкую.')
   w=new Worker(uiBase+'worker.js');w.onerror=e=>end(Error(e.message||'Модуль недоступен. В настройках можно выбрать лёгкую модель.'));w.onmessageerror=()=>end(Error('Ошибка обмена с распознаванием.'))
   w.onmessage=({data:d})=>{if(invalid)return;if(d.type==='loading'){resetTimer();status(d.value<95?'Загружаю точную модель':'Подготавливаю распознавание',d.value)}else if(d.type==='ready'){clearTimeout(timer);clearInterval(watch);boot=null;online=true;engine=holder;idle=setTimeout(()=>end(cancelledError()),120000);ok(holder)}else if(d.type==='failure')end(Error(d.message));else if(active?.id===d.id)active.on(d)}
   status('Загружаю точную модель',0);watch=setInterval(()=>{if(cancelled())abort()},100);resetTimer();w.postMessage({type:'init'})
  }catch(e){end(e)}
 })
}
export async function savedOffline(value){try{const zip=value==='zipformer',c=await caches.open(zip?'kf-zip-0615-ms1':'kf-cn-022-v1');if(!zip)return(await Promise.all(['engine.js',...['00','01','02','03','04','05'].map(i=>'cn-'+i)].map(n=>c.match(new URL('./speech/'+n,document.baseURI))))).every(Boolean)
 const url=new URL(uiBase,document.baseURI),r=await caches.match(new URL('manifest.json',url));if(!r)return false;const m=await r.json();return(await Promise.all(['worker.js','stream.js','runtime.js','api.js',...Object.values(m.files).flatMap(f=>f.parts.map(p=>p.name))].map(n=>n.endsWith('.bin')?c.match(new URL(n,url)):caches.match(new URL(n,url))))).every(Boolean)}catch{return false}}
