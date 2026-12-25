import fsp from 'node:fs/promises'
import path from 'node:path'

import ffmpeg from 'fluent-ffmpeg'
import { run } from '../src/index.js'

const toFlac = (input, output) =>
  new Promise((res, rej) => {
    ffmpeg(input).audioCodec('flac').output(output).on('end', res).on('error', rej).run()
  })

export default [
  {
    fn: async () => {
      const dir = 'test/.tmp/run-a'
      await fsp.rm(dir, { recursive: true, force: true })

      try {
        await fsp.mkdir(path.join(dir, 'sub'), { recursive: true })

        // image: gets optimized (and a webp is generated for it)
        await fsp.copyFile('test/fixtures/test.png', path.join(dir, 'a.png'))

        // broken image: makes handleFiles log an error instead of throwing
        await fsp.writeFile(path.join(dir, 'bad.png'), 'this is not an image')

        // lossless audio source: audio() converts it to mp4 and mp3
        await fsp.copyFile('test/fixtures/test.mp3', path.join(dir, 'src.mp3'))
        await toFlac(path.join(dir, 'src.mp3'), path.join(dir, 'src.flac'))

        // video source with both outputs already present: video() runs but skips
        await fsp.copyFile('test/fixtures/test.mov', path.join(dir, 'a.mov'))
        await fsp.copyFile('test/fixtures/test.mp4', path.join(dir, 'a.mp4'))
        await fsp.copyFile('test/fixtures/test.webm', path.join(dir, 'a.webm'))

        // ply file
        await fsp.copyFile('test/fixtures/test.ply', path.join(dir, 'a.ply'))

        // compressible files, including one in a subdirectory
        const html = '<html><body>' + 'hello bin run '.repeat(500) + '</body></html>'
        await fsp.writeFile(path.join(dir, 'a.html'), html)
        await fsp.writeFile(path.join(dir, 'b.txt'), 'plain text file '.repeat(200))
        await fsp.writeFile(path.join(dir, 'sub', 'c.html'), html)

        const result = await run({ dirs: dir, silent: true })

        const gz = await fsp.stat(path.join(dir, 'a.html.gz')).catch(() => null)
        const subGz = await fsp.stat(path.join(dir, 'sub', 'c.html.gz')).catch(() => null)
        const csv = await fsp.stat(path.join(dir, 'etags.csv')).catch(() => null)

        if (result !== true || !gz || !subGz || !csv) {
          return 'run did not complete as expected'
        }

        return 'ok'
      } finally {
        await fsp.rm(dir, { recursive: true, force: true })
      }
    },
    expect: 'ok',
    info: 'run handles images, audio, video, ply and compressible files recursively',
  },
  {
    fn: async () => {
      const dir = 'test/.tmp/run-b'
      await fsp.rm(dir, { recursive: true, force: true })

      try {
        await fsp.mkdir(dir, { recursive: true })
        await fsp.writeFile(path.join(dir, 'b.html'), '<html><body>skip everything</body></html>')

        const result = await run({
          dirs: [dir],
          noEtags: true,
          noOptimizeImages: true,
          noAudio: true,
          noVideo: true,
          noPly: true,
          noCompress: true,
          silent: true,
        })

        const csv = await fsp.stat(path.join(dir, 'etags.csv')).catch(() => null)
        const gz = await fsp.stat(path.join(dir, 'b.html.gz')).catch(() => null)

        if (result !== true || csv || gz) {
          return 'unexpected side effects'
        }

        return 'ok'
      } finally {
        await fsp.rm(dir, { recursive: true, force: true })
      }
    },
    expect: 'ok',
    info: 'run skips every handler when all no-flags are set',
  },
  {
    fn: async () => {
      try {
        await run({})
        return 'did not throw'
      } catch (e) {
        return e.code
      }
    },
    expect: 'E_UNDEFINED_ARG_DIRS',
    info: 'run throws E_UNDEFINED_ARG_DIRS when dirs is missing',
  },
]
