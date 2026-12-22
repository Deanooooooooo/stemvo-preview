// The ribbon further down the page: the phone line, the agency's colour and
// the ending. They share the hero's WebGL context and copy each frame to a
// plain canvas in their own section. Nothing runs once a scene has settled.
import levels from './levels.js'
import {route,weave,weaver,paint,material,house} from './thread.js'
const clamp=x=>Math.max(0,Math.min(1,x))
const smooth=x=>clamp(x)**2*(3-2*clamp(x))
const mix=(a,b,t)=>a+(b-a)*t
const $=(s,r=document)=>r.querySelector(s)

function box(el,root){
  // Offsets ignore the entry animation's transform.
  let x=0,y=0
  for(let e=el;e&&e!==root;e=e.offsetParent){x+=e.offsetLeft;y+=e.offsetTop}
  return {l:x,t:y,w:el.offsetWidth,h:el.offsetHeight,r:x+el.offsetWidth,b:y+el.offsetHeight}
}
function canvas(section,name){
  const el=document.createElement('canvas')
  el.className='thread '+name;el.setAttribute('aria-hidden','true')
  section.append(el)
  return el
}
let gl,thread,mark
// Loudness between two 60 Hz readings, softened over its neighbours, 0..1.
function level(track,x,reach){
  const k=Math.floor(x),u=x-k
  let sum=0,all=0
  for(let n=-reach;n<=reach;n++){
    const w=reach+1-Math.abs(n)
    sum+=w*mix(track[k+n]||0,track[k+n+1]||0,u);all+=w
  }
  return sum/all/255
}
let frame=0,last=0,swing=0,seenY=scrollY
const trail=new Float32Array(24)
// Scroll speed arrives later further along the strip, so it swings with weight.
const sway=s=>trail[Math.round(clamp(s)*23)]

/* 1. The phone line */
const how=$('#how')
const call={el:canvas(how,'line'),section:how,tip:0,said:-1,from:0}
const feed=[...how.querySelectorAll('.cc-feed li')]
const okay=feed.findIndex(li=>li.classList.contains('cc-ok'))
call.layout=()=>{
  const W=how.clientWidth,c=box($('.callcard',how),how),slot=box($('#calTarget'),how)
  const top=c.t-(innerWidth>1080?112:72),x0=c.l+c.w*.3
  const lane=W-c.r,B=Math.max(9.5,Math.min(27,lane*.2)),A=B*.86
  const words=document.createRange();words.selectNodeContents($('.booked',how))
  const text=box($('.cal-state',how),how).l+words.getBoundingClientRect().width
  const sy=slot.t+slot.h/2,tip=Math.max(text+16,slot.r-190),out=c.r+Math.min(lane*.5,116)
  call.region={x:x0,y:top,w:W-x0,h:slot.b+70-top}
  const gap=c.t-top,P=(x,y,b,a)=>[x-x0,y-top,b,a]
  const b0=Math.min(B,gap*.17)
  call.path=route([
    P(W+B*5,c.t-gap*.62,b0,b0),P(c.r-c.w*.05,c.t-gap*.5,b0,b0),
    P(c.r-c.w*.27,c.t-gap*.12,b0,b0),P(c.r-c.w*.21,c.t+c.h*.11,B,A),
    P(out-8,c.t+c.h*.29,B,A),P(c.r+Math.min(24,lane*.06),c.t+c.h*.46,B,A),
    P(out,sy-Math.max(92,c.h*.15),B,A),P(mix(c.r,out,.66),sy-19,mix(B,11,.45),A*.5),
    P(slot.r-4,sy,10.5,0),P(mix(slot.r,tip,.5),sy,10.5,0),P(tip,sy,10.5,0)])
  const h=p=>p[0]+x0
  call.under=call.path.first(p=>p[1]+top>c.t+30)
  call.turn=call.path.last(p=>h(p)>c.r+Math.min(lane*.32,70))
  call.mask={card:[(c.l+c.r)/2-x0,(c.t+c.b)/2-top,c.w/2,c.h/2],corner:22,front:call.turn}
  call.pitch=Math.max(230,B*23)
  // Twist so that the violet strip is square in front as it enters the slot.
  call.lock=call.path.last(p=>h(p)>slot.r+6)
  call.card=c
}
call.step=(dt,now,still)=>{
  const top=call.card.t+how.getBoundingClientRect().top
  let shown=0;while(shown<feed.length&&feed[shown].classList.contains('show'))shown++
  if(shown!==call.said){
    const li=feed[shown-1]
    if(shown>call.said&&call.said>=0&&li&&!li.classList.contains('cc-ev')){
      call.who=li.classList.contains('cc-a')?0:1
      call.from=now;call.cut=30+shown*41
    }
    if(shown<call.said)call.from=0
    call.said=shown
  }
  const start=innerHeight*.55,end=-call.card.h*.25,p=(start-top)/(start-end)
  const arrive=smooth((innerHeight*1.02-top)/(innerHeight*.47))
  // The end waits at the card's edge until the script says "Booked".
  const wait=mix(call.under,call.turn,smooth(p/((okay+1)/(feed.length+1))))
  const goal=still||shown>okay?1:p<0?call.under*arrive:Math.min(wait,call.turn)
  call.tip=still?1:mix(call.tip,goal,1-Math.exp(-dt*(goal===1?4.6:8)))
  if(Math.abs(call.tip-goal)<.0004)call.tip=goal
  const age=now-call.from,talking=call.from&&age<2.9
  const voice=(s,m)=>{
    if(!talking)return 0
    // Mila's voice runs out along the line, the caller's runs in.
    const t=age-.42*(call.who?s/call.tip:1-s/call.tip),v=level(levels.nl,call.cut+t*60,2)
    if(t<0||t>2.45)return 0
    return v*smooth(t*7)*smooth((2.45-t)*4)*(m===call.who?1:.42)*smooth((call.tip-s)*9)*smooth((call.lock+.01-s)*12)
  }
  // The twist travels with the end of the line, as if the line were being pulled in.
  const knot=call.tip-(1-call.lock)*smooth((call.tip-call.turn)/(1-call.turn))
  weave(call.path,{tip:call.tip,tuck:26,gather:call.pitch*.3,pitch:call.pitch,feed:knot*call.path.length/call.pitch*6.2832,clock:talking?age:0,sound:voice,
    sway:s=>sway(s)*smooth((1-s)*5),colour:(s,m)=>house[m]})
  return call.tip!==goal||talking
}

