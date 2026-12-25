import fsp from 'node:fs/promises'
import path from 'node:path'

import { fs, is } from '@magic/test'

import { video } from '../src/video.js'

export default [
  { fn: () => video, expect: is.fn },
  {
    fn: async () => {
      await video({ file: 'test/fixtures/test.mov', silent: true })
      return 'ok'
    },
    expect: 'ok',
    info: 'video converts a valid mov',
  },
  {
    fn: async () => {
      // test with force=true to cover force path
      await video({ file: 'test/fixtures/test.mov', force: true, silent: true })
      return 'ok'
    },
    expect: 'ok',
    info: 'video converts with force=true',
  },
  {
    fn: async () => {
      await video({ file: 'test/fixtures/test.mov', silent: false })
      return 'ok'
    },
    expect: 'ok',
    info: 'video logs when silent is false',
  },
  {
    fn: async () => {
      // reproducibility: converting the same source twice must yield
      // byte-identical output, so fixtures never change between test runs
      await video({ file: 'test/fixtures/test.mov', force: true, silent: true })
      const mp4a = await fs.readFile('test/fixtures/test.mp4')
      const webma = await fs.readFile('test/fixtures/test.webm')

      await video({ file: 'test/fixtures/test.mov', force: true, silent: true })

      const mp4b = await fs.readFile('test/fixtures/test.mp4')
      const webmb = await fs.readFile('test/fixtures/test.webm')

      if (!mp4a.equals(mp4b)) {
        throw new Error('video mp4 output is not reproducible')
      }

      if (!webma.equals(webmb)) {
        throw new Error('video webm output is not reproducible')
      }

      return 'ok'
    },
    expect: 'ok',
    info: 'video output is byte-identical across runs',
  },
  {
    fn: async () => {
      const dir = 'test/.tmp/video-log'
      await fsp.rm(dir, { recursive: true, force: true })

      try {
        await fsp.mkdir(dir, { recursive: true })
        await fsp.copyFile('test/fixtures/test.mov', path.join(dir, 'vid.mov'))
        // pre-existing webm output: only the mp4 conversion runs
        await fsp.copyFile('test/fixtures/test.webm', path.join(dir, 'vid.webm'))

        await video({ file: path.join(dir, 'vid.mov'), silent: false })

        const mp4 = await fsp.stat(path.join(dir, 'vid.mp4')).catch(() => null)

        return mp4 ? 'ok' : 'no mp4 written'
      } finally {
        await fsp.rm(dir, { recursive: true, force: true })
      }
    },
    expect: 'ok',
    info: 'video converts and logs when silent is false',
  },
  {
    fn: async () => {
      const dir = 'test/.tmp/video-error'
      await fsp.rm(dir, { recursive: true, force: true })

      try {
        await fsp.mkdir(dir, { recursive: true })
        await fsp.writeFile(path.join(dir, 'bad.mov'), 'definitely not video data at all')

        try {
          await video({ file: path.join(dir, 'bad.mov'), silent: true })
          return 'did not throw'
        } catch {
          return 'error'
        }
      } finally {
        await fsp.rm(dir, { recursive: true, force: true })
      }
    },
    expect: 'error',
    info: 'video rejects and cleans up partial output when ffmpeg fails',
  },
  {
    fn: async () => {
      const dir = 'test/.tmp/video-error-locked'
      await fsp.chmod(dir, 0o755).catch(() => {})
      await fsp.rm(dir, { recursive: true, force: true })
      await fsp.mkdir(dir, { recursive: true })
      await fsp.writeFile(path.join(dir, 'bad.mov'), 'definitely not video data at all')

      // dangling mp4 symlink: the stat pre-check fails, ffmpeg fails on the
      // garbage input, and the partial-output cleanup rmrf hits EACCES in the
      // read-only directory before the error is re-rejected
      await fsp.symlink('missing-target', path.join(dir, 'bad.mp4'))
      await fsp.chmod(dir, 0o555)

      try {
        try {
          await video({ file: path.join(dir, 'bad.mov'), silent: true })
          return 'did not throw'
        } catch {
          const mp4 = await fsp.lstat(path.join(dir, 'bad.mp4')).catch(() => null)
          return mp4 ? 'error' : 'error but symlink removed'
        }
      } finally {
        await fsp.chmod(dir, 0o755)
        await fsp.rm(dir, { recursive: true, force: true })
      }
    },
    expect: 'error',
    info: 'video survives a failing partial-output cleanup rmrf',
  },
]
