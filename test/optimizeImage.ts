import fsp from 'node:fs/promises'
import path from 'node:path'

import { is } from '@magic/test'

import sharp from 'sharp'
import { optimizeImage } from '../src/optimizeImage.js'

// photo-like gradient with noise: png is big, jpeg and webp re-encodes are small
const writeGradientPng = async file => {
  const width = 256
  const height = 256
  const raw = Buffer.alloc(width * height * 3)

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 3
      raw[i] = ((x * 255) / width) | 0
      raw[i + 1] = ((y * 255) / height) | 0
      raw[i + 2] = ((x * 7 + y * 13) % 61) + ((x * x + y) % 17)
    }
  }

  await sharp(raw, { raw: { width, height, channels: 3 } })
    .png()
    .toFile(file)
}

const freshDir = async dir => {
  await fsp.rm(dir, { recursive: true, force: true })
  await fsp.mkdir(dir, { recursive: true })
  return dir
}

export default [
  { fn: () => optimizeImage, expect: is.fn },
  {
    fn: async () => {
      await optimizeImage({ file: 'test/fixtures/test.png', silent: true })
      return 'ok'
    },
    expect: 'ok',
    info: 'optimizeImage optimizes a valid png',
  },
  {
    fn: async () => {
      await optimizeImage({ file: 'test/fixtures/test.png', noWebp: true, silent: true })
      return 'ok'
    },
    expect: 'ok',
    info: 'optimizeImage with noWebp',
  },
  {
    fn: async () => {
      await optimizeImage({ file: 'test/fixtures/test.png', silent: false })
      return 'ok'
    },
    expect: 'ok',
    info: 'optimizeImage logs when silent is false',
  },
  {
    fn: async () => {
      // test with jpg file
      await optimizeImage({ file: 'test/fixtures/test.jpg', silent: true })
      return 'ok'
    },
    expect: 'ok',
    info: 'optimizeImage handles jpg files',
  },
  {
    fn: async () => {
      // webp file should return early (not jpg or png)
      await optimizeImage({ file: 'test/fixtures/test.webp', silent: true })
      return 'ok'
    },
    expect: 'ok',
    info: 'optimizeImage returns early for webp',
  },
  {
    fn: async () => {
      const dir = await freshDir('test/.tmp/opt-webp-smaller')

      try {
        // .webp extension with png content: the webp re-encode is far smaller
        await writeGradientPng(path.join(dir, 'big.webp'))

        const before = await fsp.stat(path.join(dir, 'big.webp'))

        await optimizeImage({ file: path.join(dir, 'big.webp'), silent: false })

        const after = await fsp.stat(path.join(dir, 'big.webp'))

        return after.size < before.size ? 'ok' : `webp file not rewritten (${after.size})`
      } finally {
        await fsp.rm(dir, { recursive: true, force: true })
      }
    },
    expect: 'ok',
    info: 'optimizeImage rewrites a webp file when the re-encode is smaller',
  },
  {
    fn: async () => {
      const dir = await freshDir('test/.tmp/opt-webp-smaller-silent')

      try {
        await writeGradientPng(path.join(dir, 'big.webp'))

        const before = await fsp.stat(path.join(dir, 'big.webp'))

        await optimizeImage({ file: path.join(dir, 'big.webp'), silent: true })

        const after = await fsp.stat(path.join(dir, 'big.webp'))

        return after.size < before.size ? 'ok' : `webp file not rewritten (${after.size})`
      } finally {
        await fsp.rm(dir, { recursive: true, force: true })
      }
    },
    expect: 'ok',
    info: 'optimizeImage rewrites a smaller webp silently',
  },
  {
    fn: async () => {
      const dir = await freshDir('test/.tmp/opt-webp-bigger')

      try {
        await fsp.copyFile('test/fixtures/test.webp', path.join(dir, 'same.webp'))

        const before = await fsp.stat(path.join(dir, 'same.webp'))

        // already optimal webp: re-encode is not smaller, file must stay untouched
        await optimizeImage({ file: path.join(dir, 'same.webp'), silent: false })

        const after = await fsp.stat(path.join(dir, 'same.webp'))

        return after.size === before.size ? 'ok' : 'file changed unexpectedly'
      } finally {
        await fsp.rm(dir, { recursive: true, force: true })
      }
    },
    expect: 'ok',
    info: 'optimizeImage keeps a webp file when the re-encode is not smaller',
  },
  {
    fn: async () => {
      const dir = await freshDir('test/.tmp/opt-jpg')

      try {
        // .jpg extension with png content: jpeg re-encode is far smaller than
        // the png buffer sharp produces as the original
        await writeGradientPng(path.join(dir, 'trick.jpg'))

        await optimizeImage({ file: path.join(dir, 'trick.jpg'), silent: false })

        const webp = await fsp.stat(path.join(dir, 'trick.webp')).catch(() => null)
        const jpg = await fsp.stat(path.join(dir, 'trick.jpg'))

        if (!webp) {
          return 'webp not generated'
        }

        return jpg.size < 100000 ? 'ok' : `jpg not optimized (${jpg.size})`
      } finally {
        await fsp.rm(dir, { recursive: true, force: true })
      }
    },
    expect: 'ok',
    info: 'optimizeImage generates webp and rewrites jpg when smaller',
  },
  {
    fn: async () => {
      const dir = await freshDir('test/.tmp/opt-force')

      try {
        await writeGradientPng(path.join(dir, 'trick.jpg'))

        // first run generates the webp, second run only regenerates it with force
        await optimizeImage({ file: path.join(dir, 'trick.jpg'), silent: true })
        await optimizeImage({ file: path.join(dir, 'trick.jpg'), force: true, silent: true })

        const webp = await fsp.stat(path.join(dir, 'trick.webp')).catch(() => null)

        return webp ? 'ok' : 'webp missing'
      } finally {
        await fsp.rm(dir, { recursive: true, force: true })
      }
    },
    expect: 'ok',
    info: 'optimizeImage regenerates webp with force',
  },
  {
    fn: async () => {
      const dir = await freshDir('test/.tmp/opt-jpeg')

      try {
        // neither jpg nor png extension: optimizeImage returns without rewriting
        await fsp.copyFile('test/fixtures/test.jpg', path.join(dir, 'photo.jpeg'))

        const before = await fsp.stat(path.join(dir, 'photo.jpeg'))

        await optimizeImage({ file: path.join(dir, 'photo.jpeg'), silent: true })

        const after = await fsp.stat(path.join(dir, 'photo.jpeg'))

        return after.size === before.size ? 'ok' : 'jpeg file changed unexpectedly'
      } finally {
        await fsp.rm(dir, { recursive: true, force: true })
      }
    },
    expect: 'ok',
    info: 'optimizeImage returns early for extensions that are neither jpg nor png',
  },
]