/* 2. The agency's colour */
const studio=$('#white-label')
const brand={el:canvas(studio,'brand'),section:studio,tip:0,waves:[],base:house}
const app=$('#appWindow'),row=$('#swatches')
brand.layout=()=>{
  const W=studio.clientWidth,a=box(app,studio),dots=[...row.children].map(b=>box(b,studio))
  const y=dots[0].t+dots[0].h/2,x=dots[0].l,e=dots.at(-1).r
  const top=Math.min(a.t-190,y-90),P=(px,py,b,s)=>[px,py-top,b,s]
  const beads=[P(-40,y+4,6,0),P(x,y,6,0),P(e+4,y,6,0)]
  let rest
  if(a.l>e)rest=[
    P(mix(e,a.l,.62),y-4,14,13),P(a.l+70,y-50,31.5,30.5),P(a.l+a.w*.24,a.t-14,36,35),
    P(a.l+a.w*.47,a.t-92,37.5,36.5),P(a.l+a.w*.72,a.t+10,36.5,35.5),P(a.r-46,a.t+a.h*.42,34,33),
    P(a.r+44,a.t+a.h*.8,33,32),P(W+140,a.b+66,33,32)]
  else if(W>=900)rest=[
    P(W*.5,y+2,16.5,15.5),P(W*.73,y+22,32.5,31.5),P(W*.86,mix(y,a.t,.42),36,35),P(W*.74,a.t-46,36,35),
    P(W*.56,a.t+70,36,35),P(W*.5,a.b-70,32.5,31.5),P(W*.62,a.b+46,25.5,24.5),P(W+120,a.b+30,26.5,25.5)]
  else rest=[
    P(e+34,y,7,2),P(W+60,y+8,11,5),P(W+130,mix(y,a.t,.5),12.5,11.5),P(W+50,a.t-40,11.5,10.5),
    P(W*.72,a.t-32,12,11),P(W*.45,a.t+50,14,13),P(W*.4,a.b-50,14,13),P(W*.6,a.b+34,12,11),P(W+70,a.b+26,12.5,11.5)]
  brand.region={x:0,y:top,w:W,h:a.b+(a.l>e?170:100)-top}
  brand.path=route([...beads,...rest])
  brand.stops=dots.map(d=>brand.path.near(d.l+d.w/2,y-top))
  brand.meets=brand.path.first(p=>p[0]>a.l+4&&p[0]<a.r&&p[1]+top>a.t+4&&p[1]+top<a.b)
  brand.mask={card:[(a.l+a.r)/2,(a.t+a.b)/2-top,a.w/2,a.h/2],corner:18,front:9}
  brand.pitch=W>900?560:300
  brand.win=a
  brand.first=W<900||a.l<e?y:a.t
}
const pass=1.25
// How far the colour has run, both ways from the swatch it came from.
const reach=age=>1.12*(1-(1-clamp(age/pass))**1.7)
brand.pick=(hex,i,now)=>{
  brand.waves.push({paint:hex==='#4C1E62'?house:material(hex),hex,s:brand.stops[i],t:now})
}
brand.step=(dt,now,still)=>{
  const top=brand.first+studio.getBoundingClientRect().top
  const goal=still?1:smooth((innerHeight*.98-top)/(innerHeight*.62))
  brand.tip=still?1:mix(brand.tip,goal,1-Math.exp(-dt*6))
  if(Math.abs(brand.tip-goal)<.0004)brand.tip=goal
  for(const w of brand.waves){
    w.r=still?2:reach(now-w.t)
    if(!w.met&&w.r>Math.max(0,brand.meets-w.s)){w.met=true;app.style.setProperty('--accent',w.hex)}
  }
  while(brand.waves[0]?.r>=1.1){brand.base=brand.waves.shift().paint}
  const colour=(s,m)=>{
    let c=brand.base[m]
    for(const w of brand.waves){
      const t=smooth((w.r-Math.abs(s-w.s))/.075+.5)
      if(t>0)c=c.map((v,k)=>mix(v,w.paint[m][k],t))
    }
    return c
  }
  const swell=s=>{
    let k=0
    for(const w of brand.waves)k+=Math.exp(-(((Math.abs(s-w.s)-w.r)/.05)**2))*smooth((s-brand.stops.at(-1))*20)
    return .22*Math.min(1,k)
  }
  const drift=still?0:clamp((innerHeight-top)/(innerHeight*1.6))
  weave(brand.path,{tip:brand.tip,pitch:brand.pitch,feed:drift*1.5,clock:0,colour,swell,
    sway:s=>sway(s)*smooth((s-brand.stops.at(-1))*8)})
  return brand.tip!==goal||brand.waves.length>0
}
row.addEventListener('brand',event=>{
  if(!brand.path)return
  event.preventDefault()
  const {colour,index}=event.detail
  if(!thread){brand.waves.push({paint:colour==='#4C1E62'?house:material(colour),hex:colour,s:0,t:0});still(brand);return}
  brand.pick(colour,index,performance.now()/1000)
  wake()
})

