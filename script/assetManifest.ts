import type { Plugin } from 'vite'

// Lists the files of the app for public/service-worker.js. The version is the name of the entry
// file, which every page loads and which changes with any other file.
export function assetManifest(): Plugin {
  return {
    name: 'asset-manifest',
    applyToEnvironment: environment => environment.name === 'client',
    generateBundle(_, bundle) {
      const files = Object.values(bundle)
      const version = files.find(file => file.type === 'chunk' && file.isEntry)?.fileName
      if (!version) throw new Error('The build has no entry file')

      const assets = files.map(file => `/${file.fileName}`).filter(path => /\.(js|css)$/.test(path))

      this.emitFile({
        type: 'asset',
        fileName: 'asset-manifest.json',
        source: JSON.stringify({ version, assets }),
      })
    },
  }
}
