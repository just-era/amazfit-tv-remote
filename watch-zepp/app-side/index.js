import { BaseSideService } from '@zeppos/zml/base-side'

const BASE_URL = 'http://127.0.0.1:18802'

async function safeJsonFetch(url, opts = {}) {
  try {
    const res = await fetch({
      url,
      method: opts.method || 'GET',
      headers: { 'Content-Type': 'application/json' },
      body: opts.body || undefined,
      timeout: 3500
    })
    const body = typeof res.body === 'string' ? JSON.parse(res.body) : res.body
    return { ok: true, data: body }
  } catch (e) {
    return { ok: false, error: String(e) }
  }
}

AppSideService(
  BaseSideService({
    onInit() {
      console.log('Amazfit TV Remote Side Service initialized')
    },
    onRun() {},
    onDestroy() {},

    async onRequest(req, res) {
      if (req.method === 'GET_STATUS') {
        const r = await safeJsonFetch(`${BASE_URL}/status`)
        if (r.ok && r.data) {
          res(null, r.data)
        } else {
          res(null, { bridgeOk: false, connected: false, tvName: 'Buka APK di HP', tvType: '' })
        }
        return
      }

      if (req.method === 'SEND_KEY') {
        const code = encodeURIComponent(req.params?.code || '')
        const r = await safeJsonFetch(`${BASE_URL}/key?code=${code}`, { method: 'POST' })
        if (r.ok && r.data) {
          res(null, r.data)
        } else {
          res(null, { ok: false, error: 'APK HP belum dibuka' })
        }
        return
      }

      res(null, { ok: false, error: 'Unknown method' })
    }
  })
)
