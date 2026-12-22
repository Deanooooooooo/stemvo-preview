// Both short ribbons use a sampled centreline. Project its two selvages
// separately so a turn can narrow to an edge and open out again.
const $=s=>document.querySelector(s)
const clamp=x=>Math.max(0,Math.min(x,1))
const ease=x=>clamp(x)**2*(3-2*clamp(x))
const mix=(a,b,t)=>a+(b-a)*t
const motion=()=>$('.journey').classList.contains('live')
const box=el=>el.getBoundingClientRect()
const visible=r=>r.bottom>0&&r.top<innerHeight

function sheet(section,behind=false){
  const canvas=document.createElement('canvas')
  canvas.className='thread'
  canvas.setAttribute('aria-hidden','true')
  behind?section.prepend(canvas):section.append(canvas)
  const g=canvas.getContext('2d')
  return (left,top,right,bottom)=>{
    const parent=box(section), d=Math.min(2,devicePixelRatio)
    const w=Math.ceil(right-left),h=Math.ceil(bottom-top)
    if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){
      canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)
      canvas.style.width=w+'px';canvas.style.height=h+'px'
    }
    canvas.style.left=left-parent.left-section.clientLeft+'px'
    canvas.style.top=top-parent.top-section.clientTop+'px'
    g.setTransform(d,0,0,d,-left*d,-top*d)
    g.clearRect(left,top,w,h)
    return g
  }
}
function curve(points,steps,width,warp=()=>0){
  const strip=[]
  for(let i=0;i<=steps;i++){
    const t=i/steps,k=1-t
    const [x,y]=[0,1].map(j=>points[0][j]*k**3+3*points[1][j]*t*k*k+3*points[2][j]*t*t*k+points[3][j]*t**3)
    strip.push({x:x+warp(t),y,r:width(t)})
  }
  return strip
}
function gradient(g,a,b,colors){
  const paint=g.createLinearGradient(a.x,a.y,b.x,b.y)
  colors.forEach((c,i)=>paint.addColorStop(i/(colors.length-1),c))
  return paint
}
function silk(g,strip,colors){
  const n=strip.length-1
  strip.forEach((p,i)=>{
    const a=strip[Math.max(i-1,0)],b=strip[Math.min(i+1,n)]
    const scale=p.r/Math.max(.001,Math.hypot(b.x-a.x,b.y-a.y))
    p.dx=(a.y-b.y)*scale;p.dy=(b.x-a.x)*scale
  })
  function band(left,right,paint){
    g.beginPath()
    for(const p of strip)g.lineTo(p.x+p.dx*left,p.y+p.dy*left)
    for(let i=n;i>=0;i--){
      const p=strip[i]
      g.lineTo(p.x+p.dx*right,p.y+p.dy*right)
    }
    g.closePath();g.fillStyle=paint;g.fill()
  }
  band(-1,1,gradient(g,strip[0],strip[n],colors))
  for(let i=0;i<5;i++)band(.38+i*.11,1,'#240c4605')
  band(.93,1,'#ffffff52')
  band(-.95,-.84,'#ffffff29')
  for(let i=0;i<4;i++)band(-.94+i*.09,-.08-i*.1,'#ffffff05')
}

const call=$('.callcard'),slot=$('#calTarget'),feed=$('.cc-feed')
const line=sheet($('#how'))
let message,changed=0,fromY,endY,callFrame
function telephone(now){
  callFrame=0
  const card=box(call)
  if(card.top-110>=innerHeight||card.bottom<=0)return
  const booked=slot.classList.contains('is-booked')
  const active=feed.querySelector('li.show:not(:has(+ .show))')
  const next=booked?slot:active||$('.cc-head')
  const r=box(next),dest=r.top+r.height/2-card.top
  if(message!==next){
    message=next;fromY=endY??dest;changed=now
  }
  const elapsed=motion()?now-changed:2000
  const speaking=next.matches('.cc-a,.cc-c')
  const ripple=speaking?Math.sin(Math.PI*clamp(elapsed/780)):0
  endY=mix(fromY,dest,ease(elapsed/390))
  const y=card.top+endY, edge=card.right, w=innerWidth-edge
  const reach=Math.min(w*.55,68), radius=Math.min(24,w*.26)
  const finishX=edge-6-(booked?(edge-r.right)*ease((elapsed-320)/95):0)
  const g=line(edge-350,card.top-110,innerWidth+2,card.bottom+3)
  const top=card.top
  // The incoming line rolls over the upper corner, then drops beside the conversation.
  const fold=edge-Math.min(206,card.width*.48)
  const entry=curve([[innerWidth+40,top-74],[edge-12,top+14],[fold+96,top-87],[fold,top-75]],
    92,t=>mix(23,8,t)+8*Math.sin(2*Math.PI*t))
  silk(g,entry,['#70d6c1','#adf6dc','#46b5ac','#257e89','#281143'])
  const turn=curve([[fold,top-75],[fold-45,top-69],[fold-41,top-23],[fold,top-24]],
    44,t=>8+6*t)
  const face=curve([[fold,top-24],[fold+67,top-26],[edge+reach,top-77],[edge+reach,top]],
    78,t=>14+10*Math.sin(t*Math.PI)-7*t)
  silk(g,turn.concat(face.slice(1)),['#281143','#653597','#a771df','#7041a1','#532582'])
  const bend=next.matches('.cc-c')?-1:1
  const trail=curve([[edge+reach,top],[edge+reach,top+endY*.58],[edge+reach,y],[finishX,y]],
    116,t=>mix(7,radius,ease(endY/150)*Math.sin(t*Math.PI)**2*(.64+.35*Math.cos(t*12)))
      *(1-.51*ease((t-.79)/.21)),
    t=>ease((endY-35)/160)*Math.sin(Math.PI*t)**2*reach*(.32*Math.sin(t*10)+.23*ripple*Math.sin(24*t-bend*elapsed*.016)))
  silk(g,trail,['#532582','#9864d4','#41216b','#30174a','#229c97','#92efd2','#32afa2'])
  g.beginPath();g.arc(finishX,y,booked?5:3.5,0,Math.PI*2);g.fillStyle='#239f90';g.fill()
  if(elapsed<(speaking?790:430))callFrame=requestAnimationFrame(telephone)
}
function updateCall(){
  if(!callFrame)callFrame=requestAnimationFrame(telephone)
}
new MutationObserver(updateCall).observe(feed,{attributes:true,attributeFilter:['class'],subtree:true})

