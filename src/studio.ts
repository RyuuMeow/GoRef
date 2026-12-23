import { tr } from './i18n.ts'
import * as T from 'three'
import { GLTFLoader, type GLTFLoaderPlugin, type GLTFParser } from 'three/addons/loaders/GLTFLoader.js'
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js'
import { STLLoader } from 'three/addons/loaders/STLLoader.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { silhouette, filmGate } from './framing.ts'
import { resolution } from './framing.ts'
import { type Asset, type Rect } from './model.ts'
import { studioDefault, type StudioPrefs, defaultLight, type Light, initialPose, type Pose } from './orbit.ts'

// Three no longer loads this glTF 2.0 extension. Retain the material type
// through GLTFLoader's vertex-color and tangent clones, with a separate shader.
class SpecGlossMaterial extends T.MeshPhysicalMaterial {
  override customProgramCacheKey() {
    return 'goref-spec-gloss'
  }
}
function specGlossShader(fragment: string) {
  // Spec/gloss stores reflectance in RGB and gloss in alpha.
  // Sample the same texture for both, without a CPU copy.
  return fragment
    .replace(
      '#include <roughnessmap_fragment>',
      `float roughnessFactor = roughness;
      #ifdef USE_SPECULAR_COLORMAP
        roughnessFactor = 1.0 - (1.0 - roughness) * texture2D(specularColorMap, vSpecularColorMapUv).a;
      #endif`,
    )
    .replace(
      '#include <lights_physical_fragment>',
      `#include <lights_physical_fragment>
      material.specularColor = specularColorFactor;
      material.diffuseColor *= 1.0 - max(max(specularColorFactor.r, specularColorFactor.g), specularColorFactor.b);`,
    )
}
function specGlossPlugin(parser: GLTFParser): GLTFLoaderPlugin {
  const name = 'KHR_materials_pbrSpecularGlossiness'
  const source = (index: number) => parser.json.materials[index].extensions?.[name]
  return {
    name,
    beforeRoot() {
      // Reuse the native base-color path for sRGB, opacity, UV sets and
      // texture transforms. Only the parser's in-memory description changes.
      for (const material of parser.json.materials ?? []) {
        const spec = material.extensions?.[name]
        if (!spec) continue
        material.pbrMetallicRoughness = {
          baseColorFactor: spec.diffuseFactor,
          baseColorTexture: spec.diffuseTexture,
          metallicFactor: 0,
          roughnessFactor: 1 - (spec.glossinessFactor ?? 1),
        }
      }
      return null
    },
    getMaterialType: (i) => (source(i) ? SpecGlossMaterial : null),
    extendMaterialParams(i, params) {
      const spec = source(i)
      if (!spec) return null
      params.specularColor = new T.Color().fromArray(spec.specularFactor ?? [1, 1, 1])
      return spec.specularGlossinessTexture
        ? parser.assignTexture(params, 'specularColorMap', spec.specularGlossinessTexture, T.SRGBColorSpace)
        : null
    },
  }
}

// Only user-supplied files enter the loader. A document cannot fetch sidecars.
async function decode(asset: Asset, src: string, signal?: AbortSignal) {
  if (asset.size > 256 * 1024 * 1024) throw Error(tr('Each 3D file must be 256 MB or smaller'))
  const response = await fetch(src, { signal })
  if (!response.ok) throw Error(tr('Could not load 3D model'))
  const data = await response.arrayBuffer()
  signal?.throwIfAborted()
  const ext = asset.name.split('.').pop()?.toLowerCase()
  let root: T.Object3D
  try {
    if (ext === 'obj') {
      root = new OBJLoader().parse(new TextDecoder().decode(data))
    } else if (ext === 'stl') {
      const geometry = new STLLoader().parse(data)
      root = new T.Mesh(geometry)
      root.rotation.x = -Math.PI / 2
    } else {
      const manager = new T.LoadingManager()
      let external = false
      manager.setURLModifier((url) => {
        if (/^data:|^blob:/i.test(url)) return url
        external = true
        throw Error('external file')
      })
      const gltf = await new GLTFLoader(manager).register(specGlossPlugin).parseAsync(data, '')
      root = gltf.scene
      if (external) {
        disposeModel(root)
        throw Error('external file')
      }
    }
  } catch {
    throw Error(
      tr('Could not parse ') +
        asset.name +
        tr('. Use GLB or glTF with embedded materials, or a standalone OBJ or STL file'),
    )
  }
  let drawable = false
  root.traverse((node) => {
    if (node instanceof T.Light) node.visible = false
    if (node instanceof T.Mesh || node instanceof T.Line || node instanceof T.Points) {
      if (node.geometry.getAttribute('position')?.count) drawable = true
      if (node instanceof T.Mesh) {
        node.castShadow = true
        node.receiveShadow = true
      }
      if (node instanceof T.Mesh && (ext === 'obj' || ext === 'stl')) {
        const colored = !!node.geometry.getAttribute('color')
        if (!node.geometry.getAttribute('normal')) node.geometry.computeVertexNormals()
        for (const m of [node.material].flat()) m.dispose()
        node.material = new T.MeshStandardMaterial({
          color: colored ? 0xffffff : 0xb9cce1,
          vertexColors: colored,
          roughness: 0.48,
          metalness: 0.16,
          side: T.DoubleSide,
        })
        node.geometry.clearGroups()
      }
    }
  })
  root.updateMatrixWorld(true)
  const bounds = new T.Box3().setFromObject(root, true)
  const size = bounds.getSize(new T.Vector3()).length()
  if (!drawable || !Number.isFinite(size) || size <= 0) {
    disposeModel(root)
    throw Error(tr('The model has no geometry to display'))
  }
  const centered = new T.Group()
  centered.add(root)
  root.position.sub(bounds.getCenter(new T.Vector3()))
  centered.scale.setScalar(2 / size)
  return centered
}

