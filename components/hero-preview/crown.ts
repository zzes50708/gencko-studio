import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// 放射狀燈葉取自品牌標誌，兩排共用一套幾何，亮邊與葉片一起開合。
export function crown(arch: T.Group, deck: T.Group) {
  const n = 87
  const copper = new T.MeshStandardMaterial({ color: '#dd8f57', metalness: 0.89, roughness: 0.24 })
  const blades = new T.InstancedMesh(new RoundedBoxGeometry(0.157, 1, 0.22, 2, 0.035), copper, n)
  const inlay = new T.InstancedMesh(
    new T.BoxGeometry(0.024, 1, 0.018),
    new T.MeshBasicMaterial({ color: new T.Color('#ff5714').multiplyScalar(3.2) }),
    n
  )
  arch.add(blades, inlay)
  const u = new T.Object3D()
  const dial = new T.Mesh(
    new T.CircleGeometry(4.13, 160),
    new T.ShaderMaterial({
      vertexShader: `varying vec2 v;void main(){v=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 v;void main(){
     float r=length(v),a=atan(v.y,v.x);
     float brushed=.5+.5*sin(480.*r+sin(a*8.));
     float light=pow(abs(cos(a*2.+.32)),12.);
     float index=step(.86,cos(96.*a))*smoothstep(3.41,3.48,r)*(1.-smoothstep(3.61,3.64,r));
     vec3 c=vec3(.009,.008,.008)+vec3(.075,.032,.016)*light*(.75+.25*brushed);
     c+=vec3(.65,.18,.044)*(index+.26*exp(-abs(r-3.36)*80.)+.48*exp(-abs(r-4.08)*110.));
     gl_FragColor=vec4(c,1.);
   }`
    })
  )
  dial.position.z = 0.008
  deck.add(dial)
  const bed = new T.Mesh(
    new T.RingGeometry(3.9, 8, 160),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec2 v;void main(){v=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 v;void main(){
    float r=length(v)-4.28;
    float a=atan(v.y,v.x);
    float rib=pow(abs(cos(62.*a)),10.);
    float fade=exp(-max(0.,r)*1.42);
    gl_FragColor=vec4(vec3(1.,.144,.016)*fade*(.42+rib*.45+2.*exp(-abs(r-.41)*51.)),fade);
   }`
    })
  )
  bed.position.z = -0.72
  deck.add(bed)
  blades.frustumCulled = inlay.frustumCulled = false
  return (t: number) => {
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * (i + 0.5)) / n
      const h =
        0.36 +
        Math.sin(a) *
          (0.86 + 0.38 * Math.cos(12 * a - t * 1.14) + 0.3 * Math.sin(5 * a + t * 0.7)) +
        (i % 3 === 1 ? 0.44 : 0)
      const r = 4.01 + h * 0.5
      u.rotation.set(0, 0.39 * Math.sin(t * 0.68 + 4 * a), a - Math.PI * 0.5, 'ZXY')
      u.position.set(r * Math.cos(a), r * Math.sin(a), -0.16)
      u.scale.y = h
      u.updateMatrix()
      blades.setMatrixAt(i, u.matrix)
      u.translateZ(0.117)
      u.translateX(0.052)
      u.scale.y = h * 0.82
      u.updateMatrix()
      inlay.setMatrixAt(i, u.matrix)
    }
    blades.instanceMatrix.needsUpdate = inlay.instanceMatrix.needsUpdate = true
  }
}
