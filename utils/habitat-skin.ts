import type { MeshStandardMaterial } from 'three'

// 使用綁定座標，花紋不會在皮膚彎曲時滑動。保留原網格立體疣鱗。
// 橘色沿背部延伸到尾根，只有尾端保留乳白底和黑色斷斑。
const pattern = `
varying vec3 leoRest;
vec2 seed2(vec2 p){
 vec3 u=fract(p.xyx*vec3(.1031,.1030,.0973));
 u+=dot(u,u.yzx+33.33);
 return fract((u.xx+u.yz)*u.zy);
}
float blotch(vec2 p,float size){
 vec2 cell=floor(p),f=fract(p);
 float d=1.;
 for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){
   vec2 k=vec2(float(i),float(j)),v=seed2(cell+k);
   vec2 delta=(k+.12+.76*v-f)*vec2(1.,1.13);
   float r=size*(.55+.82*fract(87.21*v.x+37.9*v.y));
   d=min(d,length(delta)-r);
 }
 float aa=clamp(fwidth(p.x)*.24,.026,.14);
 return 1.-smoothstep(-aa,aa,d);
}
vec3 coat(vec3 p){
 float d=-p.x;
 float z=p.z;
 // 沿頭、背、尾的中心線定位腹側，避免腹色爬上眼周或尾背。
 float center=.193+.106*(1.-smoothstep(.08,.53,d))
   -.099*smoothstep(.86,1.32,d)-.083*smoothstep(1.33,2.12,d);
 float flank=atan(z,p.y-center);
 vec2 q=vec2(d,flank*.126);
 vec2 grain=sin(q.yx*184.+q*71.)+sin(q*244.+sin(q.yx*65.)*4.);
 vec2 w=q+.0029*grain+.008*sin(q.yx*87.+q*29.);
 float limb=smoothstep(.132,.19,abs(z))*(1.-smoothstep(1.23,1.34,d));
 float tail=smoothstep(1.21,1.38,d);
 float warm=.5+.25*sin(w.x*9.+w.y*13.)+.25*sin(w.x*16.-w.y*7.);
 vec3 skin=mix(vec3(.368,.057,.0016),vec3(.425,.081,.0026),warm);
 skin=mix(skin,vec3(.417,.051,.0016),.78*tail);
 // 尾節的細淺紋和不規則黑斑。白色從尾側逐漸爬到背面。
 float ring=.5+.5*cos(d*116.+.35*sin(flank*3.)+.14*grain.x);
 skin*=1.-.105*tail*smoothstep(.75,.998,ring);
 float tip=smoothstep(1.65,1.79,w.x+.052*abs(sin(flank))+.022*grain.y);
 float spots=blotch(w*16.8,.344);
 float broken=smoothstep(.6,.92,.5+.5*cos(51.*w.x+sin(flank*3.)));
 vec3 ivory=mix(vec3(.68,.618,.57),vec3(.39,.335,.32),broken*.65);
 skin=mix(skin,ivory,tip);
 skin=mix(skin,vec3(.014,.009,.009),spots*smoothstep(1.69,1.81,w.x+.014*grain.x));
 float belly=smoothstep(1.83,2.56,abs(flank))*(1.-limb);
 skin=mix(skin,vec3(.88,.63,.435),belly);
 float toes=(1.-smoothstep(.018,.085,p.y))*smoothstep(.095,.157,abs(z))*(1.-tail);
 skin=mix(skin,vec3(.755,.416,.33),toes);
 // 依原模型的眼窩、嘴縫與鼻端座標上色。
 if(d<.34){
   float depth=abs(z);
   float v=p.y-.36;
   vec2 e=vec2((.132-d)*.9-(depth-.084)*.4,v*.94-(depth-.084)*.33);
   e.y-=.17*e.x;
   e/=vec2(.034,.025);
   float rad=length(e);
   float rim=1.-smoothstep(1.07,1.44,rad);
   float eyelid=smoothstep(.043,.06,depth);
   float angle=atan(e.y,e.x);
   float grainEye=.58+.14*sin(angle*37.)+.11*sin(angle*53.+rad*7.);
   vec3 goldEye=vec3(.29,.129,.035)*grainEye*(.74-.37*e.y);
   vec3 iris=mix(goldEye,vec3(.006,.003,.001),smoothstep(.69,.9,rad));
   iris=mix(iris,vec3(.002,.001,.0007),1.-smoothstep(.93,1.05,length(e*vec2(2.55,1.01))));
   iris+=vec3(1.65)*(1.-smoothstep(.088,.208,length(e-vec2(.23,.35)))) + vec3(.115)*smoothstep(.49,.95,e.y);
   skin=mix(skin,vec3(.4,.067,.001),rim*eyelid);
   skin=mix(skin,iris,(1.-smoothstep(.9,1.01,rad))*eyelid);
   float lip=.302-.012*d+.003*cos(28.*d);
   skin=mix(skin,vec3(.128,.048,.025),(1.-smoothstep(.001,.004,abs(p.y-lip)))*(1.-smoothstep(.16,.22,d)));
   float nose=length(vec2((d-.031)*1.24,p.y-.332));
   skin*=1.-.95*(1.-smoothstep(.005,.009,nose))*smoothstep(.021,.037,depth);
 }
 return skin*(.981+.022*grain.x+.014*grain.y);
}
`
export function leopardCoat(material: MeshStandardMaterial) {
  material.color.set(0xffffff)
  material.roughness = 0.72
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 leoRest;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nleoRest=position;\n' +
          `// 原網格眼窩的局部曲面隆起，隨頭骨一起轉動。
    vec3 orbit=position-vec3(-.132,.36,sign(position.z)*.084);
    float bulge=1.-smoothstep(.006,.031,length(orbit));
    transformed+=vec3(.002,.001,.006*sign(position.z))*bulge;`
      )
    // 降低鱗片的白色反光，眼球的高光由上方虹膜圖案提供。
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
      reflectedLight.directSpecular *= 0.33;
      reflectedLight.indirectSpecular *= 0.33;`
    )
    shader.fragmentShader =
      pattern +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      diffuseColor.rgb=coat(leoRest);
   `
      )
  }
  material.customProgramCacheKey = () => 'leopard-tangerine'
}
