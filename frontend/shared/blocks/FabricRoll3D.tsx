/*
 * A small 3D roll of printed fabric that sways gently beside each section's
 * title: the company's own material, in the brand indigo (Ravi, 18 Dec).
 *
 * three.js is about 600 KB, so it is fetched only when this roll first
 * appears, never with the page itself. The roll redraws only while it is on
 * screen; for anyone who asked for less motion it is drawn once and holds still.
 *
 * Errors: the roll is decoration. If the 3D library or the graphics card
 * fails, the space stays empty and one console line says why.
 */
import { useEffect, useRef } from 'react'

type Props = { mode: 'light' | 'dark' }

const SWAY_DEG = 22
const SWAY_SECONDS = 9
const TURNS_PER_SECOND = 0.05

/* The print on the cloth: an indigo ground with pale stripes and a small block motif, painted once onto a canvas. */
function paintPrint(accent: string, ground: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 64
  const pen = canvas.getContext('2d')!
  pen.fillStyle = accent
  pen.fillRect(0, 0, 256, 64)
  pen.fillStyle = ground
  for (let x = 0; x < 256; x += 32) pen.fillRect(x, 0, 4, 64)
  pen.globalAlpha = 0.7
  for (let x = 16; x < 256; x += 32) for (let y = 8; y < 64; y += 16) pen.fillRect(x - 3, y - 3, 6, 6)
  return canvas
}

/* Astryx keeps colours as light-dark() pairs, which the 3D library cannot read, so this asks
 * the browser for the colour it actually paints, as plain rgb(). */
function cssColour(host: HTMLElement, value: string, fallback: string): string {
  const probe = document.createElement('span')
  probe.style.color = value
  host.appendChild(probe)
  const painted = getComputedStyle(probe).color
  probe.remove()
  return painted || fallback
}

/* how much of the section colour the cloth takes; the rest is the card's white */
const CLOTH_TINT = '55%'

export function FabricRoll3D({ mode }: Props) {
  const hostRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let stop = () => {}
    let gone = false

    import('three')
      .then((THREE) => {
        if (gone) return
        /* a soft tint of the section's colour, so the cloth sits quietly beside the pale blocks (21 Dec) */
        const accent = cssColour(host, `color-mix(in srgb, var(--color-accent) ${CLOTH_TINT}, var(--color-background-card))`, '#8F93D8')
        const card = cssColour(host, 'var(--color-background-card)', '#FFFFFF')
        const width = host.clientWidth
        const height = host.clientHeight

        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
        renderer.setSize(width, height)
        renderer.outputColorSpace = THREE.SRGBColorSpace
        host.appendChild(renderer.domElement)

        const scene = new THREE.Scene()
        const camera = new THREE.PerspectiveCamera(28, width / height, 0.1, 50)
        camera.position.set(1.4, 1.5, 6.4)
        camera.lookAt(0, -0.05, 0)

        scene.add(new THREE.HemisphereLight(0xffffff, 0x666688, 1.5))
        const sun = new THREE.DirectionalLight(0xffffff, 1.6)
        sun.position.set(3, 4, 5)
        scene.add(sun)

        const print = new THREE.CanvasTexture(paintPrint(accent, card))
        print.colorSpace = THREE.SRGBColorSpace
        print.wrapS = print.wrapT = THREE.RepeatWrapping
        print.repeat.set(2, 1)
        const cloth = new THREE.MeshStandardMaterial({ map: print, roughness: 0.85 })
        const edge = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.7 })
        const core = new THREE.MeshStandardMaterial({ color: 0xc9b79a, roughness: 0.9 })

        const roll = new THREE.Group()
        /* the wound cloth: printed round its side, plain on its two ends */
        const wound = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 2.4, 48), [cloth, edge, edge])
        wound.rotation.z = Math.PI / 2
        roll.add(wound)
        /* the cardboard tube showing at each end */
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 2.7, 24), core)
        tube.rotation.z = Math.PI / 2
        roll.add(tube)
        /* a length of cloth let out from the roll, falling forward in a soft wave */
        const sheetShape = new THREE.PlaneGeometry(2.4, 1, 1, 24)
        const points = sheetShape.attributes.position
        for (let i = 0; i < points.count; i++) {
          const along = 0.5 - points.getY(i)
          points.setZ(i, 0.62 + along * 0.7 + Math.sin(along * Math.PI * 1.5) * 0.1)
          points.setY(i, -along * 0.75)
        }
        sheetShape.computeVertexNormals()
        const sheet = new THREE.Mesh(sheetShape, new THREE.MeshStandardMaterial({ map: print, roughness: 0.85, side: THREE.DoubleSide }))
        roll.add(sheet)
        roll.position.y = 0.2
        scene.add(roll)

        const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        const startedAt = performance.now()
        let frame = 0
        let onScreen = true

        const draw = () => {
          const seconds = (performance.now() - startedAt) / 1000
          roll.rotation.y = THREE.MathUtils.degToRad(SWAY_DEG) * Math.sin((seconds / SWAY_SECONDS) * Math.PI * 2) - 0.35
          print.offset.x = still ? 0 : seconds * TURNS_PER_SECOND
          renderer.render(scene, camera)
        }
        const loop = () => {
          draw()
          frame = onScreen && !still ? requestAnimationFrame(loop) : 0
        }
        /* Redraw only while the roll can be seen: no work for a hidden tab or a scrolled-away title. */
        const watcher = new IntersectionObserver(([entry]) => {
          onScreen = entry.isIntersecting && document.visibilityState === 'visible'
          if (onScreen && !frame) loop()
        })
        watcher.observe(host)
        loop()

        stop = () => {
          cancelAnimationFrame(frame)
          watcher.disconnect()
          scene.traverse((thing) => {
            if (thing instanceof THREE.Mesh) thing.geometry.dispose()
          })
          ;[cloth, edge, core, sheet.material].forEach((m) => m.dispose())
          print.dispose()
          renderer.dispose()
          renderer.domElement.remove()
        }
      })
      .catch((error: Error) => console.warn(`Fabric roll left out: ${error.message}`))

    return () => {
      gone = true
      stop()
    }
  }, [mode])

  return <div ref={hostRef} className="erp-roll" aria-hidden="true" />
}
