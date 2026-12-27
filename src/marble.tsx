import { useEffect, useRef } from 'react'

// Marbled paper, like the endpapers of old hand-bound books, in each book's own cover colours.

const roomHues = [176, 14, 205, 348, 38, 152]

export function hashOf(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}

/** The two strongest hues in a cover, or none if it is black and white. */
export function huesOf(pixels: Uint8ClampedArray): number[] {
  const weight = new Array<number>(18).fill(0)
  for (let i = 0; i < pixels.length; i += 4) {
    const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]]
    const max = Math.max(r, g, b)
    const range = max - Math.min(r, g, b)
    if (range < 40) continue
    const sector = max === r ? ((g - b) / range + 6) % 6 : max === g ? (b - r) / range + 2 : (r - g) / range + 4
    weight[Math.floor(sector * 3) % 18] += range
  }
  return weight
    .map((w, i) => ({ w, hue: i * 20 + 10 }))
    .filter(({ w }) => w > pixels.length * 0.4)
    .sort((a, b) => b.w - a.w)
    .slice(0, 2)
    .map(({ hue }) => hue)
}

export function pairOf(seed: string, hues: number[] = []): [number, number] {
  const h = hashOf(seed)
  const first = hues[0] ?? roomHues[h % roomHues.length]
  return [first, hues[1] ?? (hues.length ? (first + 35) % 360 : roomHues[(h + 1 + (h % 4)) % roomHues.length])]
}

function rgb(h: number, s: number, l: number): number[] {
  const a = s * Math.min(l, 1 - l)
  return [0, 8, 4].map((n) => {
    const k = (n + h / 30) % 12
    return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))
  })
}

function paint(canvas: HTMLCanvasElement, seed: string, hues?: number[]) {
  const { width, height } = canvas
  const context = canvas.getContext('2d')!
  const image = context.createImageData(width, height)
  const h = hashOf(seed)
  const [a, b] = pairOf(seed, hues)
  const inks = [rgb(a, 0.5, 0.13), rgb(a, 0.52, 0.25), rgb(b, 0.6, 0.38), rgb(a, 0.45, 0.17), rgb(b, 0.5, 0.6), rgb(a, 0.5, 0.2)]
  const gold = [222, 180, 98]

  const lattice = (x: number, y: number) => {
    const n = Math.imul(x * 374761393 + y * 668265263 + h, 1274126177)
    return ((n ^ (n >>> 15)) >>> 0) / 4294967296
  }
  const noise = (x: number, y: number) => {
    const [xi, yi] = [Math.floor(x), Math.floor(y)]
    const [u, v] = [x - xi, y - yi].map((t) => t * t * (3 - 2 * t))
    const top = lattice(xi, yi) * (1 - u) + lattice(xi + 1, yi) * u
    return top * (1 - v) + (lattice(xi, yi + 1) * (1 - u) + lattice(xi + 1, yi + 1) * u) * v
  }

  for (let py = 0; py < height; py++) {
    for (let px = 0; px < width; px++) {
      const [x, y] = [px / 100, py / 100]
      const drift = noise(x * 0.9, y * 0.9) * 5 + noise(x * 2.6, y * 2.6) * 1.1
      // Dragging a comb through floating ink pulls the bands into these scallops.
      const comb = Math.abs(Math.sin(x * 4.2 + noise(y * 1.3, x * 0.7) * 2.4)) * 2.6
      const value = y * 7 + drift + comb
      const band = Math.floor(value)
      const into = value - band
      const ink = inks[((band % inks.length) + inks.length) % inks.length]
      const vein = band % 3 === 0 ? Math.max(0, 1 - Math.abs(into - 0.07) / 0.07) : 0
      const before = inks[(((band - 1) % inks.length) + inks.length) % inks.length]
      const edge = Math.min(1, into / 0.08)
      const at = (py * width + px) * 4
      for (let c = 0; c < 3; c++) {
        const base = before[c] * (1 - edge) + ink[c] * edge
        image.data[at + c] = base * (1 - vein * 0.8) + gold[c] * vein * 0.8
      }
      image.data[at + 3] = 255
    }
  }
  context.putImageData(image, 0, 0)
}

export function Marble({ seed, hues, width, height }: { seed: string; hues?: number[]; width: number; height: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => paint(canvas.current!, seed, hues), [seed, hues, width, height])
  return <canvas className="marble" ref={canvas} width={width} height={height} aria-hidden="true" />
}
