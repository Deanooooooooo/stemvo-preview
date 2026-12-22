// A pair of satin strips drawn along a path. The path is laid out once per
// resize; the mesh is rebuilt on the CPU so the still version can share it.
const N=300, M=6, CAP=18
export const row=15
const clamp=x=>Math.max(0,Math.min(1,x))
const smooth=x=>clamp(x)**2*(3-2*clamp(x))
const mix=(a,b,t)=>a+(b-a)*t

// points: [x, y, half breadth, distance between the strips]
export function route(points){
  const dense=[],P=[points[0],...points,points.at(-1)]
  for(let k=1;k<P.length-2;k++){
    const [a,b,c,d]=[P[k-1],P[k],P[k+1],P[k+2]]
    // Centripetal spacing keeps uneven control points from looping.
    const gap=(p,q)=>Math.max(1e-3,Math.hypot(q[0]-p[0],q[1]-p[1])**.5)
    const t1=gap(a,b),t2=t1+gap(b,c),t3=t2+gap(c,d)
    for(let i=0;i<48;i++){
      const u=i/48,t=mix(t1,t2,u)
      const at=j=>{
        const l=(p,q,s,e)=>p[j]+(q[j]-p[j])*(t-s)/(e-s)
        const A=l(a,b,0,t1),B=l(b,c,t1,t2),C=l(c,d,t2,t3)
        const D=A+(B-A)*t/t2,E=B+(C-B)*(t-t1)/(t3-t1)
        return D+(E-D)*(t-t1)/(t2-t1)
      }
      dense.push([at(0),at(1),mix(b[2],c[2],smooth(u)),mix(b[3],c[3],smooth(u))])
    }
  }
  dense.push(points.at(-1))
  const run=[0]
  for(let i=1;i<dense.length;i++)run[i]=run[i-1]+Math.hypot(dense[i][0]-dense[i-1][0],dense[i][1]-dense[i-1][1])
  const length=run.at(-1),n=480,table=[]
  for(let i=0,j=0;i<=n;i++){
    const s=length*i/n
    while(j<dense.length-2&&run[j+1]<s)j++
    const u=(s-run[j])/(run[j+1]-run[j]||1)
    table.push(dense[j].map((v,axis)=>mix(v,dense[j+1][axis],u)))
  }
  const at=s=>{
    const i=clamp(s)*n,j=Math.min(n-1,Math.floor(i))
    const p=table[j],q=table[j+1],u=i-j
    return [mix(p[0],q[0],u),mix(p[1],q[1],u),mix(p[2],q[2],u),mix(p[3],q[3],u)]
  }
  // Position along the path nearest to a test, searching from the end.
  const last=test=>{for(let i=n;i>=0;i--)if(test(table[i]))return i/n;return 0}
  const first=test=>{for(let i=0;i<=n;i++)if(test(table[i]))return i/n;return 1}
  const near=(x,y)=>{let best=1e9,s=0;table.forEach((p,i)=>{const r=(p[0]-x)**2+(p[1]-y)**2;if(r<best){best=r;s=i/n}});return s}
  return {length,at,last,first,near}
}

export function material(hex){
  const c=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255)
  const to=(k,t)=>c.map(v=>mix(v,k,t))
  return [[...c.map(v=>v*.46),...to(1,.30)],[...to(1,.20),...to(1,.72)]]
}
// Same violet and mint as the opened ribbon in surface.js.
export const house=[[.13,.056,.235,.575,.332,.797],[.016,.414,.406,.55,.95,.83]]

export const mesh={
  vertices:new Float32Array(2*(N+1)*(M+1)*row),
  indices:(()=>{
    const list=[]
    for(let k=0;k<2;k++)for(let i=1;i<=N;i++)for(let j=1;j<=M;j++){
      const a=k*(N+1)*(M+1)+i*(M+1)+j,b=a-M-1
      list.push(b-1,b,a,b-1,a,a-1)
    }
    return new Uint16Array(list)
  })()
}
const cx=new Float32Array(N+1),cy=cx.slice(),cz=cx.slice()
/* state: tip 0..1, feed (slides the twist), sound(s,strip) 0..1, sway(s) px,
   colour(s,strip) -> six floats, swell(s) */