function disposeModel(root: T.Object3D) {
  const textures = new Set<T.Texture>()
  root.traverse((node) => {
    if (node instanceof T.SkinnedMesh) node.skeleton?.dispose()
    if (node instanceof T.Mesh || node instanceof T.Line || node instanceof T.Points) {
      node.geometry.dispose()
      for (const m of [node.material].flat()) {
        for (const t of Object.values(m)) if (t instanceof T.Texture) textures.add(t)
        m.dispose()
      }
    }
  })
  for (const t of textures) {
    t.dispose()
    t.image?.close?.()
  }
  root.removeFromParent()
}
function createStudio() {
  let renderer: T.WebGLRenderer
  try {
    renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: false })
  } catch {
    throw Error(tr('Could not start the 3D preview. Check that WebView2 supports WebGL 2.'))
  }
  renderer.setClearColor(0, 0)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  const scene = new T.Scene()
  const room = new RoomEnvironment()
  const generator = new T.PMREMGenerator(renderer)
  const environment = generator.fromScene(room, 0.04)
  room.dispose()
  generator.dispose()
  scene.environment = environment.texture
  // Models are normalized to a unit sphere. Keep some reflection on metal,
  // but let the movable key determine the direction and the shadow contrast.
  const key = new T.DirectionalLight(0xfff7ed, 3.5)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  Object.assign(key.shadow.camera, {
    left: -1.04,
    right: 1.04,
    top: 1.04,
    bottom: -1.04,
    near: 6.8,
    far: 9.2,
  })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.normalBias = 0.003
  key.shadow.bias = -0.00016
  const rim = new T.DirectionalLight(0xc8dfff, 0.28)
  rim.position.set(-4, 3, -2)
  const sky = new T.HemisphereLight(0xf1f6ff, 0xabacb5)
  scene.add(key, rim, sky)
  const scan = new T.WebGLRenderTarget(512, 384)
  const pixels = new Uint8Array(512 * 384 * 4)
  const tint = new T.Color()
  const cam = new T.PerspectiveCamera(32, 4 / 3, 0.1, 20)
  return { renderer, scene, cam, environment, key, sky, rim, scan, pixels, tint }
}

