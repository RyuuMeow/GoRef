import { readdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

// Ship CJK character maps, fallback fonts and their license notices locally.
export function pdfAssets() {
  const root = fileURLToPath(new URL('../node_modules/pdfjs-dist/', import.meta.url))
  const paths = new Map()
  return {
    name: 'goref-pdf-assets',
    async buildStart() {
      for (const folder of ['cmaps', 'standard_fonts']) {
        for (const name of await readdir(join(root, folder))) {
          const fileName = 'assets/pdf/' + folder + '/' + name
          const path = join(root, folder, name)
          paths.set('/' + fileName, path)
          if (!this.meta.watchMode) this.emitFile({ type: 'asset', fileName, source: await readFile(path) })
        }
      }
    },
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const path = paths.get(req.url)
        if (!path) return next()
        try {
          res.end(await readFile(path))
        } catch (e) {
          next(e)
        }
      })
    },
  }
}
