import * as T from 'three'

// 角膜外緣嵌入眼窩。虹膜在透明表面下方，取樣隨觀察方向偏移。
export function cornea(center: T.Vector3, outward: T.Vector3, gaze: T.Vector3) {
  const surface = new T.SphereGeometry(1, 80, 40, 0, Math.PI * 2, 0, Math.PI / 2)
  surface.rotateX(Math.PI / 2)
  const lens = new T.Mesh(
    surface,
    new T.ShaderMaterial({
      uniforms: { gaze: { value: gaze } },
      vertexShader: `varying vec3 local,eye,viewN; varying vec2 axial;
      void main(){
        local=position;
        vec4 v=modelViewMatrix*vec4(position,1.);
        vec3 center=(modelViewMatrix*vec4(0.,0.,.8,1.)).xyz;
        axial=(v.xy-center.xy*(v.z/center.z))/vec2(length(modelViewMatrix[0].xyz),length(modelViewMatrix[1].xyz));
        eye=normalize(-v.xyz);viewN=normalMatrix*normal;gl_Position=projectionMatrix*v;
      }`,
      fragmentShader: `varying vec3 local,eye,viewN; varying vec2 axial;
    uniform vec3 gaze;
    float hash(float x){return fract(sin(x*127.1)*43758.54);}
    float noise(float x){float i=floor(x);return mix(hash(i),hash(i+1.),smoothstep(0.,1.,fract(x)));}
    void main(){
      vec3 N=normalize(viewN), V=normalize(eye);
      vec2 p=local.xy*(.89+.14*dot(local.xy,local.xy))-.052*gaze.xy+.039*V.xy;
      float r=length(p),a=atan(p.y,p.x);
      float sector=(a/6.2831853+.5);
      float ridge=sector+.006*sin(a*15.+r*8.)+.003*sin(a*24.-r*11.);
      float f=noise(480.*ridge+2.*sin(a*7.+r*5.));
      float fine=noise(1070.*ridge+sin(a*22.+r*9.));
      float soft=noise(93.*ridge+.45*cos(r*15.));
      float crown=.60+.12*soft+.04*f+.03*sin(a*13.);
      float iris=(.15+.85*f)*(.43+.57*soft)*(.35+.95*fine);
      float rim=exp(-70.*abs(r-crown));
      vec3 pigment=mix(vec3(.29,.024,.002),vec3(1.8,.74,.12),smoothstep(.8,1.7,p.y+.95));
      vec3 c=pigment*(.19+iris*2.)+vec3(1.3,.52,.08)*rim;
      c+=vec3(.94,.61,.31)*smoothstep(.4,.9,r)*pow(fine,3.);
      c*=1.-smoothstep(.73,.93,r+.06*soft);
      vec2 pupil=axial-.045*gaze.xy;
      float w=(gaze.z+.014)*pow(max(0.,1.-1.66*pupil.y*pupil.y),.77);
      float edge=abs(pupil.x)-w;
      float slit=max(edge,abs(pupil.y)-.776);
      c+=vec3(2.4,.78,.12)*exp(-90.*abs(slit));
      c=mix(vec3(.001,.001,.002),c,smoothstep(0.,.012,slit));
      vec3 refl=reflect(-V,N);
      vec2 q=refl.xy-.06*gaze.xy;
      float strip=abs(q.y-.43+.3*q.x*q.x-.22*q.x);
      c+=vec3(2.5,2.15,1.72)*(1.-smoothstep(.024,.05,strip))*(1.-smoothstep(.27,.33,abs(q.x+.32)));
      c+=vec3(3.8,2.5,1.)*exp(-400.*dot(q-vec2(.47,.33),q-vec2(.47,.33)));
      c+=vec3(.09,.13,.19)*smoothstep(.06,.76,q.y)+vec3(.8,.25,.064)*pow(1.-abs(dot(N,V)),3.);
      c+=vec3(.75,.32,.12)*exp(-85.*abs(length(p+vec2(0.,.076))-.81))*smoothstep(.25,.74,-p.y);
      gl_FragColor=vec4(c,1.);
    }`
    })
  )
  const right = new T.Vector3().crossVectors(new T.Vector3(0, 1, 0), outward).normalize()
  lens.quaternion.setFromRotationMatrix(
    new T.Matrix4().makeBasis(right, new T.Vector3().crossVectors(outward, right), outward)
  )
  lens.position.copy(center).addScaledVector(outward, -0.007)
  lens.scale.set(0.022, 0.019, 0.014)
  return lens
}
