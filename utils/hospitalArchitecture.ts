import type { ExpressionSpecification, StyleSpecification } from 'maplibre-gl'

export const HOSPITAL_GESTURE = 'hospital-touch-moving'
export const duringGesture: ExpressionSpecification = [
  'boolean',
  ['global-state', HOSPITAL_GESTURE],
  false
]

// OpenMapTiles 的 render_height 可能來自樓層換算，5 公尺還可能是缺值預設。
// 無法辨別的 5 公尺建物保守地只顯示底面，避免把它當作已知高度。
const height: ExpressionSpecification = ['to-number', ['get', 'render_height'], 0]
const base: ExpressionSpecification = [
  'min',
  height,
  ['max', 0, ['to-number', ['get', 'render_min_height'], 0]]
]
export const visible3D: ExpressionSpecification = [
  'all',
  ['!', ['has', 'hide_3d']],
  ['>', height, 0],
  ['!=', height, 5],
  ['<=', height, 600],
  ['<', base, height]
]
const lightAngle = 235
const shadowDirection = ((lightAngle + 90) * Math.PI) / 180

export const buildingLayers = [
  'building-3d',
  'gencko-building-shadow',
  'gencko-mid-shadow',
  'gencko-tower-shadow'
]

function offset(meters: number): ExpressionSpecification {
  // 台灣中部緯度的近似投影比例。陰影方向與光源使用同一方位，鏡頭旋轉時不會跟著螢幕跑。
  const px = (meters * 512 * 2 ** 16) / (40075017 * Math.cos((23.6 * Math.PI) / 180))
  const translation = (factor: number) => [
    px * factor * Math.cos(shadowDirection),
    px * factor * Math.sin(shadowDirection)
  ]
  return [
    'interpolate',
    ['exponential', 2],
    ['zoom'],
    15,
    ['literal', translation(0.5)],
    20,
    ['literal', translation(16)]
  ]
}

export function styleHospitalBuildings(style: StyleSpecification, night: boolean) {
  style.light = {
    anchor: 'map',
    position: [1.45, lightAngle, 48],
    color: night ? '#e6eeff' : '#fffaf3',
    intensity: night ? 0.3 : 0.31
  }
  const roof = style.layers.find((layer) => layer.id === 'building-3d')
  if (roof?.type !== 'fill-extrusion') return
  const index = style.layers.findIndex((layer) => layer.id === 'building')
  const footprints = style.layers[index]
  if (footprints?.type === 'fill') {
    delete footprints.maxzoom
    footprints.paint = { ...footprints.paint, 'fill-antialias': false }
    // 用一組由近至遠的低透明度剪影近似投影。高樓才繪製較長的陰影。
    const bands = [
      { id: 'gencko-building-shadow', min: 0, distance: 2.4, alpha: 0.22 },
      { id: 'gencko-mid-shadow', min: 10, distance: 6, alpha: 0.14 },
      { id: 'gencko-tower-shadow', min: 24, distance: 11, alpha: 0.11 }
    ]
    for (const band of bands) {
      const alpha = band.alpha * (night ? 1.4 : 1)
      style.layers.splice(index, 0, {
        ...footprints,
        id: band.id,
        minzoom: 15,
        filter: ['all', visible3D, ['>=', height, band.min]],
        paint: {
          'fill-color': night ? '#000916' : '#24374e',
          'fill-antialias': false,
          'fill-opacity': [
            'interpolate',
            ['linear'],
            ['zoom'],
            15,
            0,
            16.5,
            band.min === 0 ? alpha : ['case', duringGesture, 0, alpha]
          ],
          'fill-opacity-transition': { duration: 0 },
          'fill-translate-anchor': 'map',
          'fill-translate': offset(band.distance)
        }
      })
    }
  }
  roof.minzoom = 14
  // 沿用原始多邊形、內院與高低分件。無立面資料時只畫中性量體。
  roof.filter = visible3D
  roof.paint = {
    'fill-extrusion-height': height,
    'fill-extrusion-base': base,
    'fill-extrusion-color': ['to-color', ['get', 'colour'], night ? '#58697b' : '#d7d4cc'],
    'fill-extrusion-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0, 14, 1],
    'fill-extrusion-opacity-transition': { duration: 0 },
    'fill-extrusion-vertical-gradient': true
  }
}
