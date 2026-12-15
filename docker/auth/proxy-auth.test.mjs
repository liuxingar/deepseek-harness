import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { test } from 'node:test'
import { apply } from './proxy-auth.mjs'

const secret = randomBytes(32).toString('hex')
const gatewayHeaders = { 'x-dsh-gateway-key': secret, 'remote-user': 'operator' }

function context({ legacy = false } = {}) {
  const peer = { principal: { kind: 'owner' } }
  const state = { peer }
  const authentication = { register(provider) { state.provider = provider } }
  return {
    state,
    get: () => legacy ? undefined : authentication,
    effect: (register) => register(),
    connection: {
      createPeer(options) {
        assert.deepEqual(options, { principal: { kind: 'owner' } })
        return peer
      },
      authenticatedUrl: (url) => `${url}/?token=current-process-token`,
      authorizeIndex(request, response) {
        state.exchange = request
        response.writeHead(303, { location: './', 'set-cookie': 'dsh-auth-test=value; HttpOnly' })
        response.end()
      },
    },
    webServer: {
      getOrigin: () => 'http://127.0.0.1:3080',
      register(route) { state.route = route },
    },
  }
}

test('only an authenticated gateway can produce an owner Peer', () => {
  const ctx = context()
  apply(ctx, { readSecret: () => secret })
  const admit = (headers) => ctx.state.provider.authenticate({ headers })
  assert.equal(admit(gatewayHeaders), ctx.state.peer)
  assert.equal(admit(new Headers(gatewayHeaders)), ctx.state.peer)
  assert.equal(admit({ 'remote-user': 'operator' }), undefined)
  assert.equal(admit({ 'x-dsh-gateway-key': secret }), undefined)
  assert.equal(admit({ ...gatewayHeaders, 'x-dsh-gateway-key': '0'.repeat(64) }), undefined)
  assert.equal(admit({ ...gatewayHeaders, 'remote-user': ['operator', 'second'] }), undefined)
  assert.equal(admit(new Headers([...Object.entries(gatewayHeaders), ['remote-user', 'second']])), undefined)
  assert.equal(ctx.state.route, undefined)
})

test('invalid deployment secret refuses activation', () => {
  assert.throws(() => apply(context(), { readSecret: () => '' }), /DSH_PROXY_SECRET/)
})

test('legacy exchange issues a Secure native Cookie with a clean redirect', () => {
  const ctx = context({ legacy: true })
  apply(ctx, { readSecret: () => secret })
  const response = {}
  const res = { writeHead(status, headers) { Object.assign(response, { status, headers }) }, end() {} }
  const request = { method: 'GET', headers: { ...gatewayHeaders, host: 'dsh.example.com' } }
  ctx.state.route.handler({ ...request, headers: { host: 'dsh.example.com', 'remote-user': 'operator' } }, res)
  assert.equal(response.status, 401)
  assert.equal(ctx.state.exchange, undefined)
  ctx.state.route.handler({ ...request, method: 'POST' }, res)
  assert.equal(response.status, 405)
  assert.equal(ctx.state.exchange, undefined)
  ctx.state.route.handler(request, res)
  assert.equal(ctx.state.exchange.url, '/?token=current-process-token')
  assert.equal(ctx.state.exchange.headers.host, 'dsh.example.com')
  assert.equal(response.status, 303)
  assert.equal(response.headers.location, './')
  assert.match(response.headers['set-cookie'], /; Secure$/u)
})
