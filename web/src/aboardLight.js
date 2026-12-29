import { transport } from './transport.js'
import { fittedLamp } from './cockpitDesk.js'
import { finishes, stock } from './finishes.js'
import kelvinURL from '/ship/kelvin.bin?url'
import { condition, readKelvin } from './kelvin.js'
import { SternTrack } from './wake.js'
import { riseRange, turnRange } from './pantry.js'
import { channels } from './texels.js'
// Portable light model. The ship stays at the origin for tracking precision.
// Sky and water move relative to the deck. All distances below are metres.
import * as T from 'three'
import timber from './materials/rough_wood_Diffuse.jpg?url'

import shadeURL from './materials/deckShade.bin?url'
import fieldURL from './materials/field.bin?url'
import { floorcloth } from './floorcloth.js'
async function packed(url) {
  const r = await fetch(url)
  if (!r.ok) throw Error('Missing illumination data')
  return new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
}
const rigging = `
uniform float clock;
uniform mat4 yards[16];
uniform vec4 trim[64];
vec3 sheet(vec3 p,int i){
 // One initialized return value for ANGLE's inlined canvas and rope shaders.
 vec3 result=p;
 int base=4*clamp(i,0,15);
 vec4 o=trim[base],a=trim[base+1],b=trim[base+2],s=trim[base+3];
 vec3 d=p-o.xyz;
 float u=dot(d,a.xyz),z=dot(d,b.xyz),g=1.-s.x;
 if(o.w==1.){
   float v=clamp(-d.y/a.w,0.,1.2),t=u/s.w;
   float hang=smoothstep(0.,.085,v);
   float fold=.2*sin(46.*v+5.*t+sin(2.1*u))+.1*sin(3.7*u+11.*v);
   float wave=sin(clock*7.3-6.*v+u*1.1)*s.z*.45*v;
   float depth=b.w*v+(z-b.w*v)*s.y*(.75*s.x+.25)+s.x*wave+g*(s.x*2.1*sin(3.14159*v)+hang*(fold+.16));
   float height=-d.y*s.x+hang*g*(.62-.35*t*t)*(.8*v+.2);
   result=mix(p,o.xyz+u*a.xyz+depth*b.xyz-vec3(0,height,0),hang);
 }
 else if(o.w==2.){
   vec3 q=d-u*a.xyz;
   float v=clamp(length(q)/6.,0.,1.);
   result=o.xyz+u*a.xyz*(s.x*.93+.07)+(q+b.xyz*(z*(s.y-1.)+.32*sin(8.3*clock-8.*v+.7*u)*s.z*v))*(s.x*.9+.1);
 }
 else result=p-a.xyz*u*g*.93+b.xyz*(z*(s.y-1.)+.32*sin(6.9*clock-9.*u/a.w+.5*d.y)*s.z*s.x);
 return result;
}
vec3 place(vec3 p,float id){
 int i=int(mod(id,32.));
 if(id>=32.)p=sheet(p,i);
 return (yards[i]*vec4(p,1.)).xyz;
}
`
const gunVarying = `
#ifdef ORDNANCE
 varying vec3 stockPosition;
#endif
`
const vert =
  gunVarying +
  `
 attribute vec4 grain,paint,surf;
 varying vec4 tint,finish;
 varying vec3 P,N;
 flat varying float kind;
 #ifdef CANVAS
 uniform int slot;
 ` +
  rigging +
  `
 #endif
 #ifdef BUNTING
 uniform float clock;
 uniform vec3 staff;
 #endif
 void main(){
   vec3 p=position/450.,n=grain.xyz/127.;
   #ifdef ORDNANCE
    stockPosition=p;
   #endif
   tint=paint;finish=surf;kind=grain.w;
   #ifdef CANVAS
    p=sheet(p,slot);
   #endif
   #ifdef BUNTING
    float x=surf.z, y=1.-surf.w;
    float f=kind==15.?5.2:2.45;
    p=staff+vec3(-1.94*x*f,-y*f-.27*x*x*f,x*f*(.38+.12*sin(9.5*x-6.2*clock-1.2*y)+.039*sin(19.*x-9.7*clock+3.*y)));
   #endif
   #ifdef USE_INSTANCING
    p=(instanceMatrix*vec4(p,1.)).xyz;n=mat3(instanceMatrix)*n;
   #endif
   P=(modelMatrix*vec4(p,1.)).xyz;
   N=normalize(mat3(modelMatrix)*n+vec3(.00001));
   gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
 }
`
const frag =
  gunVarying +
  `
 varying vec3 P,N;
 flat varying float kind;
 varying vec4 tint,finish;
 uniform sampler2D wood,rug;
 uniform highp sampler2DArray shadeMap;
 uniform highp sampler3D field,bounceGrid,rooms;
 uniform float ports;
 const vec4 profiles[17]=vec4[17](${['paint', 'wood', 'deck', 'metal', 'cloth', 'gold', 'carved', 'hull', 'lamp', 'flame', 'glass', 'grating', 'canvas', 'copper', 'ink', 'ensign', 'admiral'].map((k) => 'vec4(' + finishes[stock[k] ?? 'canvas'].map((v) => v.toFixed(3)).join(',') + ')').join(',')});
 vec4 probe(float ix,float x,float layer,vec3 ray,float blur){
   vec3 d=ray*4.5+vec3((x-ix)*4.,0.,0.);
   vec2 o=d.xz/max(.0001,dot(abs(d),vec3(1.)));
   if(d.y<0.)o=(1.-abs(o.yx))*(step(vec2(0.),o)*2.-1.);
   vec2 uv=clamp(o*.5+.5,.016,.984);
   float slice=layer+ix*4.;
   vec3 at=vec3(uv.x,(uv.y+floor(slice/224.))*.25,mod(slice,224.)/224.);
   vec4 a=textureLod(rooms,at,0.),b=textureLod(rooms,at+vec3(0.,.5,0.),0.);
   return mix(a*a,b*b,blur);
 }
 float deckNumber(float y){
    if(y< -3.)return 0.;
    if(y< -.25)return 1.;
    if(y<1.9)return 2.;
    if(y<4.12)return 3.;
    if(y<6.38)return 4.;
    return y<8.72?5.:6.;
 }
 uniform vec3 sun,burst;
 uniform float photoGain,day,clock,flash,grade;
 uniform vec3 lamps[5];
 float hash(float n){return fract(sin(n*12.317)*43758.5453);}
 vec3 ensign(vec2 uv,bool admiral){
   vec2 d=abs(uv-.5);
   vec3 red=vec3(.53,.016,.011),ivory=vec3(.95,.91,.79);
   if(admiral||uv.x>.5||uv.y<.5)return d.x<.036||d.y<.067?red:ivory;
   d=abs(vec2(uv.x,1.-uv.y)-.25);
   if(d.x<.031||d.y<.045)return red;
   if(d.x<.048||d.y<.064)return ivory;
   return abs(d.x-d.y)<.014?red:abs(d.x-d.y)<.044?ivory:vec3(.017,.043,.145);
 }
 void main(){
   vec3 n=normalize(N),view=cameraPosition-P;
   float dist=length(view);view/=max(.001,dist);
   if(dot(n,view)<0.)n=-n;
   float h=P.y-(P.x<3.?1.6*pow(abs(P.x-3.)/31.,2.):.95*pow(abs(P.x-3.)/25.,2.));
   // Hatches are cut through both the planks and their lining at export.
   bool batteryFloor=kind==2.&&h>.45&&h<5.35&&n.y>.7;
   vec2 footprint=fwidth(P.xz);
   bool outside=h>7.1&&(P.x> -16.5||h>9.63)||h>5.12&&P.x>1.&&P.x<11.&&abs(P.z)<4.;
   vec3 col=tint.rgb*tint.rgb;
   float air=outside?1.:clamp(.1+.14*(h-.25),.085,.8);
   float sky=tint.a*tint.a,metal=finish.b,rough=max(.16,finish.g);
   float light=air*(.32+.68*sky);
   vec3 an=abs(n);
   vec2 st=an.y>.66?P.xz:(an.x>an.z?P.zy:P.xy);
   float courseZ=st.y/.23;
   float row=floor(batteryFloor?courseZ:st.y*4.2),offset=hash(row);
   float cut=kind==2.?offset:hash(floor(st.y*.75));
   vec2 woodUV=vec2(.39*st.x+cut,st.y*.95);
   #ifdef ORDNANCE
     vec3 q=stockPosition;
     woodUV=vec2(q.x+q.z*.27,q.y+q.z*.17)*vec2(.46,1.33);
   #endif
   vec3 timber=texture2D(wood,woodUV).rgb;
   float grain=clamp(.5+(timber.r-.385)*2.42,.08,1.);
   vec3 uvw=((P+n*.119).xzy+vec3(33.,8.,7.))/vec3(64.,16.,20.);
   vec4 bounce=texture(field,uvw).rgba;bounce*=bounce;
   if(P.y>12.75)bounce=vec4(1.,1.,0.,0.);

   float shadow=0.,bearing=0.;
   if(n.y>.7&&kind!=4.&&kind!=12.){
     // Four lower decks only have contact shade, so each pair fits an RG layer.
     float layer=deckNumber(h);
     vec2 contacts=texture(shadeMap,vec3(uvw.xy,layer<4.?floor(layer*.5):layer-2.)).rg;
     if(layer<4.)contacts=vec2(mod(layer,2.)<1.?contacts.r:contacts.g,0.);
     float deck=h<4.12?2.9:h<6.38?5.1:h<8.72?7.25:9.45;
     float atDeck=abs(h-deck-.16*(1.-P.z*P.z/56.25));
     float k=kind==2.?1.:(1.-smoothstep(.05,.19,atDeck));
     bearing=k*contacts.x*mix(.35,1.,ports);
     shadow=contacts.y*k*day;
   }
   float hearth=0.;
   if((kind==3.||kind==0.)&&abs(P.x-${turnRange - 16.9})<1.48&&abs(P.z)<1.27&&P.y>3.32){
     hearth=1.-smoothstep(5.,5.61,P.y);
     if(kind==0.&&P.y<3.56)grain=mix(.5,grain,.16);
   }
   if(kind==2.||kind==1.||kind==0.||kind==7.||kind==6.||kind==14.){
     float board=kind==2.?1.:.1;
     // Match the pale oil coat and sanded planks of the covered batteries.
     if(kind==0.&&distance(tint.rg,vec2(.7,.5385))<.004&&abs(P.z)>1.&&h>.62&&h<7.18&&P.x> -18.8){
       col=mix(vec3(.665,.548,.372),vec3(.674,.516,.291),step(2.87,h)*step(h,5.07));
     }
     if(kind==2.&&h>.5&&h<7.18&&n.y>.9){
       col=mix(col,mix(vec3(.308,.234,.163),vec3(.403,.336,.247),step(2.84,h)),.65);
     }
     float line=abs(fract(st.y*4.2)-.5);
     float seam=1.-smoothstep(.003,.012+fwidth(st.y)*3.,.5-line);
     seam*=1.-smoothstep(.032,.11,fwidth(st.y));
     float butt=(1.-smoothstep(0.,.001+fwidth(st.x)*.19,abs(fract(st.x*.205+offset)-.5)))*(1.-smoothstep(.05,.23,fwidth(st.x)));
     // Oil paint hides the grain. Scrubbed decks keep a quiet one under crisp seams.
     col*=(kind==0.?mix(.85,1.1,grain):kind==2.?mix(.58,1.33,grain):mix(.50,1.4,grain))*(.78+mix(.52,offset,board)*.32);
     if(batteryFloor){
       // Match the gun-deck 230 mm strakes and staggered butts. The paired
       // heads sit on each beam and either side of the 6.8 m planking ends.
       float lower=1.-step(1.14,h);
       float frame=P.x/1.7,course=(frame+fract(row*.25)*4.)*.25;
       float u=(fract(course+.5)-.5)*6.8;
       float across=(fract(courseZ+.5)-.5)*.23+(timber.g-.38)*.009;
       float width=.0048+.0015*grain+lower*(.001+.005*smoothstep(.54,.81,grain));
       float aa=max(.0006,.53*max(footprint.x,footprint.y));
       float dx=max(.0006,.52*footprint.x),dz=max(.0006,.52*footprint.y);
       float gapX=(1.-smoothstep(width-dx,width+dx,abs(u)))*min(1.,width/dx);
       float gapZ=(1.-smoothstep(width-dz,width+dz,abs(across)))*min(1.,width/dz);
       vec2 hole=vec2(min(abs(fract(frame)-.5)*1.7,abs(abs(u)-.055)),abs(across)-.049);
       float nail=(1.-smoothstep(.017-aa,.017+aa,length(hole)))*min(1.,.000289/(aa*aa));
       float pay=max(gapX,gapZ);
       col=mix(col,vec3(.012,.008,.006)*(.69+.71*grain),pay);
       col=mix(col,vec3(.008,.006,.005)*(.66+.81*grain),nail);
       rough=mix(rough,.59-.27*nail,max(pay,nail));
       // The exposed edges roll into the paying, with shallow cupping inboard.
       vec2 d=vec2(u,across);
       vec2 roll=sign(d)*(1.-smoothstep(vec2(.003),vec2(.014),abs(abs(d)-width)));
       n=normalize(n+vec3(-.28*roll.x,0.,-.28*roll.y+.059*sin(courseZ*6.283185))*(1.-smoothstep(.004,.024,aa)));
     }else col*=max(.28,1.-board*(seam*.62+butt*.51));
     if((kind==2.||kind==0.)&&an.y>.96&&P.x< -19.&&(abs(h-5.24)<.14||abs(h-7.39)<.14)&&n.y>.94){
       // Align the painted squares to windowSeats, including the aft infill.
       float tile=mod(floor((P.x+(h<7.16?29.4:29.8))/.62)+floor(P.z/.62),2.);
       col=mix(vec3(.032,.036,.042),vec3(.65,.616,.534),tile)*(.94+grain*.12);
       vec2 r=abs(vec2(P.x+26.67,P.z-1.55))/vec2(1.54,1.84);
       if(max(r.x,r.y)<1.&&h<7.16){
          vec2 tex=vec2((P.z-1.55)/3.68,(P.x+26.67)/3.08)+.5;
          col=texture2D(rug,tex).rgb*(.89+grain*.28);
          rough=.96;
       }
       else rough=.39;
     }
     if(kind==7.)col=h<0.?vec3(.19,.064,.03):vec3(.045,.029,.017);
   }else if(kind==12.||kind>=15.){
     col=kind==12.?vec3(.85,.76,.568):ensign(finish.ba,kind==16.);
     float seam=abs(fract(dot(P,vec3(.9,.07,1.14)))-.5);
     col*=(.87+.21*grain)*(.86+.14*smoothstep(.001,.048,seam));
     metal=0.;rough=.94;light=1.;
   }else if(kind==4.)col*=.78+.43*grain;
   if(kind==5.){metal=.86;rough=.31;}
   if(kind==3.){
     metal=max(.28,metal);
     // Keep the wood sampler from printing long plank streaks on turned metal.
     grain=mix(.5,grain,.36);
     col*=.76+.41*grain;
     if(hearth>0.){
       if(tint.r<.26)col=mix(col,vec3(.037,.037,.036)*(.63+.63*grain),hearth);
       rough=clamp(rough+.08*hearth,.28,.74);
     }
   }
   #ifdef ORDNANCE
     if(kind==1.){
       float wheel=step(.406,abs(q.z))*step(q.y,-.63);
       float radius=length(vec2(min(abs(q.x+.055),abs(q.x-1.24)),q.y+(q.x<.6?.915:.889)));
       wheel*=step(radius,q.x<.6?.192:.218);
       float rings=sin(radius*218.+timber.r*12.);
       float board=tint.r*tint.r/.492;
       if(board>.85&&board<1.1&&abs(tint.g*tint.g-.232*board)<.005)
         col=vec3(.524,.212,.034)*board*(.93+grain*.12);
       col=mix(col,vec3(.123,.09,.061)*(.58+grain*.65)*(.95+.106*rings),wheel);
       col*=.8+.2*smoothstep(-.86,-.42,q.y);
       rough=.46+.19*grain;
     }
     if(kind==3.)rough=clamp(rough+.19*(grain-.42),.23,.62);
   #endif
   float deckSun=outside?day*(1.-shadow*.96):0.;
   if(kind==0.&&P.x< -18.&&h>4.9&&h<9.6&&tint.r>tint.b+.13&&tint.r>.55)
      col=mix(col,vec3(.54,.60,.615)*(.88+.23*grain),.84);
   if(kind==0.&&P.x< -20.45&&h>2.84&&h<5.02&&an.y<.62){
      // The wardroom screens and locker panels are the same ochre
      // and cream components that the desktop finish treats as mahogany.
      bool trim=distance(tint.rg,vec2(.721,.548))<.006;
      if(trim||distance(tint.rg,vec2(.787,.755))<.006){
        col=(trim?vec3(.058,.021,.011):vec3(.198,.079,.031))*(.83+.34*grain);
        rough=.46;
      }
   }
   if(kind==1.&&P.x< -18.&&tint.b<.47){col*=vec3(1.,.83,.76);rough=.32;}
   if(kind==1.||kind==2.||kind==0.){
     n=normalize(n+.099*(grain-.5)*normalize(cross(n,vec3(.77,.61,.52))));
   }
   vec4 profile=profiles[clamp(int(kind+.5),0,16)];
   if(kind==1.&&P.x< -18.&&h>2.85)profile=vec4(${finishes.varnish.join(',')});
   if(kind==2.&&!outside)profile=vec4(${finishes.wornOak.join(',')});
   if(kind==0.&&min(col.r,min(col.g,col.b))>.48)profile=vec4(${finishes.whitewash.join(',')});
   #ifdef ORDNANCE
     if(kind==1.)profile=vec4(${finishes.gunStock.join(',')});
   #endif
   float pore=(grain-.5)*profile.y;
   rough=clamp(mix(rough,profile.x,.23)-pore*.54,.08,1.);
   col*=1.+pore;
   float ndl=max(0.,dot(n,sun));
   float gloss=pow(max(0.,dot(normalize(view+sun),n)),mix(136.,5.,rough));
   float shade=.68+.32*n.y;
   float occlusion=outside?.72+.28*bounce.g:.34+.66*bounce.g;
   float diffuse=min(.76,bounce.r*2.9+bounce.a*1.67);
   float ambient=outside?.14+.73*day:.17+day*(.095+.29*light+diffuse*mix(.45,1.,ports));
   if(P.y<.1)ambient+=.18;
   float cabin=step(P.x,-18.)*step(4.96,h)*step(h,9.65);
   ambient+=cabin*day*(.28+.49*smoothstep(18.,31.,-P.x));
   float warm=finish.r*finish.r*3.3;
   for(int i=0;i<5;i++){
      vec3 d=lamps[i]-P;
      if(lamps[i].y< -2. && P.y< -2.){
        float r2=dot(d,d);
        float facing=max(0.,.38+.62*dot(n,d)*inversesqrt(max(.001,r2)));
        warm+=2.1*facing*max(0.,1.-r2*.054)/(.5+r2);
      }else{
        warm+=1.32*max(0.,1.-abs(d.y)*.49)*max(0.,1.-dot(d,d)*.089)/(.46+dot(d,d));
      }
   }
   warm=warm*(.55+min(1.,bounce.b*5.)*.45)+bounce.b*.55;
   // The masonry and the iron casing shield the outer tiles from
   // the fire. Limit the portable lamp approximation to the opening.
   if(hearth>0.){
     vec3 bed=(P-vec3(${turnRange - 17.9},${3.84 + riseRange},-.17))*vec3(1.,1.,.5);
     float door=1.-smoothstep(.02,.097,dot(bed,bed));
     warm*=mix(1.,.17+.66*door,hearth);
   }
   warm*=.96+.044*sin(clock*8.2+P.x);
   vec3 d=burst-P;
   warm+=flash*9./(1.+dot(d,d));
   vec3 lit=col*(ambient*occlusion*(shade*vec3(.88,.935,1.)+.13*max(0.,dot(n,vec3(-.45,.22,.58))))+deckSun*(.98*ndl+.055)+vec3(1.,.52,.206)*warm*1.4);
   if(h>2.91&&h<5.28&&abs(P.x-15.82)<2.6&&abs(P.z)<2.6){
     vec3 aperture=vec3(15.821,5.42,.565)-vec3(P.xy,abs(P.z));
     float opening=1.-smoothstep(.18,2.13,length(aperture.xz));
     float face=max(0.,dot(n*vec3(1.,1.,sign(P.z)),normalize(aperture)));
     lit+=day*occlusion*opening*col*vec3(.83,.93,1.)*(.33+face*1.27);
   }
   // Interior bounce off the painted lining. Keep it below the overhead
   // and taper off inboard rather than raising the entire exposure.
   float battery=smoothstep(2.8,4.2,abs(P.z))*(1.-smoothstep(6.9,7.45,abs(P.z)))*step(.68,h)*step(h,7.18);
   float rimLight=day*ports*max(0.,dot(n,normalize(vec3(.15,.42,sign(P.z)))));
   lit+=battery*occlusion*col*(vec3(.48,.34,.20)*(.11+day*.22)+vec3(.57,.68,.8)*rimLight*.42);
   float middle=step(2.89,h)*step(h,5.1);
   float dx=abs(fract((P.x+24.2-1.7*middle)/3.4+.5)-.5)*3.4;
   float windowLight=battery*(1.-smoothstep(.3,1.65,dx))*day*ports;
   lit+=col*windowLight*occlusion*vec3(.42,.49,.61)*(.48+.52*n.y);
   if(kind==2. && h<7.15 && !(P.x< -19. && h>5.))lit*=vec3(.93,.87,.79)*(.88+.22*grain);
   if(kind==12.)lit+=col*day*vec3(.36,.245,.13)*max(0.,-dot(n,sun));
   lit+=mix(vec3(.22),col,metal)*gloss*(.33+.97*metal)*(.25+day)*(.4+ndl);
   if(kind==3.&&abs(P.x-19.255)<.445&&abs(abs(P.z)-3.067)<.14&&P.y>4.211&&P.y<4.409){
     float heat=(1.-smoothstep(4.221,4.307,P.y))*(.49+.44*grain);
     float lip=1.-smoothstep(.003,.012,abs(P.y-4.367));
     float well=(1.-smoothstep(.102,.113,length(vec2(P.x-19.255,abs(P.z)-3.067))))*(1.-smoothstep(4.339,4.365,P.y));
     lit*=(1.-.57*heat)*(1.+.28*lip)*(1.-.66*well);
     rough=clamp(rough+.22*heat-.085*lip,.14,1.);
   }
   float ceiling=1.-smoothstep(.24,.69,min(abs(h-2.86),abs(h-5.06)));
   float reflectedOak=ceiling*smoothstep(.08,.84,-n.y)*smoothstep(-18.,-15.,P.x)
      *(1.-smoothstep(21.,24.,P.x))*(1.-smoothstep(5.7,7.2,abs(P.z)));
   lit+=col*vec3(.32,.212,.127)*reflectedOak*occlusion*(.24+.76*diffuse)*day*ports;
   float aisle=smoothstep(-18.,-16.,P.x)*(1.-smoothstep(21.7,22.8,P.x))*step(.5,h)*step(h,4.9)*day*ports*occlusion;
   if(kind==2.&&n.y>.75){
     float lane=smoothstep(.55,3.9,abs(P.z))*(1.-smoothstep(5.22,7.15,abs(P.z)));
     float footprint=mix(.36,1.-smoothstep(.24,1.52,dx),smoothstep(2.05,5.52,abs(P.z)));
     lit+=col*vec3(.225,.242,.27)*aisle*lane*footprint*(.54+.62*diffuse);
   }
   if(kind==3.){
     vec3 ray=reflect(-view,n);
     float aperture=smoothstep(.57,.95,ray.z*sign(P.z))*(1.-smoothstep(.035,.23,abs(ray.y-.135)));
     lit+=sqrt(max(col,vec3(0.))+.012)*vec3(.45,.49,.54)*aisle*aperture*battery*(1.-rough)*(.68+.64*grain);
   }
   float facing=clamp(.83+.63*(.83*n.z*clamp(P.z*.5,-1.,1.)+.48*n.y),.28,1.43);
   lit*=mix(1.,.91*mix(1.,facing,day*ports*smoothstep(.8,4.2,abs(P.z))),battery);
   lit*=1.-bearing*.88;
   vec3 refl=reflect(-view,n);
   float band=smoothstep(.48,.91,refl.y)+.24;
   lit+=(.018+.22*metal)*(1.-rough)*band*(.28+light);
   #ifdef ORDNANCE
    if(kind==3.){
      float reflectedPort=pow(max(0.,dot(refl,normalize(vec3(.15,.14,sign(P.z))))),13.);
      lit+=vec3(.18,.22,.27)*day*ports*reflectedPort*(1.-rough);
      lit*=.7+.3*grain;
    }
   #endif
   if(cabin>.5&&rough<.42&&n.y>.68&&refl.x<-.05){
      vec3 w=P+refl*((-31.1-P.x)/refl.x);
      lit+=day*.16*(1.-bearing*.8)*vec3(.8,.9,1.)*smoothstep(.06,.24,abs(fract(w.z/1.3)-.5))*(1.-smoothstep(.25,1.6,abs(w.y-7.75)));
   }
   if(kind==9.||kind==8.)lit=vec3(1.9,1.04,.27)*(.92+.08*sin(clock*15.+P.z));
   if(!outside && kind!=8. && kind!=9.){
     vec4 gi=textureLod(bounceGrid,((P+n*.235).xzy+vec3(33.,8.,7.))/vec3(64.,16.,20.),0.);
     gi*=gi;
     float skyGain=day*mix(.38,1.,max(ports,cabin))*smoothstep(-2.,.45,h);
     vec3 warmLight=vec3(1.,.552,.245)*(.64-.16*day);
     lit=lit*.87+col*occlusion*(gi.rgb*skyGain*vec3(1.32,1.52,1.69)+warmLight*gi.a*.64);
     if(profile.w>0.&&rough<.78){
       float tier=step(-1.75,h)+step(.62,h)+step(2.9,h)+step(5.1,h)+step(7.25,h)+step(9.45,h);
       float x=clamp((P.x+31.)*.25,0.,15.);
       float layer=tier*64.+clamp((P.z+6.)*.25,0.,3.)+.5;
       float blur=smoothstep(.14,.62,rough);
       vec4 sampleRoom=mix(probe(floor(x),x,layer,refl,blur),probe(min(15.,floor(x)+1.),x,layer,refl,blur),fract(x));
       vec3 f=mix(mix(vec3(.04),col,metal),vec3(1.),pow(clamp(1.-dot(view,n),0.,1.),5.));
       lit+=(sampleRoom.rgb*skyGain+warmLight*sampleRoom.a)*profile.w*f*occlusion*(1.-rough)*(1.-rough);
     }
   }
   if(hearth>0.)lit*=mix(vec3(1.),mix(vec3(.48,.56,.63),vec3(.64,.70,.73),max(n.y,0.)),hearth);
   // Resolve the shallow coal bed separately from the ship's lamps.
   if((kind==14.||kind==9.||kind==8.)&&abs(P.x-${turnRange - 17.872})<.022&&abs(P.y-${3.84 + riseRange})<.125&&abs(P.z)<.49){
     float z=-P.z, v=P.y-${3.84 + riseRange};
     float crack=sin(z*81.+v*113.)+sin(v*72.-z*137.);
     float bed=sin(z*65.+v*14.+crack*.74)*sin(v*82.+z*16.-crack*.39)
       +sin(z*99.-v*42.)*.33+sin(z*17.)*.44+sin(z*222.+v*145.)*sin(v*191.-z*81.)*.41-v*7.5;
     float c=clamp(.63*bed+.34,.013,1.);
     lit=vec3(1.,.025+.175*c*c,.009)*c*c*(1.03+.28*sin(z*39.+clock*4.));
   }
   float haze=1.-exp(-dist*(outside?.0021:.003));
   lit=mix(lit,mix(vec3(.065,.083,.09),vec3(.68,.79,.85),day*air),haze);
   gl_FragColor=vec4(max(vec3(0.),mix(lit,lit*(1.+lit*.19)/(1.+.57*lit)-.009,grade)),1.);
   gl_FragColor.rgb*=photoGain;
     #include <colorspace_fragment>
 }
`

