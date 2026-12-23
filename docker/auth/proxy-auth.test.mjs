import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { test } from 'node:test'
import { apply, inject } from './proxy-auth.mjs'

const secret = randomBytes(32).toString('hex')
const gatewayHeaders = { 'x-dsh-gateway-key': secret, 'remote-user': 'operator' }

test('injects the current Connection authentication service', () => {
  assert.deepEqual(inject, ['connection', 'connection:authentication'])
})

function context() {
  const peer = { principal: { kind: 'owner' } }
  const state = { peer }
  const authentication = { register(provider) { state.provider = provider } }
  return {
    state,
    connection: {
      authentication,
      createPeer(options) {
        assert.deepEqual(options, { principal: { kind: 'owner' } })
        return peer
      },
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
})

test('invalid deployment secret refuses activation', () => {
  assert.throws(() => apply(context(), { readSecret: () => '' }), /DSH_PROXY_SECRET/)
})
