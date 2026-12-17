import { createVista } from './vista'
import * as T from 'three'

// 兩層不同深度的細絲隨觀察角度錯動，底片以低解析度紋理提供霧氣。
export function createAtmosphere(compact: boolean) {
  const root = new T.Group()
  const vista = createVista(compact)
  root.add(vista.root)
  const clock = { value: 0 }
  const tint = { value: new T.Color() }
  const shift = { value: new T.Vector2() }
  const palette = ['#ff8345', '#ff6818', '#ff852c', '#ff8e4d', '#e3a372', '#ff733a'].map(
    (hex) => new T.Color(hex)
  )
  const noise = new Uint8Array(128 * 128)
  let seed = 197
  for (let i = 0; i < noise.length; i++) {
    seed = (seed * 16807) % 2147483647
    noise[i] = seed % 256
  }
  const texture = new T.DataTexture(noise, 128, 128, T.RedFormat)
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.minFilter = texture.magFilter = T.LinearFilter
  texture.needsUpdate = true
  // 各幕使用獨立的光束角度與霧紋取樣位置，轉場兩側分別取樣。
  const direction = { value: new T.Vector2() }
  const angles = [0.29, -0.65, 1.26, -0.18, 0.84, -1.14]
  const haze = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      depthWrite: false,
      uniforms: { clock, tint, shift, direction, grain: { value: texture } },
      vertexShader: `varying vec2 film;
    void main(){film=uv;gl_Position=vec4(position.xy,.99999,1.);}`,
      fragmentShader: `varying vec2 film;
    uniform float clock;
    uniform vec3 tint;
    uniform vec2 shift, direction;
    uniform sampler2D grain;
    void main(){
      vec2 p=(film-vec2(.56,.575))*vec2(1.6,1.);
      p=mix(p,(film-vec2(.47,.65))*vec2(.84,1.72),shift.y);
      p.x+=shift.x;
      vec2 q=mat2(direction.x,direction.y,-direction.y,direction.x)*p;
      vec2 uv=q*vec2(.23,.105)+direction*.47+clock*vec2(.002,-.001);
      float mist=.56*texture2D(grain,uv).r+.29*texture2D(grain,uv*2.9).r+.15*texture2D(grain,uv*8.1).r;
      float depth=exp(-8.*dot(p+vec2(.24,-.14),p+vec2(.24,-.14)));
      float soft=exp(-dot(p,p)*3.);
      float beam=exp(-32.*pow(abs(q.x-.09),2.))*smoothstep(-.38,.58,q.y);
      vec3 col=vec3(.001,.0019,.0029)+soft*(vec3(.003,.006,.009)+tint*(.008+.18*beam)*mist*mist);
      col+=vec3(.104,.058,.039)*beam*soft*mist;
      col+=vec3(.066,.013,.002)*depth*mist+vec3(.032,.007,.001)*mist*exp(-3.*length(p+vec2(.62,-.22)));
      gl_FragColor=vec4(col,1.);
    }`
    })
  )
  haze.frustumCulled = false
  haze.renderOrder = 100
  root.add(haze)
  const points: number[] = []
  const count = compact ? 34 : 58
  for (let j = 0; j < count; j++)
    for (let k = 0; k < 96; k++) {
      points.push(k / 96, j / count, 0, (k + 1) / 96, j / count, 0)
    }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  const strands = new T.LineSegments(
    geometry,
    new T.ShaderMaterial({
      uniforms: { clock, tint, shift, phase: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `uniform float clock,phase;
    uniform vec2 shift;
    varying float v;
    void main(){
      float x=position.x*2.-1., y=position.y-.5;
      float a=x*4.+phase+clock*.14;
      float b=.18*sin(a+y*1.72)+.096*sin(a*1.6+y*.9)+y*.31;
      vec2 p=vec2(x,b+x*.24);
      p.x+=.12+shift.x*(1.+y);
      p.y+=.03;
      p=mix(p,vec2((p.x-.12)*1.7-.06,p.y*.58+.29),shift.y);
      v=pow(max(0.,1.-abs(x)),1.2)*(.25+.75*pow(abs(cos(a*.62+y)),5.))*(1.-smoothstep(.24,.5,abs(y)));
      gl_Position=vec4(p,.9999,1.);
    }`,
      fragmentShader: `uniform vec3 tint; varying float v;
      void main(){gl_FragColor=vec4(tint,v*.18);}`
    })
  )
  strands.frustumCulled = false
  root.add(strands)
  return {
    root,
    texture,
    update(i: number, t: number, portrait: number, x: number, swing: number) {
      clock.value = t
      tint.value.copy(palette[i]!)
      const angle = angles[i]!
      direction.value.set(Math.cos(angle), Math.sin(angle))
      vista.update(i, t, x, portrait, swing, tint.value)
      shift.value.set(x * 0.036, portrait)
      strands.material.uniforms.phase!.value = i * 1.62
      strands.visible = i === 1
    },
    dispose() {
      texture.dispose()
    }
  }
}
