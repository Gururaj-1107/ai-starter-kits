// Render a rotating torus knot as a translucent wire mesh, without a framework.
export function orbit(canvas){
 const gl=canvas.getContext('webgl',{alpha:true,antialias:true});
 if(!gl)return;
 const program=gl.createProgram();
 function shader(type,src){
  const s=gl.createShader(type);
  gl.shaderSource(s,src);gl.compileShader(s);gl.attachShader(program,s);gl.deleteShader(s);
 }
 shader(gl.VERTEX_SHADER,`
 attribute vec2 uv;
 uniform vec2 phase;
 varying vec4 tint;
 vec3 spine(float u){
   float r=.47+.18*cos(3.*u);
   return vec3(r*cos(2.*u),r*sin(2.*u),.25*sin(3.*u));
 }
 mat2 spin(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
 void main(){
   vec3 c=spine(uv.x);
   vec3 dir=normalize(spine(uv.x+.001)-c);
   vec3 n=normalize(cross(dir,vec3(0.,0.,1.)));
   vec3 p=c+.132*(n*cos(uv.y)+cross(n,dir)*sin(uv.y));
   p.yz=spin(phase.y)*p.yz;
   p.xz=spin(phase.x)*p.xz;
   float w=1.-p.z*.36;
   gl_Position=vec4(p.xy*1.11,p.z*.45,w);
   tint=vec4(mix(vec3(.35,1.,.86),vec3(.63,.47,1.),.5+.5*sin(uv.x*3.+phase.x)),.29+.24*p.z);
 }`);
 shader(gl.FRAGMENT_SHADER,'precision mediump float; varying vec4 tint;void main(){gl_FragColor=tint;}');
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS)){gl.deleteProgram(program);return}
 const mesh=[],u=Math.PI/100,v=Math.PI/10;
 for(let i=0;i<200;i++)for(let j=0;j<20;j++){
  const x=i*u,y=j*v;
  mesh.push(x,y,x+u,y,x,y,x,y+v);
 }
 const buffer=gl.createBuffer();
 gl.useProgram(program);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(mesh),gl.STATIC_DRAW);
 const loc=gl.getAttribLocation(program,'uv'),phase=gl.getUniformLocation(program,'phase');
 gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);gl.enableVertexAttribArray(loc);
 gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);
 let frame,visible=false,last=-100,x=0,y=0;
 const area=canvas.parentElement;
 function move(e){
  const b=area.getBoundingClientRect();
  x=(e.clientX-b.left)/b.width-.5;y=(e.clientY-b.top)/b.height-.5;
 }
 function draw(t){
  if(!visible||document.hidden)return;
  if(t-last>=32){
   gl.clear(gl.COLOR_BUFFER_BIT);gl.uniform2f(phase,t*.00018+x,.62+y*.7);
   gl.drawArrays(gl.LINES,0,mesh.length/2);last=t;
  }
  frame=requestAnimationFrame(draw);
 }
 function resume(){cancelAnimationFrame(frame);frame=requestAnimationFrame(draw)}
 const watch=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;resume()});
 watch.observe(canvas);area.addEventListener('pointermove',move);document.addEventListener('visibilitychange',resume);
 return ()=>{watch.disconnect();cancelAnimationFrame(frame);area.removeEventListener('pointermove',move);
  document.removeEventListener('visibilitychange',resume);gl.deleteProgram(program);gl.deleteBuffer(buffer)};
}
