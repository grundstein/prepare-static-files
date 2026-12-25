import fsp from 'node:fs/promises'
import path from 'node:path'

import { is } from '@magic/test'

import { audio } from '../src/audio.js'

export default [
  { fn: () => audio, expect: is.fn },
  {
    fn: async () => {
      await audio({ file: 'test/fixtures/test.mp3', silent: true })
      return 'ok'
    },
    expect: 'ok',
    info: 'audio converts a valid mp3',
  },
  {
    fn: async () => {
      await audio({ file: 'test/fixtures/test.mp3', silent: false })
      return 'ok'
    },
    expect: 'ok',
    info: 'audio logs when silent is false',
  },
  {
    fn: async () => {
      const dir = 'test/.tmp/audio-x'
      await fsp.rm(dir, { recursive: true, force: true })
      try {
        await fsp.mkdir(dir, { recursive: true })
        await fsp.copyFile('test/fixtures/test.mp3', path.join(dir, 'x.mp3'))

        await audio({ file: path.join(dir, 'x.mp3'), silent: true })

        // target mp4 did not exist, so ffmpeg should have created it
        const mp4 = await fsp.stat(path.join(dir, 'x.mp4')).catch(() => null)

        return mp4 ? 'ok' : 'no mp4 written'
      } finally {
        await fsp.rm(dir, { recursive: true, force: true })
      }
    },
    expect: 'ok',
    info: 'audio converts to mp4 when the target does not exist yet',
  },
  {
    fn: async () => {
      const dir = 'test/.tmp/audio-y'
      await fsp.rm(dir, { recursive: true, force: true })
      try {
        await fsp.mkdir(dir, { recursive: true })
        await fsp.copyFile('test/fixtures/test.mp3', path.join(dir, 'y.mp3'))

        await audio({ file: path.join(dir, 'y.mp3'), silent: false })

        const mp4 = await fsp.stat(path.join(dir, 'y.mp4')).catch(() => null)

        return mp4 ? 'ok' : 'no mp4 written'
      } finally {
        await fsp.rm(dir, { recursive: true, force: true })
      }
    },
    expect: 'ok',
    info: 'audio logs converted files when silent is false',
  },
  {
    fn: async () => {
      const dir = 'test/.tmp/audio-bad'
      await fsp.rm(dir, { recursive: true, force: true })
      await fsp.mkdir(dir, { recursive: true })
      await fsp.writeFile(path.join(dir, 'bad.mp3'), 'definitely not audio data')

      try {
        await audio({ file: path.join(dir, 'bad.mp3'), silent: true })
        return 'did not throw'
      } catch {
        return 'error'
      } finally {
        await fsp.rm(dir, { recursive: true, force: true })
      }
    },
    expect: 'error',
    info: 'audio rejects when ffmpeg fails',
  },
]