/* 3. The ending */
const closer=$('#start'),orb=$('#orb'),player=$('#player')
const ending={el:document.createElement('canvas'),section:closer,p:0}
ending.el.className='thread fold';ending.el.setAttribute('aria-hidden','true')
$('.mesh',closer).after(ending.el)
const signal=new Float32Array(32)
ending.layout=()=>{
  const o=box(orb,closer),W=closer.clientWidth,h=o.h+Math.min(2*o.t,130)
  ending.size=o.h*.94
  ending.region={x:0,y:o.t+o.h/2-h/2,w:W,h}
  ending.mid=o.t+o.h/2
}
ending.step=(dt)=>{
  const y=(ending.mid+closer.getBoundingClientRect().top)/innerHeight
  const goal=2.42+1.56*clamp((1.02-y)/.44)
  ending.p=ending.p?mix(ending.p,goal,1-Math.exp(-dt*7)):goal
  if(Math.abs(ending.p-goal)<.0006)ending.p=goal
  const on=!player.paused&&player.src.includes('greet2-en')
  let loud=0
  for(let i=0;i<32;i++){
    // A slower run along the strip than in the hero: the closed mark leans
    // and stretches with the voice instead of wrinkling.
    const v=on?level(levels.en,60*player.currentTime-i*.42,3):0
    signal[i]=mix(signal[i],v*1.9,1-Math.exp(-dt*(v>signal[i]?24:9)))
    if(signal[i]<.0008)signal[i]=0
    loud=Math.max(loud,signal[i])
  }
  return ending.p!==goal||on||loud>0
}
ending.draw=(w,h,pw,ph)=>mark(w,h,ending.size,ending.p,ending.p,signal,pw,ph)
player.addEventListener('play',wake)

