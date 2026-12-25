import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { defineConfig } from 'vite'

const VIRTUAL_MODULE_ID = 'virtual:asset-manifest'
const RESOLVED_VIRTUAL_MODULE_ID = `\0${VIRTUAL_MODULE_ID}`

function hashFile(filePath) {
  const buffer = fs.readFileSync(filePath)
  return crypto.createHash('sha256').update(buffer).digest('hex').slice(0, 8)
}

function collectImageHashes(imagesDir, currentDir = imagesDir, result = {}) {
  if (!fs.existsSync(currentDir)) return result

  const entries = fs
    .readdirSync(currentDir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))

  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name)
    if (entry.isDirectory()) {
      collectImageHashes(imagesDir, fullPath, result)
    } else if (entry.isFile()) {
      const relPath = path.relative(imagesDir, fullPath).split(path.sep).join('/')
      result[relPath] = hashFile(fullPath)
    }
  }

  return result
}

function buildAssetManifest(publicDir) {
  const images = collectImageHashes(path.join(publicDir, 'images'))
  const jsonHashes = {}

  for (const jsonName of ['watches.json', 'watchfaces.json']) {
    const jsonPath = path.join(publicDir, jsonName)
    if (fs.existsSync(jsonPath)) {
      jsonHashes[jsonName] = hashFile(jsonPath)
    }
  }

  const version = crypto
    .createHash('sha256')
    .update(JSON.stringify({ jsonHashes, images }))
    .digest('hex')
    .slice(0, 8)

  return { version, images }
}

function publicAssetCacheBustPlugin() {
  let publicDir = ''
  let base = '/'

  return {
    name: 'public-asset-cache-bust',
    configResolved(config) {
      publicDir = config.publicDir
      base = config.base || '/'
    },
    resolveId(id) {
      if (id === VIRTUAL_MODULE_ID) {
        return RESOLVED_VIRTUAL_MODULE_ID
      }
    },
    load(id) {
      if (id === RESOLVED_VIRTUAL_MODULE_ID) {
        const manifest = buildAssetManifest(publicDir)
        return `export default ${JSON.stringify(manifest)};`
      }
    },
    configureServer(server) {
      const route = `${base.replace(/\/+$/, '')}/asset-hashes.json`

      server.middlewares.use((req, res, next) => {
        const reqPath = req.url?.split('?')[0]
        if (reqPath !== route) return next()

        const manifest = buildAssetManifest(publicDir)
        res.setHeader('Content-Type', 'application/json')
        res.setHeader('Cache-Control', 'no-store')
        res.end(JSON.stringify(manifest))
      })

      server.watcher.on('all', (_, filePath) => {
        if (publicDir && filePath.startsWith(publicDir)) {
          const mod = server.moduleGraph.getModuleById(RESOLVED_VIRTUAL_MODULE_ID)
          if (mod) server.moduleGraph.invalidateModule(mod)
        }
      })
    },
    generateBundle() {
      const manifest = buildAssetManifest(publicDir)
      this.emitFile({
        type: 'asset',
        fileName: 'asset-hashes.json',
        source: JSON.stringify(manifest),
      })
    },
  }
}

export default defineConfig({
  base: '/',
  plugins: [publicAssetCacheBustPlugin()],
})