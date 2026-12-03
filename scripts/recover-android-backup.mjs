import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const appId = 'com.ro0k1es.repmosaic'
const includeApiKeys = process.argv.includes('--include-api-keys')
const args = process.argv.slice(2).filter((arg) => arg !== '--include-api-keys')
if (args.length !== 1 || !args[0].endsWith('.json')) {
  console.error('Usage: node scripts/recover-android-backup.mjs path/to/backup.json [--include-api-keys]')
  process.exit(1)
}
const output = resolve(args[0])
const adb = (...args) =>
  execFileSync('adb', args, { encoding: 'utf8', timeout: 15_000 }).trim()

// Runs in the old app's WebView. Keep the database read-only and use the
// same backup format as the app, which normalizes older settings on import.
async function readBackup(includeApiKeys) {
  if (location.origin !== 'https://localhost') throw new Error('Unexpected WebView origin')
  const database = await new Promise((resolve, reject) => {
    const request = indexedDB.open('repmosaic')
    request.onupgradeneeded = () => request.transaction.abort()
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  try {
    const stores = ['foodEntries', 'workouts', 'bodyMetrics', 'meta']
    const tx = database.transaction(stores, 'readonly')
    const [foodEntries, workouts, bodyMetrics, meta] = await Promise.all(
      stores.map((name) => new Promise((resolve, reject) => {
        const request = tx.objectStore(name).getAll()
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })),
    )
    const profile = meta.find((row) => row.key === 'profile')?.value
    const settings = meta.find((row) => row.key === 'settings')?.value
    if (!includeApiKeys && settings) {
      if (settings.ai) settings.ai.apiKey = ''
      for (const account of settings.aiAccounts ?? []) account.apiKey = ''
    }
    return {
      app: 'repmosaic', version: 1, exportedAt: new Date().toISOString(),
      apiKeysIncluded: includeApiKeys, profile, settings, foodEntries, workouts, bodyMetrics,
    }
  } finally {
    database.close()
  }
}

async function findAppWebView(port) {
  for (let attempt = 0; attempt < 15; attempt += 1) {
    try {
      const list = await fetch(`http://127.0.0.1:${port}/json/list`, {
        signal: AbortSignal.timeout(1000),
      }).then((response) => response.json())
      const page = list.find((target) => target.type === 'page' &&
        target.webSocketDebuggerUrl && new URL(target.url).origin === 'https://localhost')
      if (page) return page
    } catch {
      // The WebView sometimes needs a few seconds to initialize.
    }
    await delay(500)
  }
  throw new Error('RepMosaic WebView unavailable. Keep the old debug app open and the phone unlocked.')
}

async function readFromWebView(port, debuggerUrl) {
  const address = new URL(debuggerUrl)
  address.host = `127.0.0.1:${port}`
  const socket = new WebSocket(address)
  try {
    return await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Timed out reading RepMosaic data')), 30_000)
      socket.addEventListener('open', () => {
        socket.send(JSON.stringify({
          id: 1,
          method: 'Runtime.evaluate',
          params: {
            expression: `(${readBackup})(${includeApiKeys})`,
            awaitPromise: true,
            returnByValue: true,
          },
        }))
      }, { once: true })
      socket.addEventListener('message', (event) => {
        const message = JSON.parse(event.data)
        if (message.id !== 1) return
        clearTimeout(timer)
        const backup = message.result?.result?.value
        if (message.error || message.result?.exceptionDetails || backup?.app !== 'repmosaic') {
          reject(new Error('Unable to read the RepMosaic IndexedDB stores'))
        } else {
          resolve(backup)
        }
      })
      socket.addEventListener('close', () => {
        clearTimeout(timer)
        reject(new Error('Lost connection to the RepMosaic WebView'))
      }, { once: true })
      socket.addEventListener('error', () => {
        clearTimeout(timer)
        reject(new Error('Unable to connect to the RepMosaic WebView'))
      }, { once: true })
    })
  } finally {
    socket.close()
  }
}

let port
try {
  const pid = adb('shell', 'pidof', '-s', appId)
  if (!/^\d+$/.test(pid)) throw new Error('Open the old RepMosaic app on your phone first')
  port = adb('forward', 'tcp:0', `localabstract:webview_devtools_remote_${pid}`)
  if (!/^\d+$/.test(port)) throw new Error('ADB did not allocate a local port')
  const page = await findAppWebView(port)
  const backup = await readFromWebView(port, page.webSocketDebuggerUrl)
  writeFileSync(output, JSON.stringify(backup, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
  console.log(output)
  console.log(`饮食 ${backup.foodEntries.length} 条，训练 ${backup.workouts.length} 条，身体数据 ${backup.bodyMetrics.length} 条`)
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
} finally {
  if (/^\d+$/.test(port ?? '')) {
    adb('forward', '--remove', `tcp:${port}`)
  }
}
