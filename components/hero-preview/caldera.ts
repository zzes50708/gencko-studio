import * as T from 'three'

// 在攝影機局部座標建立山谷。遠山共用天光，近景沿鏡頭反方向視差移動。
export function caldera(compact: boolean, texture: T.Texture) {
  const root = new T.Group()
  const group = new T.Group()
  root.add(group)
  const geometry = new T.PlaneGeometry(46, 19, compact ? 166 : 310, compact ? 65 : 116)
  const pos = geometry.getAttribute('position')
  const noise = (x: number, y: number) => {
    const a = Math.sin(137.47 * x + 71.33 * y) * 13713.73
    return a - Math.floor(a)
  }
  function fbm(x: number, y: number) {
    let h = 0
    for (let k = 0; k < 7; k++) {
      const a = Math.floor(x),
        b = Math.floor(y),
        u = x - a,
        v = y - b
      const n = T.MathUtils.lerp(
        T.MathUtils.lerp(noise(a, b), noise(a + 1, b), u),
        T.MathUtils.lerp(noise(a, b + 1), noise(a + 1, b + 1), u),
        v
      )
      h += (0.5 - Math.abs(0.5 - n)) * Math.pow(0.59, k)
      x = x * 2.14 + 1.2
      y = y * 2.07 - 0.4
    }
    return h
  }
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = -pos.getY(i)
    const valley = T.MathUtils.smoothstep(Math.abs(x + 1.4 * Math.sin(z * 0.6)), 1.5, 11)
    const ridge = fbm(x * 0.29, z * 0.36)
    const h = (0.28 + valley * 6.1) * ridge - valley * 1.6
    pos.setXYZ(i, x, h - z * 0.24, z)
  }
  geometry.computeVertexNormals()
  const glow = { value: 0 }
  const land = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      uniforms: { glow, basalt: { value: texture } },
      vertexShader: `varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `uniform sampler2D basalt;uniform float glow;varying vec3 p;
 void main(){
 vec3 n=normalize(cross(dFdx(p),dFdy(p)));
 float sun=max(0.,dot(n,normalize(vec3(-p.x,2.,-4.))));
 float haze=pow(clamp(.46-p.z*.054,0.,1.),3.);
 float line=abs(p.y+p.z*.24-.145-.046*sin(p.x*4.+p.z*3.+glow));
 float flow=exp(-line*29.)*exp(-abs(p.x)*.29)*(.5+.32*sin(p.x*7.+glow+p.z));
 vec3 c=vec3(.003,.002,.003)+vec3(.21,.084,.039)*pow(sun,3.)*(.2+haze)+vec3(.49,.07,.008)*haze;
 float grit=texture2D(basalt,p.xy*.061+p.z*.021).x;
    float vein=texture2D(basalt,p.xz*.013+p.y*.016).r;
    float fracture=fract(p.y*3.4+p.x*.51+p.z*.26+vein*.85+grit*.4);
    c*=.5+.52*grit+.25*vein+.14*fracture;
    c+=vec3(.048,.012,.005)*pow(fracture,9.)*sun;
    c+=vec3(.13,.023,.004)*exp(-abs(p.y-1.4)*1.5)*(.45+vein)*haze;
 c+=vec3(1.,.135,.01)*flow*.48;
 gl_FragColor=vec4(c,1.);
 }`
    })
  )
  group.add(land)
  return {
    root,
    update(view: T.PerspectiveCamera, t: number, portrait: number, x: number, cut: number) {
      root.quaternion.copy(view.quaternion)
      root.position.copy(view.position)
      group.scale.set(1 + portrait * 0.41, 1 + portrait * 0.2, 1)
      group.position.set(
        -0.78 * x + Math.sin(t * 0.21) * 0.39,
        -4.8 - portrait * 5.4,
        -26 - portrait * 20 + cut * 2.4
      )
      group.rotation.y = 0.04 * Math.sin(t * 0.22) + cut * 0.17
      glow.value = t * 0.76
    }
  }
}
