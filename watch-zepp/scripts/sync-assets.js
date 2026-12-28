const fs = require('fs')
const path = require('path')

const appJsonPath = path.join(__dirname, '..', 'app.json')
const srcAssetsDir = path.join(__dirname, '..', 'assets')
const appCfg = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'))

const assetFiles = ['icon.png']
const targets = Object.keys(appCfg.targets || {})

for (const target of targets) {
  const destDir = path.join(srcAssetsDir, target)
  fs.mkdirSync(destDir, { recursive: true })
  for (const file of assetFiles) {
    const src = path.join(srcAssetsDir, file)
    const dst = path.join(destDir, file)
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, dst)
    }
  }
}

console.log(`Synced ${assetFiles.length} assets to ${targets.length} targets.`)
