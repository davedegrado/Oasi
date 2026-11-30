// Metro: l'app mobile riusa il dominio della Web App (tipi, dati dimostrativi, regole, repository)
// leggendolo da ../web/src, senza copiarlo. Due moduli della Web App dipendono dal browser o da
// Vite e qui vengono sostituiti da versioni equivalenti (src/shims).
const path = require('path')
const { getDefaultConfig } = require('expo/metro-config')

const config = getDefaultConfig(__dirname)
const webSrc = path.resolve(__dirname, '../web/src')
const shims = {
  '@/lib/assets': path.resolve(__dirname, 'src/shims/assets.ts'),
  '@/lib/utils': path.resolve(__dirname, 'src/shims/utils.ts'),
}

config.watchFolders = [...(config.watchFolders ?? []), webSrc]
// I file di ../web/src usano i pacchetti installati qui
config.resolver.nodeModulesPaths = [path.resolve(__dirname, 'node_modules')]
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (shims[moduleName]) return { type: 'sourceFile', filePath: shims[moduleName] }
  if (moduleName.startsWith('@core/')) return context.resolveRequest(context, path.join(webSrc, moduleName.slice('@core/'.length)), platform)
  if (moduleName.startsWith('@/')) return context.resolveRequest(context, path.join(webSrc, moduleName.slice(2)), platform)
  return context.resolveRequest(context, moduleName, platform)
}

module.exports = config
