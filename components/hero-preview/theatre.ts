import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// 弧形舞台的兩翼是成列的黑鎳反光板，狹縫漏光與轉盤分離。
export function theatre(arch: T.Group) {
  const count = 82
  const wall = new T.InstancedMesh(
    new RoundedBoxGeometry(0.52, 1, 0.82, 2, 0.035),
    new T.MeshStandardMaterial({ color: '#211717', roughness: 0.34, metalness: 0.84 }),
    count
  )
  const strip = new T.InstancedMesh(
    new T.BoxGeometry(0.036, 1, 0.044),
    new T.MeshBasicMaterial({ color: new T.Color('#ff4f0b').multiplyScalar(1.5) }),
    count
  )
  const unit = new T.Object3D()
  for (let j = 0; j < count; j++) {
    const i = j >> 1,
      sign = j % 2 ? 1 : -1
    const x = sign * (3.7 + 0.48 * i),
      z = -7.8 + Math.min(13, i * i * 0.014)
    const h = 7.8 + Math.sin(i * 0.2) * 2.7 + i * 0.38
    unit.position.set(x, h * 0.5 - 1.85, z)
    unit.rotation.y = sign * (-0.69 + 0.19 * Math.sin(i * 0.41))
    unit.scale.y = h
    unit.updateMatrix()
    wall.setMatrixAt(j, unit.matrix)
    unit.translateZ(0.424)
    unit.translateX(sign * 0.177)
    unit.scale.y = h * 0.93
    unit.updateMatrix()
    strip.setColorAt(j, new T.Color().setScalar((j % 6 < 2 ? 0.97 : 0.19) * Math.exp(-i * 0.069)))
    strip.setMatrixAt(j, unit.matrix)
  }
  arch.add(wall, strip)
  const clock = { value: 0 }
  const fan = new T.Mesh(
    new T.PlaneGeometry(26, 14),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { clock },
      vertexShader: `varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `uniform float clock;varying vec2 p;void main(){
    float x=(p.x+.85*sin(clock*.31))/(10.-p.y);
    float f=exp(-4.*x*x);
    float ray=pow(.5+.5*sin(57.*x+sin(x*120.+clock*.47)+clock*.24),4.);
    float veil=(.38+.62*ray)*f*smoothstep(-6.,3.,p.y)*(1.-smoothstep(5.,7.,p.y));
    gl_FragColor=vec4(vec3(1.,.235,.055),veil*.41);
   }`
    })
  )
  fan.position.set(0, 4.7, -3.7)
  arch.add(fan)
  const floor = new T.Mesh(
    new T.RingGeometry(4.38, 23, 144),
    new T.ShaderMaterial({
      vertexShader: `varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 p;void main(){
   float a=atan(p.y,p.x),r=length(p);
   float rings=1.-smoothstep(.002,.018,abs(fract(r*.66)-.5));
   float reflectance=pow(.5+.5*cos(a*80.+sin(19.*a)),12.);
   vec3 c=vec3(.008,.005,.004)+vec3(.35,.081,.015)*exp(-.39*(r-4.38))*(.85*reflectance+rings+.11);
   gl_FragColor=vec4(c,1.);
 }`
    })
  )
  floor.rotation.x = -Math.PI / 2
  floor.position.set(0, -0.84, 2.4)
  arch.add(floor)
  return (t: number) => {
    clock.value = t
  }
}
