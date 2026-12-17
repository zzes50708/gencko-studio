import * as THREE from 'three'

export function createBackboneMaterial(visibility: { value: number }) {
  return new THREE.ShaderMaterial({
    uniforms: {
      colorA: { value: new THREE.Color('#473639') },
      colorB: { value: new THREE.Color('#cc7741') },
      colorC: { value: new THREE.Color('#ffdab0') },
      visibility
    },
    transparent: true,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec3 vNormal, vView;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vNormal = normalize(mat3(modelMatrix) * normal);
        vView = cameraPosition - world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 colorA, colorB, colorC;
      uniform float visibility;
      varying vec3 vNormal, vView;
      float fresnelAt(vec3 normal, vec3 view) {
        return 0.04 + 0.96 * pow(1.0 - abs(dot(normalize(normal), view)), 5.0);
      }
      void main() {
        vec3 n = normalize(vNormal);
        vec3 view = normalize(vView);
        float fresnel = fresnelAt(n, view);
        float rim = smoothstep(0.045, 0.38, fresnel);
        float reflection = smoothstep(0.04, 0.62, fresnel);
        vec3 amber = mix(colorA, colorB, smoothstep(0.04, 0.35, fresnel));
        amber = mix(amber, colorC, pow(rim, 2.4));
        vec3 reflected = reflect(-view, n);
        float key = max(dot(n, normalize(vec3(-0.6, 0.7, 0.5))), 0.0);
        float window = smoothstep(0.75, 0.98, dot(reflected, normalize(vec3(-0.62, 0.7, 0.48))));
        float strip = (1.0 - smoothstep(0.0, 0.035, abs(reflected.x - 0.48)))
                    * smoothstep(0.04, 0.8, reflected.y);
        vec3 color = mix(colorA * 0.17, amber * 0.63, key);
        color += colorC * (window * 0.15 + strip * 0.34 + pow(rim, 2.6) * 0.30);
        color += colorB * reflection * 0.11;
        gl_FragColor = vec4(color, visibility * (0.87 + rim * 0.12));
        #include <colorspace_fragment>
      }
    `
  })
}

export function createBackboneCore(oriented: THREE.Group) {
  const bounds = new THREE.Box3().setFromObject(oriented, true)
  const height = bounds.max.y - bounds.min.y
  const sections = Array.from({ length: 72 }, () => ({
    sum: new THREE.Vector3(),
    canal: Infinity,
    count: 0
  }))
  const point = new THREE.Vector3()
  oriented.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return
    const position = object.geometry.getAttribute('position')
    for (let index = 0; index < position.count; index++) {
      point.fromBufferAttribute(position, index).applyMatrix4(object.matrixWorld)
      const fraction = THREE.MathUtils.clamp((point.y - bounds.min.y) / height, 0, 0.9999)
      const section = sections[Math.floor(fraction * sections.length)]!
      section.sum.add(point)
      section.canal = Math.min(section.canal, point.z)
      section.count += 1
    }
  })
  const points = sections
    .filter(({ count }) => count > 0)
    .map(({ sum, count, canal }) => {
      sum.multiplyScalar(1 / count)
      sum.z = THREE.MathUtils.lerp(sum.z, canal, 0.32)
      return sum
    })
  const core = new THREE.Group()
  // Vertices were sampled in the upright frame, so the core skips the model-axis correction.
  core.quaternion.copy(oriented.quaternion).invert()
  if (points.length < 2) return core
  const path = new THREE.CatmullRomCurve3(points)
  const segments = 2 * points.length
  for (const [radius, color, opacity, sides] of [
    [0.12, '#e79341', 0.08, 12],
    [0.045, '#ffab55', 0.29, 8]
  ] as const) {
    const glow = new THREE.Mesh(
      new THREE.TubeGeometry(path, segments, radius, sides),
      new THREE.MeshBasicMaterial({
        color,
        opacity,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    )
    glow.renderOrder = 1
    core.add(glow)
  }
  return core
}
