import {
  MeshPhysicalMaterial,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
  ShaderChunk,
  TextureLoader,
  Vector2
} from 'three'
import type { Texture } from 'three'
import { CABINET_BOX_CONSTRUCTION } from './physicalProfiles'

export const CABINET_MATERIAL_ASSETS = {
  color: '/cabinet/materials/concrete-v2-color.jpg',
  normal: '/cabinet/materials/concrete-v2-normal.jpg',
  roughness: '/cabinet/materials/concrete-v2-roughness.jpg',
  environment: '/cabinet/materials/studio.hdr'
} as const

export interface CabinetWoodTextures {
  color: Texture
  normal: Texture
  roughness: Texture
}

// 主貼圖由工作區持有，各板面只複製 UV 設定，共用影像來源。
export async function loadCabinetWoodTextures(): Promise<CabinetWoodTextures | null> {
  const loader = new TextureLoader()
  const results = await Promise.allSettled([
    loader.loadAsync(CABINET_MATERIAL_ASSETS.color),
    loader.loadAsync(CABINET_MATERIAL_ASSETS.normal),
    loader.loadAsync(CABINET_MATERIAL_ASSETS.roughness)
  ])
  if (results.some((result) => result.status === 'rejected')) {
    for (const result of results) if (result.status === 'fulfilled') result.value.dispose()
    return null
  }
  const values = results.map((result) => (result as PromiseFulfilledResult<Texture>).value)
  const [color, normal, roughness] = values as [Texture, Texture, Texture]
  color.colorSpace = SRGBColorSpace
  normal.colorSpace = roughness.colorSpace = NoColorSpace
  return { color, normal, roughness }
}

export function disposeCabinetWoodTextures(maps: CabinetWoodTextures | null) {
  if (maps) Object.values(maps).forEach((map) => map.dispose())
}

export function boardTextureRepeat(widthCm: number, heightCm: number, tileCm = 60) {
  return new Vector2(widthCm / tileCm, heightCm / tileCm)
}

export function createPpMaterial(smoke: boolean, displayScale: number) {
  return new MeshPhysicalMaterial({
    color: smoke ? '#717975' : '#fafcfb',
    metalness: 0,
    roughness: 0.32,
    transmission: smoke ? 0.58 : 0.8,
    ior: 1.49,
    thickness: CABINET_BOX_CONSTRUCTION.plastic.wallThickness * displayScale,
    attenuationColor: smoke ? '#929b95' : '#ffffff',
    attenuationDistance: 30 * displayScale,
    clearcoat: 0.06,
    clearcoatRoughness: 0.5,
    opacity: 1,
    transparent: false,
    depthWrite: true
  })
}

// 壓克力保持清晰透射，與磨砂 PP 分開，避免 LED 被粗糙度模糊。
export function createAcrylicMaterial(smoke: boolean, displayScale: number, cutEdge = false) {
  return new MeshPhysicalMaterial({
    color: smoke ? '#a5aaa8' : cutEdge ? '#bbd6d2' : '#ffffff',
    metalness: 0,
    roughness: cutEdge ? 0.14 : 0.055,
    transmission: cutEdge ? 0.68 : 0.92,
    ior: 1.49,
    thickness: CABINET_BOX_CONSTRUCTION.acrylic.wallThickness * displayScale,
    attenuationColor: smoke ? '#919996' : '#ffffff',
    attenuationDistance: 20 * displayScale,
    clearcoat: cutEdge ? 0.84 : 0.65,
    clearcoatRoughness: 0.06,
    envMapIntensity: cutEdge ? 1.85 : 1.35,
    specularIntensity: 1,
    depthWrite: true
  })
}

export function createBoardFaceMaterial(
  maps: CabinetWoodTextures,
  widthCm: number,
  heightCm: number,
  tint: string,
  ownTexture: (texture: Texture) => Texture,
  trim = false
) {
  const repeat = boardTextureRepeat(widthCm, heightCm)
  const clone = (source: Texture) => {
    const map = ownTexture(source.clone())
    map.wrapS = map.wrapT = RepeatWrapping
    map.repeat.copy(repeat)
    map.anisotropy = 4
    map.needsUpdate = true
    return map
  }
  const material = new MeshPhysicalMaterial({
    color: tint,
    map: clone(maps.color),
    normalMap: clone(maps.normal),
    roughnessMap: clone(maps.roughness),
    // 貼皮為平面印刷與細微壓紋，不模擬深凹混凝土。
    normalScale: new Vector2(0.115, 0.115),
    roughness: trim ? 0.73 : 0.87,
    metalness: 0,
    clearcoat: trim ? 0.21 : 0.09,
    clearcoatRoughness: trim ? 0.32 : 0.48
  })
  // 清水模貼皮使用中性淺灰白，保留原圖的細微深淺而去除褐色底。
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      ShaderChunk.map_fragment.replace(
        'diffuseColor *= sampledDiffuseColor;',
        `
          float concreteLuma = dot(sampledDiffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
          float cloud = texture2D(map, vMapUv * .37 + vec2(.18,.63)).g;
          float pore = 1. - smoothstep(.05, .22, concreteLuma);
          sampledDiffuseColor.rgb = vec3(.210 + concreteLuma * .43 + .105 * (cloud - .31) - .020 * pore);
          diffuseColor *= sampledDiffuseColor;
        `
      )
    )
  }
  material.customProgramCacheKey = () => 'light-grey-concrete-v2'
  return material
}
