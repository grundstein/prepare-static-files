import fsp from 'node:fs/promises'
import path from 'node:path'

const dir = 'test/.tmp/bin-data'

export default [
  {
    fn: async () => {
      await fsp.rm(dir, { recursive: true, force: true })
      await fsp.mkdir(dir, { recursive: true })
      await fsp.writeFile(
        path.join(dir, 'index.html'),
        '<html><body>' + 'bin '.repeat(5000) + '</body></html>',
      )

      const origArgv = process.argv
      process.argv = [origArgv[0], 'prepare-static-files', '--dir', dir, '--silent']

      try {
        // query string busts the module cache so bin.js re-executes
        await import('../src/bin.js?bin-test')

        const gz = await fsp.stat(path.join(dir, 'index.html.gz')).catch(() => null)
        const csv = await fsp.stat(path.join(dir, 'etags.csv')).catch(() => null)

        if (!gz || !csv) {
          return 'pipeline did not complete'
        }

        return 'ok'
      } finally {
        process.argv = origArgv
        await fsp.rm(dir, { recursive: true, force: true })
      }
    },
    expect: 'ok',
    info: 'bin.js parses cli args and runs the full pipeline',
  },
]