export function weave(path,state){
  const out=mesh.vertices,L=path.length
  let o=0
  for(let m=0;m<2;m++){
    const side=1-2*m,rows=[]
    // The second strip stops a little earlier and tucks under the first.
    const tip=Math.max(.0001,state.tip-(m?(state.tuck||0)/L:0))
    for(let i=0;i<=N;i++){
      // Rows crowd together at the end so it stays round.
      const cap=Math.min(tip*.5,path.at(tip)[2]/L)
      const s=i<=N-CAP?(tip-cap)*i/(N-CAP):tip-cap*(1-Math.sin((i-N+CAP)/CAP*1.5708))
      const p=path.at(s),d=2/L
      const q=path.at(s-d),r=path.at(s+d)
      let tx=r[0]-q[0],ty=r[1]-q[1];const l=Math.hypot(tx,ty)||1
      tx/=l;ty/=l
      const loud=state.sound?state.sound(s,m):0
      const phase=s*L/state.pitch*6.2832-state.feed
      // The pair closes up towards a free end.
      const held=state.gather?smooth((tip-s)*L/state.gather):1
      const apart=p[3]*(1+.55*loud)*held
      const shift=apart*Math.sin(phase)*side+loud*p[2]*1.1*Math.sin(s*L/(state.pitch*.115)-state.clock*8.5)
      const sway=state.sway?state.sway(s):0
      cx[i]=p[0]-ty*shift;cy[i]=p[1]+tx*shift+sway
      const loose=smooth(p[3]*held/Math.max(1,p[2])*1.7)
      cz[i]=((apart+p[2]*1.1)*Math.cos(phase)*loose+p[2]*(1-loose))*side
      rows.push([s,p[2],phase,loose])
    }
    for(let i=0;i<=N;i++){
      const a=Math.max(0,i-1),b=Math.min(N,i+1)
      let tx=cx[b]-cx[a],ty=cy[b]-cy[a];const l=Math.hypot(tx,ty)||1
      const nx=-ty/l,ny=tx/l
      const [s,half,phase,loose]=rows[i]
      // A flat strip wound round a core: broad as it passes in front, turned
      // on edge where the two change places.
      const twist=(1.02*Math.sin(phase)+.1)*loose
      const end=clamp(1-(tip-s)*L/half)
      const breadth=half*Math.sqrt(Math.max(0,1-end*end))*(1+.24*loose)*(1+(state.swell?state.swell(s):0))
      const c=Math.cos(twist),z=Math.sin(twist)
      const paint=state.colour(s,m)
      for(let j=0;j<=M;j++){
        const v=j/M,w=breadth*(2*v-1)
        // A slight cup across the strip catches the light when it lies flat.
        const cup=half*.05*(1-(2*v-1)**2)
        out[o++]=cx[i]+nx*w*c;out[o++]=cy[i]+ny*w*c
        out[o++]=cz[i]+w*z+cup;out[o++]=v;out[o++]=s
        for(let k=0;k<6;k++)out[o++]=paint[k]
        o+=3
        // One depth across the strip, so the pair never cuts through itself.
        out[o++]=cz[i]+s
      }
    }
    // Normals from the neighbouring rows, so broad curves shade evenly.
    const at=(i,j)=>(m*(N+1)*(M+1)+i*(M+1)+j)*row
    for(let i=0;i<=N;i++){
      const a=Math.max(0,i-3),b=Math.min(N-CAP,i+3),k=Math.min(i,N-CAP-1)
      for(let j=0;j<=M;j++){
        const p=at(Math.min(a,k),j),q=at(Math.max(b,k+1),j),l=at(k,Math.max(0,j-1)),r=at(k,Math.min(M,j+1)),n=at(i,j)+11
        const ax=out[q]-out[p],ay=out[q+1]-out[p+1],az=out[q+2]-out[p+2]
        const bx=out[r]-out[l],by=out[r+1]-out[l+1],bz=out[r+2]-out[l+2]
        out[n]=ay*bz-az*by;out[n+1]=az*bx-ax*bz;out[n+2]=ax*by-ay*bx
        const size=Math.hypot(out[n],out[n+1],out[n+2])||1
        out[n]/=size;out[n+1]/=size;out[n+2]/=size
      }
    }
  }
}

const vertex=`#version 300 es
precision highp float;
layout(location=0) in vec3 place;
layout(location=1) in vec2 along;
layout(location=2) in vec3 low;
layout(location=3) in vec3 high;
layout(location=4) in vec3 face;
layout(location=5) in float depth;
uniform vec2 viewport;
out vec3 xyz,dark,light,facing;
out vec2 uv;
void main(){
  xyz=place;uv=along;dark=low;light=high;facing=face;
  gl_Position=vec4(2.*place.xy/viewport*vec2(1.,-1.)+vec2(-1.,1.),-depth/2000.,1.);
}`
const fragment=`#version 300 es
precision highp float;
in vec3 xyz,dark,light,facing;
in vec2 uv;
uniform vec4 card;
uniform float corner,front;
out vec4 color;
float bell(float x){return exp(-x*x);}
void main(){
  // The card hides the ribbon until the ribbon comes round its edge.
  float seen=1.;
  if(uv.y<front){
    vec2 q=abs(xyz.xy-card.xy)-card.zw+corner;
    seen=clamp(length(max(q,0.))+min(max(q.x,q.y),0.)-corner+.5,0.,1.);
    if(seen<=0.)discard;
  }
  vec3 normal=normalize(facing);
  if(normal.z<0.)normal=-normal;
  float diffuse=dot(normal,normalize(vec3(-.25,-.68,.74)));
  float sheen=pow(max(0.,dot(normal,normalize(vec3(.09,-.42,.90)))),12.);
  vec3 body=mix(dark,light,.47+.52*diffuse);
  body+=.14*sheen+.09*(1.-normal.z);
  body+=.085*bell((uv.x-.036)*25.)+.11*bell((uv.x-.995)*60.);
  body*=1.-.086*bell((uv.x-.92)*7.);
  color=vec4(body,1.)*seen;
}`