// Serialize work on one transient context. A board with many models never
// allocates one WebGL context per tile and never runs an idle render loop.
let studio: ReturnType<typeof createStudio> | undefined
type StudioModel = { src: string; root: T.Object3D; restore?: () => void }
let active: StudioModel | undefined
function shading(model: StudioModel, unlit: boolean) {
  if (Boolean(model.restore) === unlit) return
  if (!unlit) {
    model.restore?.()
    model.restore = undefined
    return
  }
  const original = new Map<T.Mesh, T.Material | T.Material[]>()
  const flat = new Map<T.Material, T.Material>()
  function convert(m: T.Material) {
    let basic = flat.get(m)
    if (!basic) {
      const surface = m as T.MeshStandardMaterial
      const base = {
        color: surface.color ?? 0xffffff,
        map: surface.map ?? null,
        alphaMap: surface.alphaMap ?? null,
        side: m.side,
        vertexColors: m.vertexColors,
        transparent: m.transparent,
        opacity: m.opacity,
        alphaTest: m.alphaTest,
        depthWrite: m.depthWrite,
        toneMapped: false,
      }
      // Some exporters bake all color into emission. Use it only as a
      // fallback so a bright light cannot wash out an authored base color.
      const emissionOnly =
        surface.emissive &&
        surface.emissiveIntensity > 0 &&
        surface.emissive.getHex() !== 0 &&
        (surface.color.getHex() === 0 ||
          (surface.emissiveMap &&
            !surface.map &&
            !surface.vertexColors &&
            surface.color.getHex() === 0xffffff))
      if (emissionOnly) {
        basic = new T.MeshStandardMaterial({
          ...base,
          emissive: surface.emissive,
          emissiveMap: surface.emissiveMap,
        })
        basic.onBeforeCompile = (shader) => {
          shader.fragmentShader = shader.fragmentShader.replace(
            '#include <opaque_fragment>',
            'outgoingLight = totalEmissiveRadiance;\n#include <opaque_fragment>',
          )
        }
      } else basic = new T.MeshBasicMaterial(base)
      flat.set(m, basic)
    }
    return basic
  }
  model.root.traverse((node) => {
    if (!(node instanceof T.Mesh)) return
    original.set(node, node.material)
    node.material = Array.isArray(node.material) ? node.material.map(convert) : convert(node.material)
  })
  model.restore = () => {
    for (const [mesh, m] of original) mesh.material = m
    for (const m of flat.values()) m.dispose()
  }
}
let pending = Promise.resolve()
let idle = 0
function releaseModel() {
  active?.restore?.()
  if (active) disposeModel(active.root)
  active = undefined
}
function cool() {
  releaseModel()
  if (!studio) return
  studio.renderer.renderLists.dispose()
  idle = window.setTimeout(() => {
    if (!studio) return
    studio.scan.dispose()
    studio.key.shadow.dispose()
    studio.environment.dispose()
    studio.renderer.dispose()
    studio.renderer.forceContextLoss()
    studio = undefined
  }, 12000)
}
// A small alpha pass accounts for transparent textures, hair and
// detached geometry. One result per orientation, shared by all resolutions.
const frames = new Map<string, Rect>()
function subjectFor(s: ReturnType<typeof createStudio>, src: string, p: Pose) {
  const id = JSON.stringify([src, p.pitch, p.yaw])
  let subject = frames.get(id)
  if (!subject) {
    const { renderer, scene, cam, scan, pixels } = s
    cam.zoom = 1
    cam.setViewOffset(400, 300, 0, 0, 400, 300)
    const old = renderer.getRenderTarget()
    renderer.setRenderTarget(scan)
    try {
      renderer.render(scene, cam)
      renderer.readRenderTargetPixels(scan, 0, 0, scan.width, scan.height, pixels)
      subject = silhouette(pixels, scan.width, scan.height)
    } finally {
      renderer.setRenderTarget(old)
    }
    frames.set(id, subject)
    if (frames.size > 384) frames.delete(frames.keys().next().value!)
  }
  return subject
}
export function measureModel(asset: Asset, src: string, p = initialPose, signal?: AbortSignal) {
  return render(asset, src, p, undefined, signal)
}

