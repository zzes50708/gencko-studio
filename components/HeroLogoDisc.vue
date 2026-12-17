<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

const props = withDefaults(defineProps<{ src?: string; flip?: boolean; rimColor?: string }>(), {
  src: '/hero-logo.webp',
  flip: false,
  rimColor: '#8fbfff'
})

const canvas = ref<HTMLCanvasElement | null>(null)

let renderer: THREE.WebGLRenderer | null = null
let raf = 0
let onResize: (() => void) | null = null
let styleObserver: MutationObserver | null = null
const disposables: { dispose(): void }[] = []

const KEY = {
  lumLo: 0.76,
  lumHi: 0.96,
  satLo: 0.1,
  satHi: 0.24,
  maxBgAlphaLoss: 0.9
}

function smoothstep(a: number, b: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

function keyOutBackground(img: HTMLImageElement): HTMLCanvasElement {
  const cvs = document.createElement('canvas')
  cvs.width = img.naturalWidth || 512
  cvs.height = img.naturalHeight || 512
  const ctx = cvs.getContext('2d')!
  ctx.drawImage(img, 0, 0)
  const id = ctx.getImageData(0, 0, cvs.width, cvs.height)
  const d = id.data

  for (let i = 0; i < d.length; i += 4) {
    const r = d[i] / 255
    const g = d[i + 1] / 255
    const b = d[i + 2] / 255
    const lum = 0.299 * r + 0.587 * g + 0.114 * b
    const mx = Math.max(r, g, b)
    const mn = Math.min(r, g, b)
    const sat = mx > 1e-4 ? (mx - mn) / mx : 0
    const bright = smoothstep(KEY.lumLo, KEY.lumHi, lum)
    const desat = 1 - smoothstep(KEY.satLo, KEY.satHi, sat)
    const bgness = bright * desat
    d[i + 3] = Math.round(d[i + 3] * (1 - bgness * KEY.maxBgAlphaLoss))
  }

  ctx.putImageData(id, 0, 0)
  return cvs
}

onMounted(() => {
  const el = canvas.value
  if (!el) return

  const parent = el.parentElement as HTMLElement | null
  let w = parent?.clientWidth || 360
  let h = parent?.clientHeight || 360
  // 手機使用低面數、無環境反射版本；不依賴 user-agent，讓 F12 模擬與真機一致。
  const compact = w < 768 || window.matchMedia('(pointer: coarse), (hover: none)').matches

  renderer = new THREE.WebGLRenderer({
    canvas: el,
    alpha: true,
    antialias: !compact,
    powerPreference: compact ? 'low-power' : 'high-performance'
  })
  renderer.setPixelRatio(compact ? 1 : Math.min(window.devicePixelRatio || 1, 1.5))
  renderer.setSize(w, h, false)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = compact ? 1 : 1.08

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 100)
  camera.position.set(0, 0, 5.1)

  if (!compact) {
    const pmrem = new THREE.PMREMGenerator(renderer)
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.5)
    scene.environment = envRT.texture
    pmrem.dispose()
    disposables.push(envRT)
  }

  if (!compact) {
    const key = new THREE.DirectionalLight('#fff2e6', 1.7)
    key.position.set(2.4, 3.2, 4.2)
    scene.add(key)

    const rim = new THREE.DirectionalLight(props.rimColor, 0.7)
    rim.position.set(-3, -1.2, 2)
    scene.add(rim)

    scene.add(new THREE.AmbientLight('#ffffff', 0.22))
  }

  const group = new THREE.Group()
  scene.add(group)

  new THREE.ImageLoader().load(
    props.src,
    (img) => {
      const tex = new THREE.CanvasTexture(keyOutBackground(img))
      tex.colorSpace = THREE.SRGBColorSpace
      tex.anisotropy = compact ? 1 : (renderer?.capabilities.getMaxAnisotropy() ?? 1)
      disposables.push(tex)

      const R = 1.4
      const halfT = 0.17
      const fil = 0.12
      const seg = compact ? 6 : 14

      const prof: THREE.Vector2[] = [new THREE.Vector2(0, halfT), new THREE.Vector2(R - fil, halfT)]
      for (let i = 1; i <= seg; i++) {
        const a = (i / seg) * (Math.PI / 2)
        prof.push(new THREE.Vector2(R - fil + Math.sin(a) * fil, halfT - fil + Math.cos(a) * fil))
      }
      prof.push(new THREE.Vector2(R, -halfT + fil))
      for (let i = 1; i <= seg; i++) {
        const a = (i / seg) * (Math.PI / 2)
        prof.push(new THREE.Vector2(R - fil + Math.cos(a) * fil, -halfT + fil - Math.sin(a) * fil))
      }
      prof.push(new THREE.Vector2(0, -halfT))

      const bodyGeo = new THREE.LatheGeometry(prof, compact ? 64 : 256)
      disposables.push(bodyGeo)

      const bodyMat = compact
        ? new THREE.MeshBasicMaterial({ color: '#38221b', side: THREE.DoubleSide })
        : new THREE.MeshPhysicalMaterial({
            color: new THREE.Color('#8c4627'),
            metalness: 0.72,
            roughness: 0.32,
            clearcoat: 0.28,
            clearcoatRoughness: 0.24,
            envMapIntensity: 0.8,
            side: THREE.DoubleSide
          })
      disposables.push(bodyMat)

      const body = new THREE.Mesh(bodyGeo, bodyMat)
      body.rotation.x = -Math.PI / 2
      group.add(body)

      const faceGeo = new THREE.CircleGeometry(R - fil * 0.6, compact ? 64 : 180)
      disposables.push(faceGeo)

      const faceMat = compact
        ? new THREE.MeshBasicMaterial({
            map: tex,
            transparent: true,
            alphaTest: 0.04,
            side: THREE.DoubleSide,
            toneMapped: false
          })
        : new THREE.MeshPhysicalMaterial({
            map: tex,
            transparent: true,
            alphaTest: 0.01,
            metalness: 0.0,
            roughness: 0.4,
            clearcoat: 0.32,
            clearcoatRoughness: 0.22,
            emissive: new THREE.Color('#ffffff'),
            emissiveMap: tex,
            emissiveIntensity: 0.12,
            envMapIntensity: 0.75
          })
      disposables.push(faceMat)

      const face = new THREE.Mesh(faceGeo, faceMat)
      face.position.z = props.flip ? -halfT - 0.012 : halfT + 0.012
      if (props.flip) face.rotation.y = Math.PI
      face.renderOrder = 1
      group.add(face)
      needsRender = true
      requestRender()
    },
    undefined,
    () => console.warn('[HeroLogoDisc] 無法載入 logo PNG:', props.src)
  )

  const root = el.closest<HTMLElement>('.hero-composite') ?? document.documentElement
  let currentSpin = 0
  let lastExitProgress = Number.NaN
  let lastRotateProgress = Number.NaN
  let lastSpinRad = Number.NaN
  let needsRender = true

  const requestRender = () => {
    if (!raf) raf = requestAnimationFrame(renderOnce)
  }

  const renderOnce = () => {
    raf = 0

    const exitProgress = parseFloat(root.style.getPropertyValue('--hero-exit-progress')) || 0
    const rawRotateProgress = parseFloat(root.style.getPropertyValue('--hero-logo-rotate-progress'))
    const rotateProgress = Number.isFinite(rawRotateProgress) ? rawRotateProgress : 0.5
    const rawSpinRad = parseFloat(root.style.getPropertyValue('--hero-logo-spin-rad'))
    const hasLinkedSpin = Number.isFinite(rawSpinRad)
    if (exitProgress < -1) return

    const progressStable =
      exitProgress === lastExitProgress &&
      rotateProgress === lastRotateProgress &&
      Object.is(rawSpinRad, lastSpinRad)
    // 其他場景參數變動不代表 Logo 有變化；保留上一張完全相同的畫面。
    if (!needsRender && progressStable) return

    // rotate 0=面向左、0.5=正面、1=面向右（單調連續，對應 T1 左→正、T2 正→右）
    const targetSpinBase = hasLinkedSpin
      ? rawSpinRad
      : THREE.MathUtils.degToRad(THREE.MathUtils.lerp(-90, 90, rotateProgress))
    const targetSpin = targetSpinBase + (props.flip ? Math.PI : 0)
    // 起始 Logo 直接跟隨 DNA 已阻尼後的旋轉角；斜帶 Logo 才使用自己的視覺阻尼。
    currentSpin = targetSpin
    group.rotation.y = currentSpin
    group.rotation.x = 0.05
    renderer?.render(scene, camera)
    needsRender = false
    lastExitProgress = exitProgress
    lastRotateProgress = rotateProgress
    lastSpinRad = hasLinkedSpin ? rawSpinRad : Number.NaN

    // 旋轉已直接對齊目標，下一次參數變化由 observer 排程，無須重畫第二幀。
  }

  styleObserver = new MutationObserver(requestRender)
  styleObserver.observe(root, { attributes: true, attributeFilter: ['style'] })
  requestRender()

  onResize = () => {
    if (!renderer || !parent) return
    w = parent.clientWidth || w
    h = parent.clientHeight || h
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    needsRender = true
    requestRender()
  }
  window.addEventListener('resize', onResize)
})

onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  raf = 0
  styleObserver?.disconnect()
  styleObserver = null
  if (onResize) window.removeEventListener('resize', onResize)
  disposables.forEach((d) => d.dispose())
  renderer?.dispose()
  renderer = null
})
</script>

<template>
  <canvas ref="canvas" class="logo-disc" />
</template>

<style scoped>
.logo-disc {
  display: block;
  width: 100%;
  height: 100%;
}
</style>