export function weaver(gl){
  const program=gl.createProgram()
  for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader=gl.createShader(type)
    gl.shaderSource(shader,src);gl.compileShader(shader)
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader))
    gl.attachShader(program,shader)
  }
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
  const vao=gl.createVertexArray(),buffer=gl.createBuffer()
  gl.bindVertexArray(vao)
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
  gl.bufferData(gl.ARRAY_BUFFER,mesh.vertices.byteLength,gl.DYNAMIC_DRAW)
  ;[[3,0],[2,12],[3,20],[3,32],[3,44],[1,56]].forEach(([n,at],i)=>{
    gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,row*4,at)
  })
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer())
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,mesh.indices,gl.STATIC_DRAW)
  gl.bindVertexArray(null)
  const loc=name=>gl.getUniformLocation(program,name)
  const size=loc('viewport'),card=loc('card'),corner=loc('corner'),front=loc('front')
  return (w,h,pw,ph,mask)=>{
    gl.viewport(0,0,pw,ph)
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
    gl.useProgram(program);gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferSubData(gl.ARRAY_BUFFER,0,mesh.vertices)
    gl.uniform2f(size,w,h);gl.uniform4f(card,...mask.card)
    gl.uniform1f(corner,mask.corner);gl.uniform1f(front,mask.front)
    gl.drawElements(gl.TRIANGLES,mesh.indices.length,gl.UNSIGNED_SHORT,0)
  }
}

// One still frame without WebGL: the same mesh and light, painted back to front.
export function paint(g,mask){
  const V=mesh.vertices,I=mesh.indices,quads=[]
  for(let i=0;i<I.length;i+=6){
    const c=[I[i],I[i+1],I[i+2],I[i+5]].map(k=>k*row)
    // Smaller pieces than the mesh, or its facets would show.
    for(let k=0;k<4;k++){
      const at=(x,y)=>[0,1,2,3,4,11,12,13,14].map(n=>mix(mix(V[c[0]+n],V[c[1]+n],x),mix(V[c[3]+n],V[c[2]+n],x),y))
      const x=k/4,p=[at(x,0),at(x+.25,0),at(x+.25,1),at(x,1)]
      quads.push([p,p[0][8]+p[2][8],c[0]+5])
    }
  }
  quads.sort((a,b)=>a[1]-b[1])
  const unit=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l)}
  const key=unit([-.25,-.68,.74]),gloss=unit([.09,-.42,.9])
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
  const [x,y,w,h]=mask.card
  const clear=q=>Math.abs(q[0]-x)>w||Math.abs(q[1]-y)>h
  const layer=hidden=>{
    for(const [p,,paint] of quads){
      // Pieces wholly outside the card join the front pass, in depth order.
      if((p[0][4]<mask.front&&!p.every(clear))!==hidden)continue
      let n=unit([5,6,7].map(k=>p[0][k]+p[2][k]))
      if(n[2]<0)n=n.map(x=>-x)
      const v=(p[0][3]+p[2][3])/2,bell=x=>Math.exp(-x*x)
      const add=.14*Math.max(0,dot(n,gloss))**12+.09*(1-n[2])+.085*bell((v-.036)*25)+.11*bell((v-.995)*60)
      const t=.47+.52*dot(n,key),dim=1-.086*bell((v-.92)*7)
      g.fillStyle=g.strokeStyle='rgb('+[0,1,2].map(k=>Math.round(255*clamp((mix(V[paint+k],V[paint+k+3],t)+add)*dim)))+')'
      g.lineWidth=.7
      g.beginPath();p.forEach((q,i)=>g[i?'lineTo':'moveTo'](q[0],q[1]));g.closePath();g.fill();g.stroke()
    }
  }
  g.save()
  const clip=new Path2D();clip.rect(-1e4,-1e4,2e4,2e4);clip.roundRect(x-w,y-h,2*w,2*h,mask.corner)
  g.clip(clip,'evenodd');layer(true);g.restore();layer(false)
}