export function loadLighting(pool) {
  return Promise.all([
    pool.read('grain', () => new T.TextureLoader().loadAsync(timber).then((t) => channels(T, t, 'grain'))),
    packed(shadeURL),
    packed(fieldURL),
    transport(T),
    readKelvin(kelvinURL),
  ])
}
export function surfaces(scene, J, bones, sd, [map, occ, bytes, lighting, tow], breadth) {
  if (bytes.byteLength !== 160 * 40 * 100 * 4) throw Error('Light field layout mismatch')
  if (occ.byteLength !== 2048 * 512 * 5 * 2) throw Error('Deck shade layout mismatch')
  const field = new T.Data3DTexture(bytes, 160, 40, 100),
    shadeMap = new T.DataArrayTexture(occ, 2048, 512, 5)
  shadeMap.format = T.RGFormat
  for (const t of [field, shadeMap]) {
    t.minFilter = t.magFilter = T.LinearFilter
    t.needsUpdate = true
  }
  const rug = floorcloth(T, 0.75)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.anisotropy = 2
  const lamps = J.lamps.map((a) => new T.Vector3(...fittedLamp(a))),
    positions = lamps.slice(0, 5)
  const shell = new T.DataTexture(
    Uint16Array.from(breadth, (x) => T.DataUtils.toHalfFloat(x)),
    256,
    64,
    T.RedFormat,
    T.HalfFloatType
  )
  shell.minFilter = shell.magFilter = T.LinearFilter
  shell.needsUpdate = true
  const atlas = new T.DataTexture(tow, 512, 2048)
  atlas.minFilter = atlas.magFilter = T.LinearFilter
  atlas.needsUpdate = true
  const u = {
    towField: atlas,
    layers: new T.Vector2(),
    loading: new T.Vector4(),
    shell,
    photoGain: 1,
    grade: 1,
    field,
    ...lighting,
    shadeMap,
    rug,
    ports: 1,
    clock: 0,
    storm: 0,
    way: 0,
    bend: new T.Vector3(),
    yards: bones,
    trim: sd,
    day: 1,
    wood: map,
    lamps: positions,
    sun: new T.Vector3(),
    burst: new T.Vector3(),
    flash: 0,
  }
  const uniforms = Object.fromEntries(Object.entries(u).map(([k, value]) => [k, { value }]))
  const make = (defines = {}, extra = {}) =>
    new T.ShaderMaterial({
      uniforms: { ...uniforms, ...extra },
      defines,
      vertexShader: vert,
      fragmentShader: frag,
      side: T.DoubleSide,
    })
  const gunMaterial = make({ ORDNANCE: 1 })
  const mat = make()
  const sky = new T.Mesh(
    new T.SphereGeometry(360, 24, 12),
    new T.ShaderMaterial({
      uniforms,
      side: T.BackSide,
      depthWrite: false,
      vertexShader:
        'varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform float day,photoGain,storm;uniform vec3 sun;varying vec3 ray;
   void main(){
     vec3 d=normalize(ray);
     vec3 sky=mix(vec3(.92,.875,.75),vec3(.08,.335,.665),pow(smoothstep(-.03,.7,d.y),.54));
     sky=mix(sky,vec3(.18,.24,.29)+.18*(1.-abs(d.y)),storm);
     float s=max(dot(d,sun),0.)*(1.-storm);
     gl_FragColor=vec4(mix(vec3(.014,.027,.063),sky+vec3(1.,.87,.67)*(.35*pow(s,16.)+1.6*pow(s,900.)),day),1.);
     gl_FragColor.rgb*=photoGain;
     #include <colorspace_fragment>
   }`,
    })
  )
  sky.renderOrder = 5
  const track = new SternTrack()
  // Keep a coarse horizon but resolve the two shoulders in the walkable view.
  const water = new T.PlaneGeometry(940, 940, 192, 144).rotateX(-Math.PI / 2)
  const grid = water.attributes.position
  const expand = (x, r) => r * x + (470 - r) * x ** 17
  for (let i = 0; i < grid.count; i++) {
    grid.setX(i, expand(grid.getX(i) / 470, 65))
    grid.setZ(i, expand(grid.getZ(i) / 470, 30))
  }
  const sea = new T.Mesh(
    water,
    new T.ShaderMaterial({
      uniforms,
      side: T.DoubleSide,
      vertexShader: `uniform float storm,clock;
    uniform sampler2D towField;
    uniform vec2 layers;
    uniform vec4 loading;
    uniform vec3 bend;
    varying vec3 p;
    void main(){
      p=(modelMatrix*vec4(position,1.)).xyz;
      float a=max(0.,-p.x-29.);
      float z=p.z-dot(vec3(bend.x,bend.y-bend.x,bend.z-bend.y),vec3(smoothstep(0.,12.,a),smoothstep(12.,36.,a),smoothstep(36.,80.,a)));
      if(abs(z)<31.&&p.x> -96.&&p.x<32.){
        float freeWave=max(smoothstep(1.,17.,a),smoothstep(9.,20.,abs(z)));
        float a1=sin(.19*p.x+.43*z+.47*clock),a2=sin(.53*p.x-.32*z+.78*clock+a1);
        vec2 q=vec2(p.x,z)+freeWave*vec2(.46*a1+.21*a2,.38*a2-.14*a1);
        vec2 uv=vec2((q.x+96.125)/128.,((q.y+32.125)/64.+layers.x)/8.);
        vec4 field=mix(textureLod(towField,uv,0.),textureLod(towField,uv+vec2(0,.125),0.),layers.y);
        p.y+=dot((field*255.-128.)/127.,loading)*(1.+freeWave*(.16*a2+.12*a1))*smoothstep(-96.,-65.,p.x)*(1.-smoothstep(29.,32.,p.x))*(1.-smoothstep(23.,31.,abs(z)));
      }
      p.y+=storm*(1.1*sin(.14*p.x+.1*p.z+clock)+.56*sin(.18*p.z-clock*.8));
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
      fragmentShader: `uniform sampler2D shell;uniform vec3 sun,bend;uniform float clock,day,photoGain,way;varying vec3 p;
    void main(){
      float beam=texture(shell,vec2((p.x+33.)/64.,(p.y+8.)/20.)).r;
      if(beam>.001&&abs(p.z)<beam+.035&&p.x> -32.9&&p.x<30.9)discard;
      float aft=max(0.,-p.x-29.);
      float drift=dot(vec3(bend.x,bend.y-bend.x,bend.z-bend.y),vec3(smoothstep(0.,12.,aft),smoothstep(12.,36.,aft),smoothstep(36.,80.,aft)));
      float side=abs(p.z-drift);
      float speed=smoothstep(.3,3.4,way);
      float lane=side-2.-.18*aft;
      float arm=side-mix(beam+.6,5.1+.353*(28.-p.x),1.-smoothstep(12.,21.,p.x));
      vec2 q=p.xz+vec2(clock*2.1,.4*clock);
      float n=.48*sin(q.x*.95+sin(q.y*1.5))+.38*cos(q.y*1.9+q.x*.78+sin(q.x*1.7+clock));
      n+=.32*sin(q.x*2.6+q.y*4.3+2.1*n)+.14*sin(q.x*7.-q.y*5.9+1.7*n);
      n+=speed*.38*sin(aft*9.81/max(way*way,3.)+side*.35)*exp(-aft*.037-.011*side*side)*smoothstep(0.,4.,aft);
      vec3 r=normalize(cameraPosition-p);
      vec3 normal=normalize(cross(dFdx(p),dFdy(p))); normal*=sign(normal.y); float f=pow(1.-clamp(abs(dot(r,normal))+.13*n,.0,1.),3.);
      vec3 c=mix(vec3(.006,.087,.126),vec3(.54,.68,.77),f)+.042*n;
      c+=vec3(1.,.93,.75)*pow(max(0.,dot(reflect(-r,normalize(normal+vec3(n*.22,0.,n*.18))),sun)),75.);
      float churn=exp(-abs(lane+n)*.67-.024*aft)*smoothstep(25.,30.,-p.x);
      float curl=exp(-abs(arm+n)*1.4-.026*abs(29.-p.x))*smoothstep(0.,6.,29.-p.x);
      float edge=exp(-abs(side-beam-.4+n*.5)*1.6)*(1.-smoothstep(27.,30.,abs(p.x)));
      float froth=exp(-side*side/(11.+aft*.55)-.014*aft)*smoothstep(0.,12.,aft);
      float foam=speed*(churn*.65+curl*.85+edge+froth*(.28+.18*n));
      c=mix(c,vec3(.033,.06,.07),.4*edge);
      c+=vec3(0.,.045,.039)*foam;
      c=mix(c,vec3(.83,.88,.9),smoothstep(.27,1.1,foam*(1.+n*.56)));
      c=mix(c,vec3(.62,.732,.79),smoothstep(55.,300.,distance(p,cameraPosition)));
      gl_FragColor=vec4(c*(.08+.92*day),1.);
      gl_FragColor.rgb*=photoGain;
     #include <colorspace_fragment>
    }`,
    })
  )
  sea.renderOrder = 4
  scene.add(sea, sky)
  return {
    uniforms,
    sea,
    sky,
    material(id, s) {
      if (id.startsWith('gun/')) return gunMaterial
      if (id.startsWith('flag/'))
        return make({ BUNTING: 1 }, { staff: { value: new T.Vector3(...J.flags[s]) } })
      if (id.startsWith('sail/')) return make({ CANVAS: 1 }, { slot: { value: s.b } })
      return mat
    },
    block: new T.ShaderMaterial({
      uniforms,
      vertexShader:
        rigging +
        `
      attribute vec4 bQ,bP;
      attribute float bC;
      varying vec3 N,V;
      vec3 turn(vec3 v){
        vec3 r=v+2.*cross(bQ.xyz,cross(bQ.xyz,v)+bQ.w*v);
        return mat3(yards[int(mod(bC,32.))])*r;
      }
      void main(){
        V=position;
        N=turn(normal);
        gl_Position=projectionMatrix*viewMatrix*vec4(place(bP.xyz,bC)+turn(position)*bP.w,1.);
      }`,
      fragmentShader: `
      varying vec3 N,V;
      uniform float day,photoGain;uniform vec3 sun;
      void main(){
        vec3 n=normalize(N);
        float grain=.94+.06*sin(43.*V.y+21.*V.x);
        float strop=1.-smoothstep(.06,.09,abs(V.z));
        vec3 wood=mix(vec3(.224,.096,.031)*grain,vec3(.028,.021,.014),strop);
        gl_FragColor=vec4(wood*(.26+.74*day)*(.47+.56*max(0.,dot(n,sun))+.16*n.y)*photoGain,1.);
        #include <colorspace_fragment>
      }`,
    }),
    rope: new T.ShaderMaterial({
      uniforms,
      side: T.DoubleSide,
      vertexShader:
        rigging +
        `
    attribute vec4 A,B,L;attribute float dye;
    varying vec3 shade,across,front;varying float radial,lay;
    uniform highp sampler3D field;uniform float ports;
    void main(){
       radial=position.y;
       vec3 a=place(A.xyz,L.z),b=place(B.xyz,L.w);
       float t=mix(L.x,L.y,position.x);
       vec3 p=mix(a,b,t);p.y-=4.*t*(1.-t)*B.w*length(a-b);
       vec3 side=normalize(cross(b-a,cameraPosition-p)+vec3(.00001));
       across=side;
       front=normalize(cross(side,b-a));
       float run=max(0.,-4.-dye);
       lay=dye< -3.?((position.x*length(b-a)+run+(position.x-.5)*A.w)*(A.w>.023?.377:.45)/max(.009,A.w)+position.y*.573)
         :(t*length(b-a)/max(.02,3.45*A.w)+position.y*.52);
       p+=(b-a)/max(.0001,length(b-a))*(position.x-.5)*A.w;
       p+=side*position.y*max(A.w,.00048*distance(cameraPosition,p));
       shade=dye==1.||dye==6.?vec3(.04,.027,.015):dye==4.?vec3(.17,.125,.075):vec3(.32,.213,.116);
       if(dye< -3.){
          vec4 f=textureLod(field,(p.xzy+vec3(33.,8.,7.))/vec3(64.,16.,20.),0.);
          f*=f;
          shade*=mix(.39,.84,ports)*(.55+.45*f.g)*(.81+min(.54,f.r*2.7+f.a));
          if(A.w>.023)shade*=vec3(.89,.84,.79);
       }
       gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
      fragmentShader: `varying vec3 shade,across,front;varying float radial,lay;uniform float day,photoGain;uniform vec3 sun;
    void main(){
      float phase=6.28318*lay+.88*radial*radial*radial;
      float twist=1.+.18*sin(phase)*(1.-smoothstep(.12,.48,fwidth(lay)));
      float groove=smoothstep(.27,.99,cos(phase))*(1.-smoothstep(.115,.49,fwidth(lay)));
      twist*=1.-.51*groove;
      twist+=.084*sin(6.*phase)*(1.-smoothstep(.016,.074,fwidth(lay)));
      vec3 n=normalize(across*(radial+.21*sin(phase)*(1.-smoothstep(.12,.48,fwidth(lay))))+front*sqrt(max(0.,1.-radial*radial)));
      float direct=max(0.,dot(n,sun));
      if(abs(radial)>1.-.118*groove)discard;
      gl_FragColor=vec4(twist*shade*(.26+.74*day)*(.47+.56*direct+.16*n.y),1.);
      gl_FragColor.rgb*=photoGain;
     #include <colorspace_fragment>
    }`,
    }),
    update(sim, p, day, dt) {
      uniforms.clock.value = sim.t
      uniforms.way.value = Math.max(0, sim.u)
      condition(sim.u, sim.roll, -sim.heave, -sim.pitch, uniforms.layers.value, uniforms.loading.value)
      uniforms.bend.value.set(...track.update(sim.x, sim.z, sim.yaw))
      uniforms.storm.value = sim.windKn === 38 ? 1 : 0
      uniforms.ports.value = sim.ports
      uniforms.day.value = day
      uniforms.flash.value = Math.max(0, uniforms.flash.value - 5 * dt)
      uniforms.sun.value
        .set(0.49, 0.78, 0.53)
        .normalize()
        .applyAxisAngle(new T.Vector3(0, 1, 0), -sim.yaw)
      lamps.sort((a, b) => a.distanceToSquared(p) - b.distanceToSquared(p))
      for (let i = 0; i < 5; i++) positions[i] = lamps[i]
      sky.position.copy(p)
      sea.rotation.set(-sim.roll, 0, -sim.pitch, 'ZXY')
      sea.position.y = -sim.heave
      sea.visible = p.y > -0.2
    },
  }
}
