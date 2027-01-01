// Local calendar days, including across daylight saving and year boundaries.
const gaps=[1,3,7,14,30,60]
export function shiftDay(day,days){
 const date=new Date(day+'T00:00:00Z')
 date.setUTCDate(date.getUTCDate()+days)
 return date.toISOString().slice(0,10)
}
const due=(word,day)=>!word.review||word.review.due<=day
export function intervalDays(word,day){
 if(!due(word,day))return Math.round((Date.parse(word.review.due)-Date.parse(day))/86400000)
 return gaps[Math.min(word.review?.level||0,gaps.length-1)]
}
// A word has one schedule. The individual examples, glosses and bookmarks
// still belong to their original sessions. Keep pre-schedule stars and flags.
export function syncLearning(words){
 const recent=new Map(),legacy=new Set()
 for(const w of words){
  if(w.review&&(!recent.has(w.zh)||recent.get(w.zh).at<w.review.at))recent.set(w.zh,w.review)
  if(w.known)legacy.add(w.zh)
 }
 for(const w of words){
  const review=recent.get(w.zh)
  if(review)w.review=review
  w.known=review?review.level>0:legacy.has(w.zh)
 }
}
export function reviewList(words,day,all=false){
 const unique=new Map()
 for(const w of words){
  if(!all&&!due(w,day))continue
  const old=unique.get(w.zh)
  if(!old||(!old.marked&&w.marked)||(!!old.marked===!!w.marked&&(!old.ru&&w.ru)))unique.set(w.zh,w)
 }
 return [...unique.values()].sort((a,b)=>
  (a.review?.due||'9999').localeCompare(b.review?.due||'9999')||
  Number(!!b.marked)-Number(!!a.marked)||Number(!!a.known)-Number(!!b.known)||b.num-a.num)
}
export function rate(words,zh,remembered,day,now=Date.now()){
 const matching=words.filter(w=>w.zh===zh)
 if(!matching.length)return
 const w=matching[0]
 if(remembered&&!due(w,day))return // optional practice cannot skip a scheduled step
 const review=remembered
  ?{level:Math.min((w.review?.level||0)+1,gaps.length),due:shiftDay(day,intervalDays(w,day)),at:now}
  :{level:0,due:day,at:now}
 for(const copy of matching){copy.known=remembered;copy.review=review}
}
export function whenNext(words,day){
 let first=null
 for(const {review} of words){
  if(review?.due>day&&(!first||review.due<first))first=review.due
 }
 return first
}
