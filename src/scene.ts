import {
  Box3, type Material, type Mesh, type Object3D, PerspectiveCamera, PMREMGenerator, Scene, Sphere, Texture, Vector3, WebGLRenderer,
} from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const SPEED = 0.4 // radians per second
const STEP = Math.PI / 12
const FLATTEST = 0.15, ZOOM = { near: 0.5, far: 1.6 }

/**
 * Browsers allow only about 16 WebGL contexts on one page. So all viewers share one hidden renderer,
 * and every viewer copies its picture to a normal 2D canvas.
 */
let shared: { renderer: WebGLRenderer; light: Texture; free: () => void } | undefined
const views = new Set<View>()
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)

function renderer() {
  if (shared) return shared
  const made = new WebGLRenderer({ alpha: true, antialias: true })
  const generator = new PMREMGenerator(made)
  const room = new RoomEnvironment()
  const target = generator.fromScene(room, 0.04)
  room.dispose()
  generator.dispose()
  made.domElement.addEventListener('webglcontextrestored', () => views.forEach(view => view.draw()))
  shared = { renderer: made, light: target.texture, free: () => { target.dispose(); made.dispose(); made.forceContextLoss() } }
  return shared
}

export function supported() {
  try {
    return !!renderer()
  } catch {
    return false
  }
}

/** For the tests: what is still in the memory of the graphics card. */
export const memory = () => ({ views: views.size, renderer: !!shared, geometries: shared?.renderer.info.memory.geometries ?? 0 })

export async function open(canvas: HTMLCanvasElement, url: string) {
  try {
    return new View(canvas, (await loader.loadAsync(url)).scene)
  } finally {
    freeIfUnused()
  }
}

function freeIfUnused() {
  if (views.size) return
  shared?.free()
  shared = undefined
}

export class View {
  private scene = new Scene()
  private camera = new PerspectiveCamera(35)
  private center = new Vector3()
  private radius: number
  private width: number // from the turning axis to the farthest side
  private angle = Math.PI / 5
  private height = Math.PI / 2.5
  private zoom = 1
  private visible = false
  private autoRotate = false
  private touched = false
  private frame = 0
  private last = 0
  private stop = new AbortController()
  private calm = matchMedia('(prefers-reduced-motion: reduce)')
  private resizer = new ResizeObserver(() => this.draw())

  constructor(private canvas: HTMLCanvasElement, private model: Object3D) {
    this.scene.add(model)
    this.scene.environment = renderer().light
    const box = new Box3().setFromObject(model), size = box.getSize(new Vector3())
    const sphere = box.getBoundingSphere(new Sphere())
    this.center.copy(sphere.center)
    this.radius = sphere.radius > 0 ? sphere.radius : 1 // an empty model has no size
    this.width = Math.hypot(size.x, size.z) / 2
    views.add(this)
    this.listen()
    this.resizer.observe(canvas)
    this.draw()
  }

  setVisible(visible: boolean) {
    this.visible = visible
    this.play()
  }

  setAutoRotate(on: boolean) {
    this.autoRotate = on
    this.play()
  }

  /** Draws all the time only while the product turns by itself. Otherwise one picture per change, which saves the battery. */
  private play() {
    cancelAnimationFrame(this.frame)
    if (!this.visible || !this.autoRotate || this.touched || this.calm.matches) return
    this.last = performance.now()
    const next = (now: number) => {
      this.angle += SPEED * Math.min(0.1, (now - this.last) / 1000)
      this.last = now
      this.draw()
      this.frame = requestAnimationFrame(next)
    }
    this.frame = requestAnimationFrame(next)
  }

  private turn(sideways: number, up: number) {
    if (!this.touched) {
      this.touched = true // the visitor has taken over
      this.play()
    }
    this.angle -= sideways
    this.height = Math.min(Math.PI - FLATTEST, Math.max(FLATTEST, this.height - up))
    this.draw()
  }

  private closer(factor: number) {
    this.zoom = Math.min(ZOOM.far, Math.max(ZOOM.near, this.zoom * factor))
    this.turn(0, 0)
  }

