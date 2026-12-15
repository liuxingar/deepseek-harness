/** Verify the gateway login and WebSocket handshake against a running Harness image. */
import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import { request } from 'node:http'
import { setTimeout as delay } from 'node:timers/promises'

const authority = 'harness-auth-smoke.example.test:36162'
const origin = `https://${authority}`
const gatewayKey = process.env.DSH_PROXY_SECRET
const port = Number(process.argv[2])
const gateway = { 'remote-user': 'smoke-user', 'x-dsh-gateway-key': gatewayKey }

assert.ok(Number.isInteger(port) && port > 0 && port <= 65535, 'Pass the published Harness port')
assert.match(gatewayKey ?? '', /^[a-f0-9]{64}$/u, 'Set DSH_PROXY_SECRET to the gateway key used by the test container')

function get(path, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = request({
      host: '127.0.0.1', port, path, agent: false,
      headers: { host: authority, origin, ...headers },
      signal: AbortSignal.timeout(4000),
    }, (res) => {
      res.resume()
      res.once('error', reject)
      res.once('end', () => resolve({ status: res.statusCode, headers: res.headers }))
    })
    req.once('upgrade', (res, socket) => {
      socket.destroy()
      resolve({ status: res.statusCode, headers: res.headers })
    })
    req.once('error', reject)
    req.end()
  })
}

async function waitForProtectedRoutes() {
  const deadline = Date.now() + 90_000
  while (Date.now() < deadline) {
    try {
      const result = await get('/')
      if (result.status === 200) throw new Error('Harness served its index without authentication')
      if (result.status === 401) {
        const socket = await handshake({})
        if (socket.status === 101) throw new Error('Harness accepted an unauthenticated WebSocket')
        if (socket.status === 401) return
      }
    } catch (error) {
      if (!['ECONNREFUSED', 'ECONNRESET', 'ABORT_ERR'].includes(error.code)) throw error
    }
    await delay(500)
  }
  throw new Error('Harness did not start serving the protected index and WebSocket within 90 seconds')
}

function handshake(headers) {
  const key = randomBytes(16).toString('base64')
  const accept = createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')
  return get('/api/remote.mux', {
    ...headers,
    connection: 'Upgrade',
    upgrade: 'websocket',
    'sec-websocket-key': key,
    'sec-websocket-version': '13',
  }).then(result => ({ ...result, accept }))
}

await waitForProtectedRoutes()
assert.equal((await get('/', { 'remote-user': gateway['remote-user'] })).status, 401,
  'Harness must reject an identity without the gateway key')
assert.equal((await get('/', { ...gateway, 'x-dsh-gateway-key': 'invalid' })).status, 401,
  'Harness must reject an invalid gateway key')

let browserHeaders = gateway
let index = await get('/', browserHeaders)
let mode = 'authentication provider'
if (index.status === 401) {
  mode = 'native cookie exchange'
  const exchange = await get('/.dsh-gateway-session', gateway)
  assert.equal(exchange.status, 303, 'The legacy gateway must exchange the verified identity for a browser cookie')
  assert.equal(exchange.headers.location, './', 'The browser must return to the clean index URL')
  const cookie = exchange.headers['set-cookie']?.find(value => value.startsWith('dsh-auth-'))
  assert.ok(cookie && /;\s*Secure(?:;|$)/iu.test(cookie) && /;\s*HttpOnly(?:;|$)/iu.test(cookie),
    'The legacy gateway must issue a Secure, HttpOnly Harness cookie')
  browserHeaders = { ...gateway, cookie: cookie.split(';', 1)[0] }
  index = await get('/', browserHeaders)
}
assert.equal(index.status, 200, 'A signed-in user must be able to load Harness')
assert.match(index.headers['content-type'] ?? '', /^text\/html\b/u, 'The response must be the Harness HTML index')
const socket = await handshake(browserHeaders)
assert.equal(socket.status, 101, 'A signed-in user must be able to connect over WebSocket')
assert.equal(socket.headers['sec-websocket-accept'], socket.accept, 'Harness must complete the WebSocket handshake')
console.log(`Harness gateway smoke passed using ${mode}.`)
