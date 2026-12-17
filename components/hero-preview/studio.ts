import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { createWarmEnvironment } from './gallery'

export function studio(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
  const source = createWarmEnvironment()
  const pmrem = new THREE.PMREMGenerator(renderer)
  const reflection = pmrem.fromEquirectangular(source)
  source.dispose()
  pmrem.dispose()
  scene.environment = reflection.texture
  const original = renderer.toneMapping
  const exposure = renderer.toneMappingExposure
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.04
  // Both ping-pong targets need depth because output and focus can swap independently.
  const target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    depthTexture: new THREE.DepthTexture(1, 1)
  })
  const composer = new EffectComposer(renderer, target)
  const adjacent = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })
  const render = new RenderPass(scene, camera)
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.32, 0.48, 1.08)
  // One depth read and a golden-angle disc, without a second geometry pass.
  const focus = new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      sceneDepth: { value: null },
      coverage: { value: new THREE.Vector2(1, 1) },
      lens: { value: new THREE.Vector4() },
      aspect: { value: 1 },
      shutter: { value: 0 },
      pair: { value: 0 },
      portrait: { value: 0 },
      adjacent: { value: null }
    },
    vertexShader: `
      varying vec2 uvFilm;
      void main(){uvFilm=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader: `
      varying vec2 uvFilm;
      uniform sampler2D tDiffuse, sceneDepth, adjacent;
      uniform vec4 lens;
      uniform vec2 coverage;
      uniform float aspect, shutter, pair, portrait;
      void main(){
        vec3 col=texture2D(tDiffuse,uvFilm).rgb;
        if(shutter<=0.){
          float raw=texture2D(sceneDepth,uvFilm).x;
          float depth=lens.x*lens.y/mix(lens.y,lens.x,raw);
          float coc=lens.w*min(.0065,abs(depth-lens.z)*.0023);
          vec2 dir=vec2(1.,0.);
          for(int i=1;i<=3;i++){
            dir=mat2(-.737369,.67549,-.67549,-.737369)*dir;
            vec2 point=dir*vec2(1./aspect,1.)*coc*sqrt(float(i)/3.);
            col+=texture2D(tDiffuse,uvFilm+point).rgb;
          }
          gl_FragColor=vec4(col/4.,1.);return;
        }
        float wide=smoothstep(1.15,1.6,aspect);
        vec2 origin=mix(mix(vec2(.70,.54),vec2(.56,.5725),wide),vec2(.46,.65),portrait);
        if(pair>1.5 && pair<3.5)origin=mix(mix(vec2(.785,.52),vec2(.625,.5525),wide),vec2(.4575,.69),portrait);
        vec2 q=(uvFilm-origin)*vec2(aspect,1.);
        float energy=4.*shutter*(1.-shutter);
        // 五種切面依序承接雙螺旋、電路、光圈、展廊與旋轉展台。
        float a=atan(q.y,q.x);
        float radius=length(q);
        float phase=shutter*3.141593;
        float axis=q.x;
        float cut=q.y+.12*sin(q.x*5.+phase)+.15*q.x;
        float panel=0.;
        if(pair>.5 && pair<1.5){
          axis=q.x-.29*q.y;
          panel=fract(axis*14.);
          cut=q.y+.29*q.x+.06*sin(floor(axis*14.)*1.6);
        }else if(pair>1.5 && pair<2.5){
          panel=fract((a+phase)*1.591549);
          axis=a*.159155;
          cut=radius*cos((panel-.5)*.628319)-.246+.022*(panel-.5);
        }else if(pair>2.5 && pair<3.5){
          axis=q.x;
          panel=fract(axis*9.+.5);
          cut=.255-length(q*vec2(1.14,1.))+.031*sqrt(max(0.,4.*panel*(1.-panel)));
        }else if(pair>3.5){
          axis=atan(q.x,q.y+.69);
          panel=fract(axis*6.4);
          cut=q.y+.63*q.x*q.x-.095+.036*(panel-.5);
        }
        float dist=shutter*1.62-.81-clamp(cut,-.64,.64);
        float band=energy*(1.-smoothstep(.028,.148,abs(dist)));
        float groove=fract(dist*24.+.5)-.5;
        float facet=panel-.5;
        float bend=band*(.12*groove+.09*facet);
        vec2 shift=(uvFilm-origin)*bend+vec2(.009,-.014)*band;
        vec3 before=texture2D(tDiffuse,clamp(uvFilm+shift,0.,.9995)*coverage).rgb;
        vec3 after=texture2D(adjacent,clamp(uvFilm-shift,0.,.9995)).rgb;
        vec3 result=mix(before,after,smoothstep(-.026,.026,dist));
        float lip=1.-smoothstep(.0,.003,abs(dist));
        float trim=1.-smoothstep(.0,.002,abs(abs(dist)-.04167));
        float score=smoothstep(.425,.49,abs(groove));
        float flash=pow(.5+.5*cos(19.*axis-9.*phase),8.);
        float slots=smoothstep(.46,.496,abs(facet))*float(pair>.5);
        float etch=smoothstep(.72,.9,cos(axis*314.159))*float(abs(dist)<.011);
        vec3 gold=mix(vec3(.61,.125,.018),vec3(1.32,.72,.29),flash);
        result*=1.-band*(.36+.33*groove+.13*facet);
        result+=band*gold*(lip*1.36+trim*.41+score*.16+slots*.32+.28*etch+.13*flash);
        gl_FragColor=vec4(result,1.);
      }
    `
  })
  focus.uniforms.adjacent!.value = adjacent.texture
  const output = new OutputPass()
  // 取樣相鄰像素的亮度差，只平滑高反差邊緣，保留鱗片的局部對比。
  const pixel = new THREE.Vector2()
  // 直接在色調映射前合成輝光，省掉一次全畫面的半浮點混合寫入。
  bloom.blendMaterial.visible = false
  output.uniforms.glowMap = { value: bloom.renderTargetsHorizontal[0]!.texture }
  output.uniforms.pixel = { value: pixel }
  output.material.fragmentShader =
    'uniform highp sampler2D glowMap; uniform highp vec2 pixel;\n' +
    output.material.fragmentShader.replace(
      'gl_FragColor = texture2D( tDiffuse, vUv );',
      `
      vec2 px=pixel;
      vec3 c=texture2D(tDiffuse,vUv).rgb;
      vec3 a=texture2D(tDiffuse,vUv+vec2(px.x,0.)).rgb;
      vec3 b=texture2D(tDiffuse,vUv-vec2(px.x,0.)).rgb;
      vec3 d=texture2D(tDiffuse,vUv+vec2(0.,px.y)).rgb;
      vec3 e=texture2D(tDiffuse,vUv-vec2(0.,px.y)).rgb;
      vec3 luma=vec3(.2126,.7152,.0722);
      vec2 gradient=abs(vec2(dot(a-b,luma),dot(d-e,luma)));
      vec3 along=mix((a+b)*.5,(d+e)*.5,smoothstep(-.08,.08,gradient.x-gradient.y));
      float edge=smoothstep(.095,.52,max(gradient.x,gradient.y));
      vec3 sharp=max(c+.12*(c-(a+b+d+e)*.25),vec3(0.));
      vec3 film=mix(sharp,mix(c,along,.29),edge)+texture2D(glowMap,vUv).rgb;
      vec2 center=vUv-vec2(.52,.54);
      float vignette=dot(center,center);
      film*=1.08-1.04*vignette;
      float luminance=dot(film,luma);
      film*=mix(vec3(.89,.94,1.08),vec3(1.04,1.,.96),smoothstep(.025,.38,luminance));
      film+=vec3(.001,.0016,.003)*(1.-smoothstep(0.,.08,luminance));
      float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5;
      film*=1.+grain*.026;
      gl_FragColor=vec4(mix(film,vec3(dot(film,luma)),.055),1.);
    `
    )
  composer.addPass(render)
  composer.addPass(focus)
  composer.addPass(bloom)
  composer.addPass(output)
  const size = new THREE.Vector2()
  composer.setPixelRatio(1)
  let width = 0,
    height = 0
  return {
    warmTransition(buffer: THREE.WebGLRenderTarget) {
      // 先在離屏小畫布編譯景深與雙幕混合，避免第一次滾動才同步編譯。
      renderer.initRenderTarget(adjacent)
      focus.render(renderer, buffer, composer.readBuffer, 0, false)
    },
    draw(
      view: THREE.PerspectiveCamera,
      compact: boolean,
      quality: number,
      distance: number,
      rack: number,
      shutter: number,
      position: number,
      prepare: (adjacent: boolean) => void
    ) {
      renderer.getSize(size)
      const scale =
        quality *
        Math.min(
          renderer.getPixelRatio(),
          Math.sqrt((compact ? 570000 : 2100000) / (size.x * size.y))
        )
      const w = Math.max(1, Math.round(size.x * scale)),
        h = Math.max(1, Math.round(size.y * scale))
      if (width !== w || height !== h) {
        width = w
        pixel.set(1 / w, 1 / h)
        height = h
        composer.setSize(w, h)
        const secondary = Math.min(0.92, Math.sqrt(1050000 / (w * h)))
        adjacent.setSize(Math.ceil(w * secondary), Math.ceil(h * secondary))
        bloom.setSize(Math.ceil(w / 3.2), Math.ceil(h / 3.2))
      }
      // 轉場遮罩的最大範圍是 ±0.64，柔邊寬度 0.026，兩端只會看見一幕。
      render.enabled = shutter < 0.94
      if (shutter > 0.06) {
        const previous = renderer.getRenderTarget()
        prepare(true)
        renderer.setRenderTarget(adjacent)
        renderer.render(scene, view)
        renderer.setRenderTarget(previous)
        prepare(false)
      }
      render.camera = view
      focus.enabled = rack > 0.115 || shutter > 0
      focus.uniforms.pair!.value = Math.floor(position)
      focus.uniforms.portrait!.value = THREE.MathUtils.smoothstep(1.25 - view.aspect, 0, 0.75)
      focus.uniforms.shutter!.value = shutter
      focus.uniforms.sceneDepth!.value = composer.readBuffer.depthTexture
      focus.uniforms.aspect!.value = w / h
      focus.uniforms.lens!.value.set(view.near, view.far, distance, rack)
      bloom.strength = compact ? 0.2 : 0.225
      // 只縮小轉場中重疊的第一幕，沿用原緩衝區，避免逐幀重新配置顯存。
      const sourceBuffer = composer.readBuffer
      const ratio = shutter > 0 ? Math.min(1, Math.sqrt(1140000 / (w * h))) : 1
      const rw = Math.round(w * ratio),
        rh = Math.round(h * ratio)
      sourceBuffer.viewport.set(0, 0, rw, rh)
      focus.uniforms.coverage!.value.set(rw / w, rh / h)
      try {
        composer.render()
      } finally {
        sourceBuffer.viewport.set(0, 0, w, h)
      }
    },
    dispose() {
      renderer.toneMapping = original
      renderer.toneMappingExposure = exposure
      adjacent.dispose()
      reflection.dispose()
      focus.dispose()
      render.dispose()
      bloom.materialHighPassFilter.dispose()
      bloom.dispose()
      output.dispose()
      composer.dispose()
    }
  }
}

export function createDust() {
  const time = { value: 0 }
  const transit = new THREE.Vector4()
  const dust = new THREE.BufferGeometry()
  const positions = new Float32Array(1400 * 3)
  for (let i = 0; i < positions.length; i++)
    positions[i] = (Math.random() - 0.5) * (i % 3 === 2 ? 8 : 18)
  dust.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  const particles = new THREE.Points(
    dust,
    new THREE.ShaderMaterial({
      uniforms: { time, transit: { value: transit } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
      uniform float time;
      uniform vec4 transit;
      varying float light;
      void main(){
        vec3 p=position;
        p.xy+=.18*vec2(sin(time*.27+p.y),cos(time*.21+p.z));
        vec4 v=modelViewMatrix*vec4(p,1.);
        float seed=fract(p.z*17.);
        light=(.55+.45*sin(time*.73+p.x*6.))*seed*seed*smoothstep(1.,4.,-v.z);
        // Wind existing motes into two strands behind the animal, then release them.
        float u = fract(position.x*7.41);
        float phase = u*15.+transit.x*19.+time*.38 + mod(float(gl_VertexID),2.)*3.141593;
        float weight = smoothstep(.03,.22,u)*(1.-smoothstep(.8,.99,u));
        float travel = smoothstep(.06,.48,transit.z);
        vec3 path = vec3(.295*sin(phase)+(u-.5)*.64-.102, (u-.5)*1.04, -1.24+.16*cos(phase));
        path.x *= 1.-transit.w*.52;
        path.xy += position.xy*.00088;
        float strand = travel * step(.23,seed);
        v.xyz = mix(v.xyz,path*transit.y,strand);
        light = mix(light,weight*( .49+.85*seed)*(.8+.34*cos(phase)),strand);
        gl_Position=projectionMatrix*v;
        vec2 screen = gl_Position.xy/max(.01,gl_Position.w);
        float safe = mix(smoothstep(-.11,.08,screen.x),smoothstep(-.31,-.12,screen.y),transit.w);
        light *= safe*(1.-smoothstep(.68,.91,abs(screen.y)));
        gl_PointSize=clamp((16.+45.*pow(seed,9.))/max(1.,-v.z),1.,14.);
        gl_PointSize=mix(gl_PointSize,2.5+seed*3.5,strand);
      }`,
      fragmentShader: `
      varying float light;
      
      void main(){
        vec2 q=gl_PointCoord-.5;
        gl_FragColor=vec4(vec3(2.6,1.03,.29),exp(-22.*dot(q,q))*light);
      }`
    })
  )
  return { particles, time, transit }
}