const scenes=[call,brand,ending]
function room(scene){
  const {x,y,w,h}=scene.region,s=scene.el.style
  scene.ratio=Math.min(Math.max(devicePixelRatio,1.5),1.8,Math.sqrt(2.5e6/(w*h)))
  s.left=x+'px';s.top=y+'px';s.width=w+'px';s.height=h+'px'
  scene.el.width=Math.round(w*scene.ratio);scene.el.height=Math.round(h*scene.ratio)
  scene.g=scene.el.getContext('2d')
}
function visible(scene){
  const r=scene.el.getBoundingClientRect()
  return r.bottom>-40&&r.top<innerHeight+40
}
function show(scene){
  const {w,h}=scene.region,pw=scene.el.width,ph=scene.el.height
  if(gl.canvas.width<pw||gl.canvas.height<ph){
    gl.canvas.width=Math.max(gl.canvas.width,pw);gl.canvas.height=Math.max(gl.canvas.height,ph)
  }
  if(scene.draw)scene.draw(w,h,pw,ph)
  else thread(w,h,pw,ph,scene.mask)
  scene.g.clearRect(0,0,pw,ph)
  scene.g.drawImage(gl.canvas,0,gl.canvas.height-ph,pw,ph,0,0,pw,ph)
}
function still(scene){
  if(scene===ending)return
  scene.step(0,1,true)
  scene.g.setTransform(1,0,0,1,0,0)
  scene.g.clearRect(0,0,scene.el.width,scene.el.height)
  scene.g.setTransform(scene.ratio,0,0,scene.ratio,0,0)
  paint(scene.g,scene.mask)
}
function tick(ms){
  const now=ms/1000,dt=Math.min(.1,last?now-last:.016)
  last=now;frame=0
  const speed=(scrollY-seenY)/dt;seenY=scrollY
  swing=mix(swing,Math.max(-15,Math.min(15,speed*.011)),1-Math.exp(-dt*7))
  if(Math.abs(swing)<.03)swing=0
  trail.copyWithin(1,0);trail[0]=swing
  let busy=trail.some(v=>v)
  for(const scene of scenes){
    if(!visible(scene))continue
    busy=scene.step(dt,now)||busy
    show(scene)
  }
  if(busy&&scenes.some(visible))frame=requestAnimationFrame(tick)
  else {last=0;trail.fill(0)}
}
function wake(){
  if(thread&&!frame&&scenes.some(visible)){
    if(!last)seenY=scrollY
    frame=requestAnimationFrame(tick)
  }
}
function arrange(){
  for(const scene of scenes){scene.layout();room(scene)}
  if(thread){last=0;wake()}
  else {still(call);still(brand)}
}
// Called by scene.js with the hero's context, or with nothing for the still page.
export function ribbons(context,surface){
  cancelAnimationFrame(frame);frame=0
  gl=context;mark=surface;thread=gl?weaver(gl):null
  document.documentElement.classList.toggle('threads',!!gl)
  for(const w of brand.waves)app.style.setProperty('--accent',w.hex)
  if(brand.waves.length)brand.base=brand.waves.at(-1).paint
  brand.waves=[]
  document.fonts.ready.then(arrange)
}
addEventListener('scroll',wake,{passive:true})
// Paths are relative to their own section, so only its size matters.
const watch=new ResizeObserver(()=>{if(brand.path)arrange()})
for(const {section} of scenes)watch.observe(section)
