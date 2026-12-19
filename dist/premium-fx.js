import {premiumFragment} from './premium-shader.js';

const violet=[.73,.40,1], amber=[1,.52,.22], green=[.57,.82,.59], ash=[.83,.68,.97];
const profiles={
 trait:[1,amber,1.12], 'trait-critique':[3,amber,1.32], boule:[0,amber,1.7], mains:[0,amber,1.42],
 regard:[9,violet,1.4], maintien:[9,violet,1.35], piqure:[12,ash,1.05], fouet:[10,violet,1.42],
 instinct:[8,violet,1.44], amis:[8,violet,1.44], charme:[9,violet,1.4], monstre:[9,violet,1.44],
 suggestion:[8,ash,1.44], sommeil:[8,violet,1.44], immo:[10,violet,1.42], banni:[11,violet,1.46],
 bouclier:[7,violet,1.46], armure:[7,ash,1.46], absorption:[7,green,1.46], contre:[11,ash,1.45],
 tele:[10,ash,1.39], main:[8,ash,1.44], presti:[11,violet,1.4],
};
let scene;
function setup(){
 const canvas=document.createElement('canvas');
 canvas.className='spell-fx spell-fx-premium';
 canvas.setAttribute('aria-hidden','true');
 const gl=canvas.getContext('webgl',{alpha:true,premultipliedAlpha:false,antialias:false,depth:false});
 if(!gl)return null;
 const program=gl.createProgram();
 function attach(type,source){
  const shader=gl.createShader(type);
  gl.shaderSource(shader,source);
  gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
  gl.attachShader(program,shader);
  gl.deleteShader(shader);
 }
 attach(gl.VERTEX_SHADER,'attribute vec2 point;void main(){gl_Position=vec4(point,0.,1.);}');
 attach(gl.FRAGMENT_SHADER,premiumFragment);
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
 const point=gl.getAttribLocation(program,'point');
 gl.enableVertexAttribArray(point);
 gl.vertexAttribPointer(point,2,gl.FLOAT,false,0,0);
 const uniforms=Object.fromEntries(['size','origin','effect','tint','time'].map(name=>[name,gl.getUniformLocation(program,name)]));
 return {canvas,gl,uniforms};
}
export function playPremiumFX(id,done){
 if(!Object.hasOwn(profiles,id))return null;
 if(scene===undefined||scene?.gl.isContextLost()){
  try{scene=setup();}catch{scene=null;}
 }
 if(!scene)return null;
 const {canvas,gl,uniforms}=scene;
 const [effect,tint,duration]=profiles[id];
 const ratio=Math.min(1,860/Math.max(innerWidth,innerHeight));
 canvas.width=Math.max(1,Math.round(innerWidth*ratio));
 canvas.height=Math.max(1,Math.round(innerHeight*ratio));
 gl.viewport(0,0,canvas.width,canvas.height);
 gl.uniform2f(uniforms.size,canvas.width,canvas.height);
 gl.uniform2f(uniforms.origin,.51,.53);
 gl.uniform1i(uniforms.effect,effect);
 gl.uniform3fv(uniforms.tint,tint);
 canvas.dataset.effect=id;
 document.body.append(canvas);
 let frame,timer,stopped=false;
 function stop(){
  stopped=true;
  cancelAnimationFrame(frame);
  clearTimeout(timer);
  canvas.remove();
 }
 function finish(){
  if(stopped)return;
  stop();
  done();
 }
 const start=performance.now();
 function draw(now){
  const time=(now-start)/1000;
  if(time>=duration||gl.isContextLost()){finish();return;}
  gl.uniform1f(uniforms.time,time);
  gl.drawArrays(gl.TRIANGLES,0,3);
  frame=requestAnimationFrame(draw);
 }
 timer=setTimeout(finish,duration*1000+120);
 frame=requestAnimationFrame(draw);
 return {stop};
}
