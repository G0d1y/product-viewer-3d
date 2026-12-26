import type { View } from './scene'

const words = {
  fa: { hint: 'با موس، انگشت یا کلیدهای جهت بچرخان', failed: 'مدل سه‌بعدی باز نشد' },
  en: { hint: 'Turn with the mouse, a finger or the arrow keys', failed: 'The 3D model could not be opened' },
}

const css = `
  :host { display: block; position: relative; aspect-ratio: 1; overflow: hidden; }
  :host([hidden]) { display: none; }
  canvas, img { position: absolute; inset: 0; width: 100%; height: 100%; }
  img { object-fit: contain; transition: opacity .3s; }
  /* Sideways turns the product, up and down still scrolls the page. */
  canvas { touch-action: pan-y; cursor: grab; opacity: 0; }
  canvas:active { cursor: grabbing; }
  canvas:focus-visible { outline: 3px solid currentColor; outline-offset: -3px; }
  .ready canvas { opacity: 1; } .ready img { opacity: 0; pointer-events: none; }
  p { position: absolute; inset: auto 0 0; margin: 0; padding: 8px; text-align: center; font: 14px/1.6 system-ui, Tahoma, sans-serif; background: #fffd; color: #1c1917; }
  p:empty { display: none; }
  @media (prefers-reduced-motion: reduce) { img { transition: none; } }`

/**
 * <product-viewer src="cup.glb" poster="cup.webp" alt="A blue cup" auto-rotate></product-viewer>
 *
 * This file is small and shows the poster at once. The heavy 3D part is downloaded only when a viewer comes near the screen.
 */
export class ProductViewer extends HTMLElement {
  static observedAttributes = ['src', 'poster', 'alt', 'auto-rotate', 'background']

  private box = document.createElement('div')
  private image = document.createElement('img')
  private canvas = document.createElement('canvas')
  private message = document.createElement('p')
  private view?: View
  private near = false
  private turn = 0 // grows with every load, so a slow old answer cannot replace a new one

  private watcher = new IntersectionObserver(([entry]) => {
    this.near = entry.isIntersecting
    if (this.near && !this.view && this.turn === 0) this.load()
    this.view?.setVisible(this.near)
  }, { rootMargin: '200px' })

  constructor() {
    super()
    const root = this.attachShadow({ mode: 'open' })
    const style = document.createElement('style')
    style.textContent = css
    this.canvas.tabIndex = -1
    this.message.setAttribute('role', 'status')
    this.image.hidden = true
    this.box.append(this.image, this.canvas, this.message)
    root.append(style, this.box)
  }

  connectedCallback() {
    this.watcher.observe(this)
  }

  disconnectedCallback() {
    this.watcher.disconnect()
    this.unload()
    this.turn = 0
  }

  attributeChangedCallback(name: string, old: string | null, value: string | null) {
    if (old === value) return
    if (name === 'src' && this.isConnected && this.near) this.load()
    if (name === 'poster') {
      this.image.hidden = !value
      if (value) this.image.src = value
      else this.image.removeAttribute('src')
    }
    if (name === 'alt') {
      this.image.alt = value ?? ''
      this.canvas.setAttribute('aria-label', `${value ?? ''}. ${this.words.hint}`)
    }
    if (name === 'auto-rotate') this.view?.setAutoRotate(value !== null)
    if (name === 'background') this.box.style.background = value ?? ''
  }

  private get words() {
    return this.closest('[lang]')?.getAttribute('lang')?.startsWith('fa') ? words.fa : words.en
  }

  private unload() {
    this.turn++
    this.view?.dispose()
    this.view = undefined
    this.box.className = ''
    this.canvas.tabIndex = -1
    this.message.textContent = ''
  }

  private async load() {
    this.unload()
    const turn = this.turn, src = this.getAttribute('src')
    if (!src) return
    let view: View | undefined
    try {
      const scene = await import('./scene')
      if (turn !== this.turn) return
      if (!scene.supported()) return // the poster stays, and that is a fine page too
      view = await scene.open(this.canvas, new URL(src, this.baseURI).href)
      if (turn !== this.turn) return view.dispose()
    } catch (error) {
      if (turn !== this.turn) return
      this.message.textContent = this.words.failed
      this.dispatchEvent(new CustomEvent('error', { detail: error }))
      return
    }
    this.view = view
    view.setAutoRotate(this.hasAttribute('auto-rotate'))
    view.setVisible(this.near)
    this.box.className = 'ready'
    this.canvas.tabIndex = 0
    this.canvas.setAttribute('role', 'img')
    this.dispatchEvent(new CustomEvent('load'))
  }
}

if (!customElements.get('product-viewer')) customElements.define('product-viewer', ProductViewer)