const app=$('#appWindow'),row=$('#swatches'),brand=sheet($('#white-label'),true)
let selected=row.querySelector('[aria-pressed=true]'), old=app.style.getPropertyValue('--accent')
let color=old,start=-Infinity,brandFrame
function tint(hex,f){
  return 'rgb('+hex.slice(1).match(/../g).map(v=>Math.round(mix(parseInt(v,16),f<0?0:255,Math.abs(f)))).join(',')+')'
}
function studio(now){
  brandFrame=0
  const area=box($('#white-label')),windowBox=box(app),sw=box(selected)
  const stacked=windowBox.top>sw.bottom
  const p=motion()&&visible(area)?clamp((now-start)/650):1
  const x=sw.left+sw.width/2,y=sw.top+sw.height/2
  const {left,right,top,bottom,width}=windowBox
  const startX=stacked?left:left-42
  const join=stacked?right-width*.23:left+30
  const height=stacked?top-y:76
  const inset=stacked?Math.min(50,(join-x)*.24):50
  const path=curve([[x,y],[x,y+height*(stacked?.76:.94)],[join-inset,y+height*(stacked?.4:.14)],[join,stacked?top+24:y-32]],
    110,t=>4+ease(t/.45)*(10+7*Math.cos(t*9)))
  // Apply the colour when its leading edge passes behind the window.
  if(p>=(stacked?.46:.51))app.style.setProperty('--accent',color)
  if(!visible(area)){old=color;return}
  const g=brand(Math.min(x-32,startX),Math.min(y-55,top-130),innerWidth+1,bottom+90)
  const exit=stacked?
    curve([[right-width*.67,bottom-34],[right-width*.53,bottom+114],[right-30,bottom-30],[innerWidth+55,bottom+36]],96,t=>20+13*Math.cos(t*9)):
    curve([[left+width*.38,top+60],[right-60,top-268],[right-80,top+163],[innerWidth+70,top+32]],132,t=>35+22*Math.cos(t*10))
  function paint(strip,fraction){
    const stops=Array.from({length:41},(_,i)=>{
      const t=i/40
      const light=.04+.28*Math.cos(t*9+.5)+.095*Math.sin(18*t)
      const delta=fraction-t
      return tint(delta>=0?color:old,light+.31*Math.exp(-350*delta*delta))
    })
    silk(g,strip,stops)
  }
  paint(path,p/.6*1.22-.1)
  paint(exit,(p-.54)/.46*1.4-.18)
  if(p<1)brandFrame=requestAnimationFrame(studio)
  else old=color
}
function updateBrand(){
  if(!brandFrame)brandFrame=requestAnimationFrame(studio)
}
app.addEventListener('brandchange',event=>{
  event.preventDefault()
  old=app.style.getPropertyValue('--accent')
  selected=event.detail.button;color=event.detail.color
  start=performance.now()
  updateBrand()
})
new IntersectionObserver(entries=>{
  if(entries[0].isIntersecting)updateBrand()
}).observe($('#white-label'))
new IntersectionObserver(entries=>{
  if(entries[0].isIntersecting)updateCall()
},{rootMargin:'0px 0px 105px'}).observe(call)
const resize=new ResizeObserver(()=>{updateCall();updateBrand()})
for(const el of [call,app,$('#white-label'),$('#how'),row])resize.observe(el)
