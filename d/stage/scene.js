import './threads.js'
import levels from './levels.js'
const journey=document.querySelector('.journey')
const stage=journey.querySelector('.stage')
const instrument=stage.querySelector('.instrument')
const captions=stage.querySelector('.captions')
const arrival=stage.querySelector('.arrival')
const canvas=instrument.querySelector('canvas')
const greetings=[...captions.children]
const audio=new Audio()
const samples=document.querySelector('#player')
let current=null
function stop(){
  audio.pause()
  if(current)current.querySelector('button').classList.remove('playing')
  current=null
}
audio.onended=stop
samples.addEventListener('play',stop)
for(const card of greetings){
  const data=levels[card.dataset.code]
  // Two halves of the recording sit either side of the city name.
  const label=card.querySelector('.place')
  for(let side=0;side<2;side++){
    const bars=Array.from({length:38},(_,i)=>{
      const start=Math.floor((side*38+i)*data.length/76)
      const peak=Math.max(...data.slice(start,start+4))
      const half=.65+peak/28
      return 'M'+(1+3*i)+' '+(12-half)+'v'+2*half
    })
    label.insertAdjacentHTML(side?'beforeend':'afterbegin','<svg aria-hidden="true" viewBox="0 0 114 24"><path stroke="currentColor" stroke-width="1.6" stroke-linecap="round" d="'+bars.join('')+'"/></svg>')
  }
  const button=card.querySelector('button')
  button.onclick=()=>{
    const same=current===card
    stop()
    if(same)return
    samples.pause()
    document.querySelector('#miniPlayer.show .mp-close')?.click()
    current=card
    audio.src=new URL('../audio/greet2-'+card.dataset.code+'.mp3',import.meta.url)
    audio.play().catch(()=>{if(current===card)stop()})
    button.classList.add('playing')
    update()
  }
}
const clamp=x=>Math.max(0,Math.min(1,x))
const smooth=x=>clamp(x)**2*(3-2*clamp(x))
const mix=(a,b,t)=>a+(b-a)*t
const motion=matchMedia('(prefers-reduced-motion: reduce)')
const narrow=matchMedia('(max-width:940px)')
const copy=document.querySelector('.hero-grid')
const signal=new Float32Array(32)
const reprise=document.querySelector('.reprise')
const orb=document.querySelector('#orb')
let frame,draw,ending=false,visible=false
function fitCanvas(width,height){
  const ratio=Math.min(devicePixelRatio,1.8)
  canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio)
}
function reset(){
  cancelAnimationFrame(frame);frame=0
  journey.classList.remove('live','loading')
  for(const el of [journey,stage,arrival,captions,...greetings]){
    el.removeAttribute('style')
    el.inert=false
  }
  canvas.hidden=true
  visible=false
}
async function start(){
  if(motion.matches)return reset()
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true})
  if(!gl)return reset()
  try{
    draw=await (await import('./surface.js')).surface(gl)
    if(motion.matches)return
    canvas.hidden=false
    journey.classList.replace('loading','live') || journey.classList.add('live')
    resize()
  }catch(error){reset();console.warn('Using still ribbon',error)}
}
let w,h,H,W,X,Y,S,offset,unit,lead,progress,target,previous,last,arrivalY
function resize(){
  if(!journey.classList.contains('live'))return
  captions.style.removeProperty('top')
  stage.style.removeProperty('--cx')
  stage.style.removeProperty('--cy')
  stage.style.removeProperty('--size')
  H=stage.clientHeight;W=stage.clientWidth
  w=instrument.clientWidth;h=instrument.clientHeight
  X=instrument.offsetLeft;Y=instrument.offsetTop
  S=(captions.offsetTop-Y-42)*2
  arrivalY=arrival.offsetTop-arrival.offsetHeight/2+108
  journey.parentElement.style.setProperty('--board-offset', Math.min(0, arrival.offsetTop+arrival.offsetHeight/2+68-H)+'px')
  visible=false
  offset=journey.getBoundingClientRect().top+scrollY
  lead=narrow.matches?0:copy.offsetHeight-90
  unit=Math.min(810,Math.max(490,H*.78))
  journey.style.height=H+lead+unit*4+'px'
  previous=undefined
  progress=undefined
  update()
}
function update(){
  if(!journey.classList.contains('live'))return
  const distance=scrollY-offset
  target=distance<lead? (narrow.matches?Math.max(-1,distance/H):.22*clamp(distance/lead)) : .22+Math.min(3.98,(distance-lead)/unit)
  const r=reprise.getBoundingClientRect()
  const atEnd=r.top<innerHeight && r.bottom>0
  if(!atEnd && (distance<-H||distance>journey.offsetHeight)){
    if(current)stop()
    cancelAnimationFrame(frame);frame=0
    visible=false
    return
  }
  if(atEnd){
    if(current)stop()
    target=2.78+1.23*smooth((innerHeight*.94-r.top-r.height/2)/(innerHeight*.43))
  }
  if(!visible || ending!==atEnd){
    ending=atEnd
    visible=true
    const host=ending?reprise:instrument
    if(canvas.parentElement!==host)host.prepend(canvas)
    fitCanvas(host.clientWidth,host.clientHeight)
    signal.fill(0)
    progress=target
    previous=undefined
  }
  if(!frame)frame=requestAnimationFrame(tick)
}
function tick(now){
  const dt=Math.min(.1,(now-(last||now-16))*.001)
  last=now
  progress=mix(progress,target,1-Math.exp(-dt*15))
  if(Math.abs(progress-target)<.0002)progress=target
  const p=progress
  const player=ending?samples:audio
  const track=ending?(samples.src.includes('greet2-en')&&levels.en):current&&levels[current.dataset.code]
  const playing=track&&!player.paused
  for(let i=0;i<32;i++){
    const sample=Math.floor(60*player.currentTime-i*.82)
    const value=playing?((track[sample-1]||0)+2*(track[sample]||0)+(track[sample+1]||0))/1020:0
    signal[i]=mix(signal[i],value,1-Math.exp(-dt*(value>signal[i]?24:11)))
  }
  if(ending)draw(reprise.clientWidth,reprise.clientHeight,orb.clientHeight*.96,p,p,signal)
  else renderJourney(p)
  frame=(playing||progress!==target||signal.some(x=>x>.001))?requestAnimationFrame(tick):0
}
function renderJourney(p){
  const center=smooth((p-.22)/.78), settle=smooth((p-3.05)/.91)
  const intro=narrow.matches?smooth(-p*1.65):0
  const y=mix(mix(mix(Y,115,intro),H*.39,center),arrivalY,settle)
  const size=mix(mix(S,162,intro),158,settle)
  if(previous!==p){
    const follow=narrow.matches?center:smooth((p-.114)/.106)*.50+.50*center
    stage.style.setProperty('--cx',mix(X,W/2,follow)+'px')
    stage.style.setProperty('--cy',y+'px')
    captions.style.top=mix(mix(Y+S/2+42,228,intro),H*(W<600?.595:.64),center)+'px'
    const line=smooth((p-1.30)/.44)+smooth((p-2.14)/.44)+smooth((p-3.02)/.44)
    greetings.forEach((card,i)=>{
      card.style.transform='translateY('+((i-line)*30)+'px)'
      card.inert=i!==Math.round(line)
      card.style.visibility=card.inert?'hidden':'visible'
      if(card.inert&&card===current)stop()
    })
    arrival.style.transform='translate(-50%,calc(-50% + '+(H*(1-smooth((p-3.31)/.64)))+'px))'
    arrival.inert=p<3.6
    previous=p
  }
  draw(w,h,size,p,p,signal)
}
for(const player of [samples,audio])player.addEventListener('playing',update)
addEventListener('scroll',update,{passive:true})
addEventListener('resize',resize)
new ResizeObserver(resize).observe(copy)
motion.addEventListener('change',start)
canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();reset();frame=0})
canvas.addEventListener('webglcontextrestored',start)
start()
