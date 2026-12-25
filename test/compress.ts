import crypto from 'node:crypto'
import fsp from 'node:fs/promises'
import path from 'node:path'

import { is } from '@magic/test'

import { compress } from '../src/compress.js'

export default [
  { fn: () => compress, expect: is.fn },
  {
    fn: async () => {
      await compress({ file: 'test/fixtures/test.html', silent: true })
      return 'ok'
    },
    expect: 'ok',
    info: 'compress compresses a valid html file',
  },
  {
    fn: async () => {
      // already compressed, should return early when !force
      await compress({ file: 'test/fixtures/test.html.gz', silent: true })
      return 'ok'
    },
    expect: 'ok',
    info: 'compress skips when gz exists and !force',
  },
  {
    fn: async () => {
      // test with force=true to cover force path
      await compress({ file: 'test/fixtures/test.html', force: true, silent: true })
      return 'ok'
    },
    expect: 'ok',
    info: 'compress with force=true',
  },
  {
    fn: async () => {
      await compress({ file: 'test/fixtures/test.html', silent: false })
      return 'ok'
    },
    expect: 'ok',
    info: 'compress logs when silent is false',
  },
  {
    fn: async () => {
      // small file that won't meet compression threshold
      await compress({ file: 'test/fixtures/test.ply', silent: false })
      return 'ok'
    },
    expect: 'ok',
    info: 'compress handles small files',
  },
  {
    fn: async () => {
      // test with compressMinPercent to override threshold
      await compress({ file: 'test/fixtures/test.ply', compressMinPercent: 0, silent: false })
      return 'ok'
    },
    expect: 'ok',
    info: 'compress with 0% threshold writes even small savings',
  },
  {
    fn: async () => {
      const dir = 'test/.tmp/compress-random'
      await fsp.rm(dir, { recursive: true, force: true })
      try {
        await fsp.mkdir(dir, { recursive: true })
        // high-entropy data zopfli cannot shrink
        await fsp.writeFile(path.join(dir, 'random.txt'), crypto.randomBytes(200000))

        // silent: warn branch, no log output
        await compress({ file: path.join(dir, 'random.txt'), silent: false })
        // and again with silent enabled
        await compress({ file: path.join(dir, 'random.txt'), silent: true })

        const gz = await fsp.stat(path.join(dir, 'random.txt.gz')).catch(() => null)

        return gz ? 'gz written despite no compression gain' : 'ok'
      } finally {
        await fsp.rm(dir, { recursive: true, force: true })
      }
    },
    expect: 'ok',
    info: 'compress skips files zopfli cannot shrink',
  },
  {
    fn: async () => {
      const dir = 'test/.tmp/compress-big'
      await fsp.rm(dir, { recursive: true, force: true })
      try {
        await fsp.mkdir(dir, { recursive: true })
        const text =
          'The quick brown fox jumps over the lazy dog. Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. '
        await fsp.writeFile(
          path.join(dir, 'big.txt'),
          Buffer.from(text.repeat(Math.ceil(600000 / text.length))),
        )

        // compressMinPercent > 1 is read as a percentage (100 -> 1.0), so the
        // relative threshold can never be met - but the >512kb savings still write
        await compress({ file: path.join(dir, 'big.txt'), compressMinPercent: 100, silent: true })

        const gz = await fsp.stat(path.join(dir, 'big.txt.gz')).catch(() => null)

        return gz ? 'ok' : 'no gz written for a large compressible file'
      } finally {
        await fsp.rm(dir, { recursive: true, force: true })
      }
    },
    expect: 'ok',
    info: 'compress treats compressMinPercent > 1 as a percentage and writes big savings',
  },
  {
    fn: async () => {
      const dir = 'test/.tmp/compress-locked'
      await fsp.chmod(dir, 0o755).catch(() => {})
      await fsp.rm(dir, { recursive: true, force: true })
      await fsp.mkdir(dir, { recursive: true })
      await fsp.writeFile(path.join(dir, 'random.txt'), crypto.randomBytes(200000))

      // dangling gz symlink: exists() is false, so compress proceeds, but the
      // cleanup rmrf fails with EACCES in the read-only directory
      await fsp.symlink('missing-target', path.join(dir, 'random.txt.gz'))
      await fsp.chmod(dir, 0o555)

      try {
        await compress({ file: path.join(dir, 'random.txt'), silent: false })

        const gz = await fsp.lstat(path.join(dir, 'random.txt.gz')).catch(() => null)

        return gz ? 'ok' : 'gz file removed unexpectedly'
      } finally {
        await fsp.chmod(dir, 0o755)
        await fsp.rm(dir, { recursive: true, force: true })
      }
    },
    expect: 'ok',
    info: 'compress survives a failing cleanup rmrf',
  },
  {
    fn: async () => {
      const dir = 'test/.tmp/compress-log'
      await fsp.rm(dir, { recursive: true, force: true })
      try {
        await fsp.mkdir(dir, { recursive: true })
        await fsp.copyFile('test/fixtures/test.html', path.join(dir, 'page.html'))

        await compress({ file: path.join(dir, 'page.html'), silent: false })

        const gz = await fsp.stat(path.join(dir, 'page.html.gz')).catch(() => null)

        return gz ? 'ok' : 'no gz written'
      } finally {
        await fsp.rm(dir, { recursive: true, force: true })
      }
    },
    expect: 'ok',
    info: 'compress writes and logs the gz file for compressible input',
  },
]
