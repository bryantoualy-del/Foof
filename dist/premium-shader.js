// Procedural fragment shader. Live interface displacement is applied separately.
export const premiumFragment = `
precision highp float;
uniform vec3 tint;
uniform vec2 origin;
uniform vec2 size;
uniform float time;
float square(float x){return x*x;}
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float fbm(vec2 p){
 float n=0.,w=.52;
 for(int i=0;i<4;i++){n+=noise(p)*w;p=p*2.07+3.5;w*=.49;}
 return n;
}
uniform int effect;
float bar(float d,float w){return exp(-square(d/w));}
float range(float x,float a,float b){return step(a,x)*(1.-step(b,x));}
float oval(vec2 p,vec2 s){return exp(-dot(p/s,p/s));}
float segment(vec2 p,vec2 a,vec2 b){
 vec2 d=b-a;return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.));
}
vec3 bolt(vec2 uv,vec2 aspect){
 bool missed=effect==2,critical=effect==3;
 float arrive=missed?.66:.52;
 float move=clamp((time-.13)/(arrive-.13),0.,1.);
 vec2 start=vec2(.13,.43),end=missed?vec2(1.08,.60):vec2(.72,.55);
 vec2 lead=mix(start,end,move);
 vec2 axis=normalize((end-start)*aspect);
 vec2 q=(uv-lead)*aspect;
 float along=dot(q,axis),across=dot(q,vec2(-axis.y,axis.x));
 vec3 color=vec3(0.);
 float charge=range(time,0.,.25)*sin(clamp(time/.25,0.,1.)*3.14159);
 float seed=oval((uv-start)*aspect,vec2(.046,.034));
 color+=vec3(1.,.29,.045)*charge*seed*.66;
 float travel=range(time,.12,arrive);
 float tail=exp(min(0.,along)*13.)*(1.-smoothstep(0.,.026,along));
 float spread=.0032+clamp(-along,0.,.27)*.11;
 float drift=fbm(vec2(along*31.,time*18.));
 float heat=bar(across+(drift-.5)*spread*.52,spread);
 vec3 fire=vec3(1.,.63,.24)*bar(across,.0043)*.96+vec3(1.,.17,.014)*heat*.63;
 color+=travel*(fire*tail+vec3(1.,.44,.062)*oval(q,vec2(.062,.025))*.52);
 float age=max(0.,time-arrive);
 if(missed){
   float haze=oval((uv-vec2(.96,.59))*aspect,vec2(.105,.032));
   return color+vec3(.43,.17,.055)*haze*exp(-age*7.)*step(arrive,time)*.26;
 }
 vec2 p=(uv-end)*aspect;
 float impact=step(arrive,time);
 float radius=length(p);
 float flash=oval(p,critical?vec2(.115,.13):vec2(.078,.081))*exp(-age*18.);
 color+=impact*flash*vec3(1.,.58,.23)*1.3;
 float ring=bar(radius-(.018+age*.20),.005)*exp(-age*7.)*impact;
 color+=ring*vec3(1.,.31,.056)*.60;
 if(critical){
   vec2 branchA=vec2(-.065,.107)*smoothstep(0.,.17,age);
   vec2 branchB=vec2(.097,.082)*smoothstep(0.,.17,age);
   float crack=max(bar(segment(p,vec2(0),branchA+vec2(.0001)),.003),bar(segment(p,vec2(0),branchB+vec2(.0001)),.004));
   color+=vec3(1.,.78,.43)*crack*impact*range(age,.015,.29)*exp(-age*3.7);
 }
 for(int i=0;i<26;i++){
   float id=float(i),a=hash(vec2(id,34.))*6.283185,v=.12+hash(vec2(id,9.))*.43;
   vec2 ray=vec2(cos(a),sin(a));
   vec2 ember=ray*(.012+age*v*(critical?1.36:1.));
   ember.y-=age*age*.24;
   vec2 d=p-ember;
   vec2 tracks=vec2(dot(d,ray),dot(d,vec2(-ray.y,ray.x)));
   color+=vec3(1.,.37+.11*v,.055)*oval(tracks,vec2(.007+v*.022,.002))*exp(-age*4.3)*impact;
 }
 return color;
}
vec3 drum(vec2 uv,vec2 aspect){
 vec2 center=origin;
 float age=max(0.,time-.33);
 float strike=step(.33,time);
 float approach=smoothstep(.06,.33,time)*(1.-strike);
 vec2 p=(uv-center)*aspect;
 float angle=atan(p.y,p.x+.0001),r=length(p);
 float shock=.015+age*.54;
 float ring=bar(r-shock,.011)*strike*exp(-age*3.2);
 float wake=bar(r-shock-.020,.006)*strike*exp(-age*4.7);
 vec3 color=vec3(0.);
 float imprint=bar(r-.215,.010)*strike*smoothstep(.03,.36,age)*exp(-age*4.1);
 float etching=pow(max(0.,cos(24.*angle+1.4*sin(12.*angle))),10.);
 color+=vec3(1.,.53,.18)*(ring*.78+wake*.32+imprint*(.24+.76*etching)*1.25);
 color+=vec3(1.,.58,.22)*oval(p,vec2(.095,.079))*exp(-age*18.)*strike;
 vec2 path=vec2(-.13,.16)*(1.-approach);
 float mallet=bar(segment(p,path,path-vec2(.087,.107)),.009)*approach;
 color+=vec3(.78,.42,.18)*mallet*.44;
 for(int i=0;i<24;i++){
   float a=float(i)*.261799+hash(vec2(float(i),8.))*.1;
   vec2 ember=vec2(cos(a),sin(a))*(.075+age*.43);
   color+=vec3(1.,.58,.24)*oval(p-ember,vec2(.0048,.0048))*exp(-age*4.7)*strike;
 }
 return color;
}
vec3 inspiration(vec2 uv,vec2 aspect){
 float rise=smoothstep(.04,.48,time);
 vec2 center=mix(origin,origin+vec2(.16,.10),rise);
 vec2 p=(uv-center)*aspect;
 vec3 color=vec3(0.);
 float fade=smoothstep(0.,.16,time)*(1.-smoothstep(.97,1.60,time));
 float r=length(p),angle=atan(p.y,p.x+.0001);
 float circumference=.081;
 float phase=fract((angle+3.14159)/6.283185+.32);
 float draw=smoothstep(.35,.82,time);
 float rim=bar(r-circumference,.0035)*step(phase,draw);
 float engraving=bar(r-.071,.0032)*pow(max(0.,cos(24.*angle)),12.)*step(phase,draw);
 float note=oval(p-vec2(-.018,-.033),vec2(.019,.010));
 note=max(note,bar(segment(p,vec2(-.003,-.034),vec2(-.003,.043)),.003));
 note=max(note,bar(segment(p,vec2(-.003,.043),vec2(.029,.032)),.004));
 note=max(note,bar(segment(p,vec2(.029,.032),vec2(.034,.009)),.003));
 color+=vec3(1.,.58,.19)*(rim*.9+engraving*.84+note*rise*1.03)*fade;
 color+=vec3(.74,.22,.041)*oval(p,vec2(.118,.11))*fade*.38;
 float trail=bar(segment(uv,origin,center+vec2(.0001)),.013);
 color+=vec3(1.,.47,.12)*trail*fade*(1.-smoothstep(.64,.96,time))*.49;
 for(int i=0;i<18;i++){
   float a=float(i)*.349066+time*.85;
   vec2 point=vec2(cos(a),sin(a))*(.083+.021*sin(float(i)*2.3+time*7.));
   color+=vec3(1.,.62,.21)*oval(p-point,vec2(.0028))*fade*rise*.83;
 }
 return color;
}

// The arcane effects share copper sparks while keeping distinct silhouettes.
vec3 arcana(vec2 uv,vec2 aspect){
 vec2 p=(uv-origin)*aspect;
 float r=length(p),angle=atan(p.y,p.x+.00001);
 float arrive=smoothstep(.02,.28,time),fade=arrive*(1.-smoothstep(.80,1.68,time));
 float outline=0.;
 if(effect==6){ // Healing and enhancement: rising filaments.
   vec2 q=p-vec2(0.,time*.10-.06);
   float curtain=exp(-square(q.y/.15))*exp(-square(q.x/.13));
   outline=curtain*pow(max(0.,sin(q.x*105.+q.y*12.+time*3.)),8.)*.83;
   outline+=bar(r-(.025+time*.15),.004)*.62;
 }else if(effect==7){ // Wards: a dome contour and etched radial marks.
   vec2 q=vec2(p.x,p.y*.77);
   float w=length(q),edge=.18*arrive;
   outline=bar(w-edge,.004)*.85+bar(w-edge*.84,.003)*pow(max(0.,cos(angle*18.)),8.);
   outline*=smoothstep(-.15,-.08,p.y);
 }else if(effect==8){ // Illusions: staggered refracted silhouettes.
   for(int i=0;i<3;i++){
     float n=float(i)-1.;
     vec2 q=p-vec2(n*.105*arrive,n*.025);
     float mask=length(vec2(q.x*1.35,q.y));
     outline+=bar(mask-.088,.0042)*(.52+.37*cos(time*5.+n))*(.65+.35*sin(q.y*90.+time*9.));
   }
 }else if(effect==9){ // Enchantment: curved ripples with musical spacing.
   float lines=bar(sin(r*64.-time*10.+sin(angle*3.)*.7),.22);
   outline=lines*exp(-square((r-.12)/.112))*(.40+.60*pow(abs(sin(angle*2.+time)),2.));
 }else if(effect==10){ // Restraint and slow: the dial tightens around its centre.
   float edge=mix(.26,.10,smoothstep(.12,.88,time));
   outline=bar(r-edge,.004)+bar(r-edge*.75,.005)*pow(max(0.,cos(angle*24.-time*3.)),12.);
 }else if(effect==12){ // Mind sliver: a narrow fracture opens through the haze.
   float crack=abs(p.x-.038*sin(p.y*36.)-.009*sin(p.y*121.));
   float reach=.19*smoothstep(.02,.22,time);
   outline=bar(crack,.0045)*(1.-smoothstep(reach*.72,reach+.001,abs(p.y)))
     *(1.-smoothstep(.38,1.02,time));
 }else{ // Utility and dispel: tracery breaks away into sparks.
   float edges=abs(abs(p.x)+abs(p.y)-.16*arrive);
   outline=bar(edges,.005)*smoothstep(.13,.66,noise(p*80.+time*2.))
     *(1.-smoothstep(.58,1.30,time));
 }
 vec3 glow=tint*oval(p,vec2(.23,.20))*.22;
 vec3 line=mix(tint,vec3(1.,.91,.74),clamp(outline*.62,0.,1.))*outline;
 vec3 sparks=vec3(0.);
 for(int i=0;i<24;i++){
   float n=float(i),a=hash(vec2(n,5.))*6.283185;
   vec2 loc=vec2(cos(a),sin(a))*(.04+time*(.11+.14*hash(vec2(n,8.))));
   loc.y+=time*.05;
   sparks+=mix(tint,vec3(1.,.8,.43),.40)*oval(p-loc,vec2(.0035,.005))*.61;
 }
 return (glow+line+sparks)*fade;
}
void emit(vec3 c){
 float alpha=clamp(max(max(c.r,c.g),c.b),0.,1.);
 gl_FragColor=vec4(clamp(c/max(alpha,.0001),0.,1.),alpha);
}
void main(){
 vec2 uv=gl_FragCoord.xy/size;
 vec2 aspect=vec2(size.x/size.y,1.);
 if(time<=0. || time>=1.75){gl_FragColor=vec4(0.);return;}
 vec3 color=vec3(0.);
 if(effect==4){emit(drum(uv,aspect));return;}
 if(effect==5){emit(inspiration(uv,aspect));return;}
 if(effect>=6){emit(arcana(uv,aspect));return;}
 if(effect!=0){emit(bolt(uv,aspect));return;}
 vec2 p=(uv-origin)*aspect;
 float r=length(p),age=max(time-.49,0.),hit=step(.49,time);
 vec2 dir=p/max(r,.001);
 float waveAge=max(age-.09,0.);
 float radius=.032+waveAge*.91;
 float turbulence=fbm(p*34.-vec2(time*2.,time*12.));
 // A turbulent fire cloud breaks into radial tongues as it expands.
 float charge=(1.-smoothstep(.46,.51,time))*smoothstep(.04,.46,time);
 float gather=smoothstep(0.,.30,time)*(1.-smoothstep(.47,.53,time));
 float angle=atan(p.y,p.x+.0001);
 float cloudSize=.048+.36*(1.-exp(-age*6.9));
 float flow=fbm(p*20.-dir*age*3.2-vec2(0.,age*2.2));
 float fine=fbm(p*47.-dir*age*5.-vec2(0.,age*3.0));
 float tongues=sin(11.*angle+3.3*flow)+.48*sin(19.*angle-5.6*flow);
 float front=cloudSize*(.95+.23*tongues+1.05*(flow-.48));
 float burn=1.-smoothstep(front*.71,front*1.13,r);
 float pockets=smoothstep(.16,.78,flow*.63+fine*.37);
 float cooling=1.-smoothstep(.22,.82,age);
 float ignition=hit*smoothstep(0.,.047,age);
 float density=ignition*cooling*burn*mix(.59,1.,pockets);
 float cavity=smoothstep(.15,.6,age)*(1.-smoothstep(.02,cloudSize*.66,r));
 density*=1.-cavity*.74;

 float heat=clamp(pockets*.72+burn*.34-r*.39-age*.47,0.,1.);
 vec3 flame=mix(vec3(.53,.041,.006),vec3(1.,.24,.027),smoothstep(.12,.56,heat));
 flame=mix(flame,vec3(1.,.67,.16),smoothstep(.41,.76,heat));
 flame=mix(flame,vec3(1.,.96,.77),smoothstep(.69,1.,heat));

 // White-hot ignition and short exposure bloom give the expansion a bright core.
 float coreSize=.017+.041*charge;
 float seed=charge*exp(-square(r/max(coreSize,.001))*.88);
 float ignitionCore=hit*exp(-age*13.)*exp(-square(r/(.056+.26*min(age,.19))));
 float emberGlow=charge*exp(-r*14.)*.37+ignition*cooling*exp(-r*5.)*.53;
 color=vec3(1.,.19,.015)*emberGlow;
 color=mix(color,flame,min(.97,density));
 color+=vec3(1.,.74,.34)*(seed*.85+ignitionCore*.97);
 float rim=exp(-square((r-radius-(turbulence-.5)*.013)/.012))*step(.09,age)*exp(-waveAge*4.6);
 color+=vec3(1.,.36,.07)*rim*.28;
 for(int i=0;i<46;i++){
  float id=floor(float(i)*62./46.);
  float ra=hash(vec2(id,2.)),rb=hash(vec2(id,7.)),rc=hash(vec2(id,11.));
  float angle=ra*6.2831853;
  vec2 ray=vec2(cos(angle),sin(angle));
  float lead=max(0.,age-rb*.045);
  vec2 position=ray*(.045+lead*(.32+.84*rb)*exp(-lead*.42));
  position.y+=.11*lead-.32*lead*lead;
  vec2 inward=ray*(.03+(.22+.31*rb)*pow(max(0.,1.-time/.52),1.6));
  position=mix(inward,position,hit);
  vec2 delta=p-position;
  float tail=max(0.,dot(-ray,delta));
  float crossAxis=abs(dot(vec2(-ray.y,ray.x),delta));
  float particle=exp(-pow(crossAxis/(.0014+rc*.0023),2.)-pow(tail/(.004+rb*.019),2.)-pow(max(0.,dot(ray,delta))/.0028,2.));
  float fade=mix(gather,exp(-lead*(2.7+rc*2.3)),hit);
  color+=particle*fade*vec3(1.,.24+.53*rc,.04+.22*rc)*(.45+.54*rb);
 }
 float ash=hit*smoothstep(.19,.44,age)*(1.-smoothstep(.57,1.24,age));
 float ashNoise=fbm(p*18.-vec2(age*.8,age*4.3));
 float smokeMask=(1.-smoothstep(.05,.46,r))*smoothstep(.48,.83,ashNoise);
 color=mix(color,vec3(.18,.122,.10),ash*smokeMask*.51);
 color*=1.-smoothstep(1.45,1.75,time);
 float peak=max(max(color.r,color.g),color.b);
 if(peak>.68){
  float mapped=.68+.26*(1.-exp(-(peak-.68)/.26));
  color*=mapped/peak;
 }
 emit(color);
}
`;
