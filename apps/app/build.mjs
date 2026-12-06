import { spawn, spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

import { build } from 'vite-plugin-electron'

const appRoot = fileURLToPath(new URL('.', import.meta.url))
const require = createRequire(import.meta.url)

/**
 * Resolve Electron from this workspace instead of from vite-plugin-electron's
 * hoisted location, where `electron` is only an optional peer dependency and
 * is therefore not installed at the repo root.
 */
const electronPath = require('electron')

let electronProcess = null

/**
 * Kill an Electron process tree synchronously.
 *
 * @param {number} pid - Process id of the Electron main process
 */
const killElectronSync = (pid) => {
  if (!pid) {
    return
  }

  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(pid), '/T', '/F'], {
      stdio: 'ignore',
    })
  } else {
    process.kill(pid, 'SIGKILL')
  }
}

/**
 * Start (or restart) the Electron app in development.
 */
const startup = () => {
  if (electronProcess) {
    electronProcess.removeAllListeners()
    killElectronSync(electronProcess.pid)
  }

  electronProcess = spawn(electronPath, ['.', '--no-sandbox'], {
    cwd: appRoot,
    stdio: 'inherit',
  })

  electronProcess.once('exit', () => process.exit())
}

process.once('exit', () => {
  if (electronProcess) {
    killElectronSync(electronProcess.pid)
  }
})

const ENV_DEVELOPMENT = 'development'
const ENV_PRODUCTION = 'production'

const environment = process.argv.includes('--dev')
  ? ENV_DEVELOPMENT
  : ENV_PRODUCTION

const isDev = environment === ENV_DEVELOPMENT
const isProd = environment === ENV_PRODUCTION

const reloadElectronPlugin = {
  name: 'plugin-reload-electron',
  closeBundle() {
    if (isDev) {
      startup()
    }
  },
}

const getBuildConfig = (outDir) => {
  return {
    outDir,
    minify: isProd,
    watch: isDev ? {} : null,
  }
}

const buildPreload = () => {
  // No top-level `entry` on purpose: vite-plugin-electron then skips its own
  // lib defaults, which pick the ESM format because this package is
  // `"type": "module"`. A sandboxed preload must be CommonJS, and the `.cjs`
  // extension makes Electron load it as CommonJS — ESM syntax there silently
  // fails to load, so `window.ontrack` never exists.
  build({
    vite: {
      mode: process.env.NODE_ENV,
      build: {
        ...getBuildConfig('dist/preload'),
        lib: {
          entry: 'src/preload/index.ts',
          fileName: () => '[name].cjs',
          formats: ['cjs'],
        },
      },
      plugins: [reloadElectronPlugin],
    },
  }).catch((error) => console.error(`PRELOAD ERROR:\n${error}\n`))
}

const buildMain = () => {
  build({
    entry: 'src/main/index.ts',
    vite: {
      mode: process.env.NODE_ENV,
      build: getBuildConfig('dist/main'),
      plugins: [reloadElectronPlugin],
    },
  }).catch((error) => console.error(`MAIN ERROR:\n${error}\n`))
}

buildPreload()
buildMain()
