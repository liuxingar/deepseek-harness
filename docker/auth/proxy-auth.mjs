/** Trust an authenticated gateway for a shared, owner-level Harness instance. */
import { timingSafeEqual } from 'node:crypto'

const secretFormat = /^[a-f0-9]{64}$/u
const userFormat = /^[A-Za-z0-9_.@-]{1,128}$/u

export const name = 'docker-gateway-auth'
export const inject = ['connection', 'connection.authentication']

function readHeader(headers, name) {
  return headers instanceof Headers ? headers.get(name) : headers[name]
}

/**
 * Register the verifier for requests authenticated by the gateway.
 * @param ctx - Harness plugin context.
 * @param config - Gateway credential shared with the reverse proxy.
 */
export function apply(ctx, config) {
  const secret = config.readSecret()
  if (typeof secret !== 'string' || !secretFormat.test(secret)) {
    throw new Error('DSH_PROXY_SECRET must be 64 lowercase hexadecimal characters')
  }
  const expected = Buffer.from(secret, 'hex')
  const verified = (headers) => {
    const user = readHeader(headers, 'remote-user')
    const key = readHeader(headers, 'x-dsh-gateway-key')
    return typeof user === 'string' && userFormat.test(user)
      && typeof key === 'string' && secretFormat.test(key)
      && timingSafeEqual(Buffer.from(key, 'hex'), expected)
  }

  const peer = ctx.connection.createPeer({ principal: { kind: 'owner' } })
  ctx.connection.authentication.register({
    authenticate: (request) => verified(request.headers) ? peer : undefined,
  })
}
