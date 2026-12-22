// Orthographic projection. Model coordinates use the supplied mark's viewBox,
// converted to the scale of the photographic reference for sampling.
function outline(d, mint) {
  const path = document.createElementNS('http://www.w3.org/2000/svg','path')
  path.setAttribute('d',d)
  const n = 4096, length = path.getTotalLength()
  const points = Array.from({length:n}, (_,i)=>{
    const p = path.getPointAtLength(i*length/n)
    let x = p.x/30, y = (13200-p.y)/30
    return mint ? [338-x,440-y] : [x,y]
  })
  function near([x,y]) {
    let best=Infinity,at
    points.forEach(([a,b],i)=>{
      const r=(a-x)**2+(b-y)**2
      if (r<best) {best=r;at=i}
    })
    return at
  }
  return (a,b)=>{
    const i=near(a),j=near(b),delta=((j-i+n*1.5)%n)-n/2
    return t=>points[(i+Math.round(delta*t)+n)%n]
  }
}

function mesh(path,mint) {
  const arc=outline(path,mint)
  // Trace both sides of the strip. Only the interior crease is absent
  // from the vector silhouette. Shape that curve from the logo photo.
  const [outside,inside,tip,top,base] = mint ?
    [[90,255],[165,195],[128,262],[238,30],[275,140]] :
    [[89,254],[159,195],[129,261],[246,32],[294,131]]
  const a=arc(outside,top), b=arc(inside,base), cap=arc(top,base)
  const c=arc(outside,tip), e=arc(inside,tip)
  function crease(t) {
    const k=1-t
    return [0,1].map(j=>k**3*a(0)[j]+3*k*k*t*[58,226][j]+3*t*t*k*[105,218][j]+t**3*b(0)[j])
  }
  const vertices=[], indices=[]
  const width=32, rows=200
  for(let i=0;i<=rows;i++){
    const u=i/rows, back=u<.16, t=back ? 1-u/.16 : (u-.16)/.84
    const l=back?c(t):a(t), r=back?e(t):b(t)
    for(let j=0;j<=width;j++){
      const v=j/width, k=1-v
      const xy=crease(v).map((s,axis)=>{
        const start=s-k*a(0)[axis]-v*b(0)[axis]
        const end=cap(v)[axis]-k*a(1)[axis]-v*b(1)[axis]
        return k*l[axis]+v*r[axis]+start*(1-t)**(back?1:4)+(back?0:end*t**5)
      })
      const x=mint?338-xy[0]:xy[0], y=mint?440-xy[1]:xy[1]
      vertices.push(x-177,y-218,u,v,mint?1:0)
      const idx=i*(width+1)+j
      if (i && j) indices.push(idx-width-2,idx-width-1,idx,idx-width-2,idx,idx-1)
    }
  }
  return {vertices,indices}
}

const vertex=`#version 300 es
precision highp float;
layout(location=0) in vec2 logo;
layout(location=1) in vec3 params;
uniform vec2 viewport;
uniform float height, positionOnPage, time, voice[32];
out vec3 uv;
out vec3 xyz;
out float openness;
float ease(float x){return smoothstep(0.,1.,x);}
void main(){
  float u=params.x,v=params.y,m=params.z;
  float s=m>.5?1.-u:u, side=1.-2.*m;
  float p=positionOnPage;
  float lag=(1.-s)*.23;
  float opening=ease((p-.22-lag)/.65);
  float landing=ease((p-2.86-lag)/.8);
  float f=opening*(1.-landing);
  float w=viewport.x,h=viewport.y;
  float sampleIndex=(1.-s)*31.;
  int idx=int(sampleIndex);
  float sound=mix(voice[idx],voice[min(idx+1,31)],fract(sampleIndex));
  float breath=sin(time*1.18+u*2.7+m);
  vec2 folded=logo*height/390.;
  folded.y+=height*(.009*breath + .055*sound*side);
  folded.x+=height*(.005*sin(time*.89+v*1.3)+.022*sound);
  float city=sin(clamp((p-1.08)/1.77,0.,1.)*3.14159265);
  float cycles=8.6-2.0*city;
  float phase=(s-.5)*cycles+4.3-p*3.62+.13*sin(time*.84);
  float amp=min(w*.171,h*.175);
  float radius=amp*(1.+.14*cos(phase*1.7)+sound*.26);
  float twist=1.10*sin(phase*.79+.4)+.17;
  float breadth=min(w*.076,h*.108)*(2.*v-1.)*side;
  float thickness=cos(twist);
  float tip=clamp((u-.944)/.056,0.,1.);
  breadth*=sqrt(max(0.,1.-tip*tip))*(1.-.52*pow(1.-u,13.));
  float x=(s-.5)*w*.842;
  float y=radius*sin(phase)*side+amp*.32*cos(phase*.72+p);
  float z=radius*cos(phase)*side;
  float slope=amp*cycles*cos(phase)*side/(w*.85);
  slope*=mix(.12,.86,smoothstep(.72,1.8,w/h));
  float norm=inversesqrt(1.+slope*slope);
  vec3 open=vec3(x-breadth*thickness*slope*norm,
      y+breadth*thickness*norm,z+breadth*sin(twist));
  // Keep the curved ends of the strip as it unrolls.
  open.x+=min(w*.04,h*.074)*side*(v-.5)*pow(1.-u,14.);
  xyz=mix(vec3(folded,(u-.16)*height*.2),open,f);
  uv=params; openness=f;
  gl_Position=vec4(2.*xyz.xy/viewport*vec2(1.,-1.),-xyz.z/2000.,1.);
}`