  private listen() {
    const { canvas } = this, options = { signal: this.stop.signal }
    let from: { id: number; x: number; y: number } | undefined
    canvas.addEventListener('pointerdown', event => {
      if (event.button !== 0 || from) return
      from = { id: event.pointerId, x: event.clientX, y: event.clientY }
      canvas.setPointerCapture(event.pointerId)
    }, options)
    canvas.addEventListener('pointermove', event => {
      if (event.pointerId !== from?.id) return
      const size = canvas.clientWidth || 1
      this.turn(((event.clientX - from.x) / size) * Math.PI * 1.5, ((event.clientY - from.y) / size) * Math.PI)
      from = { id: event.pointerId, x: event.clientX, y: event.clientY }
    }, options)
    for (const name of ['pointerup', 'pointercancel'] as const)
      canvas.addEventListener(name, event => { if (event.pointerId === from?.id) from = undefined }, options)

    canvas.addEventListener('keydown', event => {
      if (event.ctrlKey || event.metaKey || event.altKey) return
      const moves: Record<string, () => void> = {
        ArrowLeft: () => this.turn(-STEP, 0), ArrowRight: () => this.turn(STEP, 0),
        ArrowUp: () => this.turn(0, STEP), ArrowDown: () => this.turn(0, -STEP),
        '+': () => this.closer(0.9), '=': () => this.closer(0.9), '-': () => this.closer(1 / 0.9),
      }
      const move = moves[event.key]
      if (!move) return
      event.preventDefault()
      move()
    }, options)

    // A normal wheel scrolls the page. Ctrl + wheel, which is also the pinch of a touchpad, comes closer.
    canvas.addEventListener('wheel', event => {
      if (!event.ctrlKey) return
      event.preventDefault()
      this.closer(Math.exp(Math.max(-50, Math.min(50, event.deltaY)) * 0.005))
    }, { ...options, passive: false })
    this.calm.addEventListener('change', () => this.play(), options)
  }

  draw() {
    const { canvas, camera } = this
    const ratio = Math.min(devicePixelRatio, 2)
    const width = Math.round(canvas.clientWidth * ratio), height = Math.round(canvas.clientHeight * ratio)
    if (!width || !height || !shared) return

    camera.aspect = width / height
    const half = (camera.fov * Math.PI) / 360
    const side = Math.atan(Math.tan(half) * camera.aspect)
    // Far enough for every angle. A thin product, such as a bottle, may come closer in a tall frame.
    const { radius } = this
    const sideways = Math.min(radius / Math.sin(side), this.width / Math.tan(side) + radius)
    const distance = Math.max(radius / Math.sin(half), sideways) * 1.05 * this.zoom
    camera.near = distance / 100
    camera.far = distance + this.radius * 4
    camera.position.setFromSphericalCoords(distance, this.height, this.angle).add(this.center)
    camera.lookAt(this.center)
    camera.updateProjectionMatrix()

    const { renderer } = shared, source = renderer.domElement
    // Only ever grows. Changing the size for every viewer would be slow.
    if (source.width < width || source.height < height) renderer.setSize(Math.max(source.width, width), Math.max(source.height, height), false)
    renderer.setViewport(0, 0, width, height)
    renderer.setScissor(0, 0, width, height)
    renderer.setScissorTest(true)
    renderer.render(this.scene, camera)
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height })
    const paper = canvas.getContext('2d')!
    paper.clearRect(0, 0, width, height)
    paper.drawImage(source, 0, source.height - height, width, height, 0, 0, width, height)
  }

  /** JavaScript cleans its own memory, but not the memory of the graphics card. */
  dispose() {
    cancelAnimationFrame(this.frame)
    this.stop.abort()
    this.resizer.disconnect()
    views.delete(this)
    this.model.traverse(object => {
      const mesh = object as Mesh
      mesh.geometry?.dispose()
      for (const material of [mesh.material ?? []].flat() as Material[]) {
        for (const value of Object.values(material)) if (value instanceof Texture) {
          value.dispose()
          ;(value.image as ImageBitmap | undefined)?.close?.()
        }
        material.dispose()
      }
    })
    freeIfUnused()
  }
}
