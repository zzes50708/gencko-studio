import * as T from 'three'

// 把同一組原圖投到連續曲面的底片格，相框與底片共用紋理。
export function negatives(maps: T.Texture[]) {
  const clock = { value: 0 }
  const shape = new T.PlaneGeometry(27, 2.54, 144, 8)
  const pos = shape.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      a = x * 0.38
    pos.setXYZ(
      i,
      x,
      1.75 * Math.cos(a) + y * Math.cos(0.84 * Math.sin(a * 0.73)) + 1.3,
      -4.3 + y * Math.sin(0.84 * Math.sin(a * 0.73)) + Math.sin(a) * 1.8
    )
  }
  const stock = new T.ShaderMaterial({
    uniforms: {
      clock,
      one: { value: maps[0] },
      two: { value: maps[1] },
      three: { value: maps[2] }
    },
    side: T.DoubleSide,
    forceSinglePass: true,
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform float clock;uniform sampler2D one,two,three;varying vec2 v;
   void main(){
     float u=v.x*12.-clock*.18;
     vec2 st=vec2(fract(u),v.y);
     vec2 q=abs(st-.5);
     vec2 p=(st-.5)*vec2(1.05,1.32)+.5;
     float id=mod(floor(u),3.);
     vec3 pic=id<1.?texture2D(one,p).rgb:id<2.?texture2D(two,p).rgb:texture2D(three,p).rgb;
     float exposed=step(q.x,.47)*step(q.y,.382);
     float gate=step(abs(fract(u*8.)-.5),.26)*step(abs(q.y-.442),.023);
     float edge=smoothstep(.491,.498,q.y);
     float k=dot(pic,vec3(.26,.64,.10));
     vec3 ink=vec3(1.,.25,.052)*(.029+exposed*(.025+.45*k)+edge*.74+gate*1.32);
     float light=.35+.6*pow(.5+.5*cos(26.*v.x+clock*.55),3.);
     gl_FragColor=vec4(ink*light,.86*smoothstep(.12,.29,v.x)*(1.-smoothstep(.28,.495,abs(v.x-.5))));
   }`
  })
  const root = new T.Mesh(shape, stock)
  return {
    root,
    update(t: number) {
      clock.value = t
      root.rotation.z = -0.21 + 0.08 * Math.sin(t * 0.39)
      root.position.y = 0.32 * Math.cos(t * 0.46)
    }
  }
}