const fragment=`#version 300 es
precision highp float;
in vec3 uv,xyz;
in float openness;
uniform float height;
out vec4 color;
float bell(float x){return exp(-x*x);}
void main(){
  float u=uv.x,v=uv.y,m=uv.z;
  float t=clamp((u-.16)/.84,0.,1.);
  vec3 deep=vec3(.135,.076,.218), violet=vec3(.52,.285,.74);
  vec3 jade=vec3(.146,.632,.616), lightMint=vec3(.61,.936,.847);
  float shade=.04+.48*bell((t-.12)*5.)+.72*smoothstep(.47,1.,t);
  vec3 purple=mix(deep,violet,shade)+vec3(.212,.153,.245)*bell((v-.38)*3.2)*bell((t-1.)*10.);
  purple+=vec3(.065,.022,.11)*bell((v-.07)*17.);
  vec3 mint=mix(jade,lightMint,.065+.75*bell((t-.14)*4.6)+.91*smoothstep(.5,1.,t));
  vec3 body=mix(purple,mint,m);
  if(u<.16){
    float a=u/.16;
    body=mix(mix(vec3(.30,.16,.48),vec3(.102,.054,.191),a),
             mix(vec3(.80,1.,.945),vec3(.136,.757,.69),a),m);
    body+=.085*bell((v-.15)*4.);
  }
  // Below hero size the crease would shrink to a hairline: widen it, and let
  // the strip in front shade the folded end behind it.
  float small=clamp((300.-height)/130.,0.,1.);
  body+=vec3(.13,.105,.15)*(1.+.9*small)*bell((u-.164)*mix(160.,78.,small));
  if(u<.16)body*=1.-.34*small*smoothstep(.02,.15,u);
  else body*=1.-.20*small*bell((u-.215)*17.);
  vec3 normal=normalize(cross(dFdx(xyz),dFdy(xyz)));
  if(normal.z<0.)normal=-normal;
  float diffuse=dot(normal,normalize(vec3(-.25,-.68,.74)));
  float sheen=pow(max(0.,dot(normal,normalize(vec3(.09,-.42,.90)))),12.);
  vec3 satin=mix(mix(vec3(.13,.056,.235),vec3(.575,.332,.797),.47+.52*diffuse),
                 mix(vec3(.016,.414,.406),vec3(.55,.95,.83),.54+.46*diffuse),m);
  satin+=.16*sheen+.09*(1.-normal.z);
  body=mix(body,satin,openness*.9);
  body+=.095*bell((v-.036)*25.)+.13*bell((v-.995)*85.);
  body*=1.-.086*bell((v-.92)*7.);
  color=vec4(body,1.);
}`

export async function surface(gl){
  const source=await (await fetch(new URL('mark.svg',import.meta.url))).text()
  const paths=new DOMParser().parseFromString(source,'image/svg+xml').querySelectorAll('path')
  const program=gl.createProgram()
  for (const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader=gl.createShader(type)
    gl.shaderSource(shader,src);gl.compileShader(shader)
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
    gl.attachShader(program,shader)
  }
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
  gl.enable(gl.DEPTH_TEST)
  const parts=Array.from(paths,(path,i)=>{
    const {vertices,indices}=mesh(path.getAttribute('d'),i===1)
    const vao=gl.createVertexArray()
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,20,0)
    gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,20,8)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer())
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW)
    return {vao,count:indices.length}
  })
  const loc=name=>gl.getUniformLocation(program,name)
  const size=loc('viewport'),height=loc('height'),scroll=loc('positionOnPage'),clock=loc('time'),voice=loc('voice[0]')
  return (w,h,scale,p,time,envelope,pw=gl.canvas.width,ph=gl.canvas.height)=>{
    gl.useProgram(program)
    gl.viewport(0,0,pw,ph)
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
    gl.uniform2f(size,w,h); gl.uniform1f(height,scale)
    gl.uniform1f(scroll,p);gl.uniform1f(clock,time);gl.uniform1fv(voice,envelope)
    for(const {vao,count} of parts){
      gl.bindVertexArray(vao);gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_SHORT,0)
    }
  }
}
