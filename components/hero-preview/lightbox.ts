import * as T from 'three'
import { createSurfaceTexture } from './gallery'

// 底片遮光板與打孔只用一張紋理。保留中央相片的原始解析度。
export function carrier(card: T.Group, i: number) {
  const map = createSurfaceTexture(1024, 1280, (c) => {
    c.fillStyle = '#100e0d'
    c.fillRect(0, 0, 1024, 1280)
    c.strokeStyle = '#a97846'
    c.lineWidth = 3
    c.strokeRect(15, 15, 994, 1250)
    c.clearRect(79, 149, 866, 866)
    c.fillStyle = '#ff9546'
    c.font = 'bold 43px Consolas, monospace'
    c.fillText('GNC  /  0' + (i + 1), 79, 100)
    c.textAlign = 'right'
    c.fillText(['H. CAUDICINCTUS', 'E. MACULARIUS', 'TANGERINE'][i]!, 938, 100)
    for (let j = 0; j < 19; j++) {
      for (const x of [31, 959]) {
        c.fillStyle = j % 4 === 0 ? '#ff8c34' : '#94623d'
        c.beginPath()
        c.roundRect(x, 153 + j * 46, 34, 26, 5)
        c.fill()
      }
    }
    c.fillStyle = '#c69a68'
    for (let j = 0; j < 82; j++)
      c.fillRect(84 + j * 10.5, 1205, j % 4 === 0 ? 5 : 2, j % 8 === 0 ? 27 : 14)
  })
  const plate = new T.Mesh(
    new T.PlaneGeometry(3.86, 4.825),
    new T.MeshBasicMaterial({ map, alphaTest: 0.5 })
  )
  plate.position.z = 0.142
  card.add(plate)
}
export function projection(maps: T.Texture[]) {
  const time = { value: 0 }
  const screen = new T.Mesh(
    new T.PlaneGeometry(38, 20),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { time, a: { value: maps[0] }, b: { value: maps[1] }, c: { value: maps[2] } },
      vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 v;uniform sampler2D a,b,c;uniform float time;
     vec3 slide(float i,vec2 uv){return i<1.?texture2D(a,uv).rgb:i<2.?texture2D(b,uv).rgb:texture2D(c,uv).rgb;}
     void main(){
      float k=floor(time),f=fract(time);
      vec2 p=(v-.5)*vec2(.85,.448)+vec2(.50+.052*sin(time*1.8),.54);
      vec3 pic=mix(slide(mod(k+1.,3.),p),slide(mod(k+2.,3.),p),smoothstep(.67,.96,f));
      float fade=(1.-smoothstep(.24,.49,length(v-.5)))*smoothstep(.2,.66,v.y);
      float light=pow(max(0.,1.-abs(v.x-.53)*1.96),.7);
      gl_FragColor=vec4(vec3(.74,.182,.045)*sqrt(pic.r)*light,fade*.64);
     }`
    })
  )
  screen.position.set(0, 0.9, -8)
  return {
    screen,
    update(t: number) {
      time.value = t / 4.2
    }
  }
}