async function render(
  asset: Asset,
  src: string,
  p: Pose,
  dest: HTMLCanvasElement | undefined,
  signal?: AbortSignal,
  live = false,
  light = defaultLight,
  prefs = studioDefault,
  ratio?: number,
) {
  const task = pending.then(async () => {
    signal?.throwIfAborted()
    clearTimeout(idle)
    try {
      studio ??= createStudio()
      const { renderer, cam, scene } = studio
      if (active?.src !== src) {
        releaseModel()
        // A newer mouse position can supersede this frame, but it will still
        // need the same mesh. Only abort decoding for a cancelled import.
        const root = await decode(asset, src, live ? undefined : signal)
        // Tint image-based reflections as well as the hemisphere and rim.
        // Direct light, source base colors and Unlit are left independent.
        const tint = studio.tint
        root.traverse((node) => {
          if (node instanceof T.Mesh)
            for (const mat of [node.material].flat()) {
              if (mat instanceof T.MeshStandardMaterial)
                mat.onBeforeCompile = (shader) => {
                  shader.uniforms.gorefTint = { value: tint }
                  if (mat instanceof SpecGlossMaterial)
                    shader.fragmentShader = specGlossShader(shader.fragmentShader)
                  shader.fragmentShader = shader.fragmentShader.replace(
                    '#include <envmap_physical_pars_fragment>',
                    'uniform vec3 gorefTint;\n' +
                      T.ShaderChunk.envmap_physical_pars_fragment.replaceAll(
                        'envMapColor.rgb',
                        '(envMapColor.rgb * gorefTint)',
                      ),
                  )
                }
            }
        })
        active = { root, src }
        scene.add(root)
      }
      signal?.throwIfAborted()
      shading(active, light.unlit)
      const { key, sky, rim } = studio
      studio.tint.set(prefs.ambientColor)
      sky.color.set(0xf1f6ff).multiply(studio.tint)
      sky.groundColor.set(0xabacb5).multiply(studio.tint)
      rim.color.set(0xc8dfff).multiply(studio.tint)
      const fill = prefs.ambient / 100
      scene.environmentIntensity = fill
      sky.intensity = 1.125 * fill
      rim.intensity = 1.75 * fill
      key.intensity = (3.5 * prefs.keyStrength) / 100
      key.color.set(prefs.keyColor)
      key.castShadow = renderer.shadowMap.enabled = prefs.shadows && !light.unlit && key.intensity > 0
      studio.key.position.setFromSphericalCoords(8, Math.PI / 2 - light.pitch, light.yaw)
      cam.position.setFromSphericalCoords(3.65, Math.PI / 2 - p.pitch, p.yaw)
      cam.lookAt(0, 0, 0)
      if (!dest) return subjectFor(studio, src, p)
      const box = ratio ? filmGate(subjectFor(studio, src, p), ratio) : { x: 0, y: 0, w: 400, h: 300 }
      const w = dest.width,
        h = dest.height
      if (renderer.domElement.width !== w || renderer.domElement.height !== h) renderer.setSize(w, h, false)
      cam.zoom = p.zoom
      const left = 200 + (box.x + box.w / 2 - 200) * p.zoom - box.w * (0.5 + p.x)
      const top = 150 + (box.y + box.h / 2 - 150) * p.zoom - box.h * (0.5 + p.y)
      cam.setViewOffset(400, 300, left, top, box.w, box.h)
      renderer.render(scene, cam)
      const c = dest.getContext('2d')!
      c.clearRect(0, 0, w, h)
      c.drawImage(renderer.domElement, 0, 0)
      return box
    } finally {
      idle = window.setTimeout(cool, 2200)
    }
  })
  pending = task.then(
    () => {},
    () => {},
  )
  return task
}
export const drawPose = (
  asset: Asset,
  src: string,
  p: Pose,
  dest: HTMLCanvasElement,
  signal: AbortSignal,
  light?: Light,
  prefs?: StudioPrefs,
  ratio?: number,
) => render(asset, src, p, dest, signal, true, light, prefs, ratio)
const cache = new Map<string, Blob>()
const waiting = new Map<string, Promise<Blob>>()
let bytes = 0
export function snapshot(
  asset: Asset,
  src: string,
  pose = initialPose,
  signal?: AbortSignal,
  light = defaultLight,
  prefs = studioDefault,
  width = 1024,
  ratio?: number,
) {
  const key = JSON.stringify([
    src,
    pose,
    light,
    width,
    ratio,
    light.unlit
      ? null
      : [prefs.ambientColor, prefs.keyColor, prefs.keyStrength, prefs.ambient, prefs.shadows],
  ])
  const hit = cache.get(key)
  if (hit) {
    cache.delete(key)
    cache.set(key, hit)
    return Promise.resolve(hit)
  }
  const ongoing = waiting.get(key)
  if (ongoing) return ongoing
  const task = (async () => {
    const canvas = document.createElement('canvas')
    Object.assign(canvas, resolution(width, ratio))
    await render(asset, src, pose, canvas, signal, false, light, prefs, ratio)
    const image = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(Error(tr('Could not create snapshot')))),
        'image/webp',
        0.94,
      ),
    )
    signal?.throwIfAborted()
    cache.set(key, image)
    bytes += image.size
    while (bytes > 48 * 1024 * 1024 || cache.size > 128) {
      const [first, old] = cache.entries().next().value!
      bytes -= old.size
      cache.delete(first)
    }
    return image
  })().finally(() => waiting.delete(key))
  waiting.set(key, task)
  return task
}
