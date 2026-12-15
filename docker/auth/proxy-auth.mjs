/** Trust an authenticated gateway for a shared, owner-level Harness instance. */
import { timingSafeEqual } from 'node:crypto'

const secretFormat = /^[a-f0-9]{64}$/u
const userFormat = /^[A-Za-z0-9_.@-]{1,128}$/u
const exchangePath = '/.dsh-gateway-session'

export const name = 'docker-gateway-auth'
export const inject = ['connection', 'webServer']

function readHeader(headers, name) {
  return headers instanceof Headers ? headers.get(name) : headers[name]
}

/**
 * Register the gateway verifier, or mount the native Cookie exchange on releases
 * where Connection still owns browser authentication.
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

  const authentication = ctx.get('connection.authentication')
  if (authentication !== undefined) {
    const peer = ctx.connection.createPeer({ principal: { kind: 'owner' } })
    authentication.register({
      authenticate: (request) => verified(request.headers) ? peer : undefined,
    })
    return
  }

  if (typeof ctx.connection.authenticatedUrl !== 'function' || typeof ctx.connection.authorizeIndex !== 'function') {
    throw new Error('This Harness release does not expose an authentication Provider or the legacy browser exchange')
  }

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: exchangePath,
    handler(request, response) {
      if (!verified(request.headers)) {
        response.writeHead(401, { 'cache-control': 'no-store' })
        response.end()
        return
      }
      if (request.method !== 'GET') {
        response.writeHead(405, { allow: 'GET', 'cache-control': 'no-store' })
        response.end()
        return
      }

      const launch = new URL(ctx.connection.authenticatedUrl(ctx.webServer.getOrigin()))
      ctx.connection.authorizeIndex({
        url: launch.pathname + launch.search,
        method: 'GET',
        headers: request.headers,
        socket: request.socket,
      }, {
        writeHead(status, headers) {
          // The public hop uses HTTPS even though the private Docker hop uses HTTP.
          const cookie = headers['set-cookie']
          const secureCookie = (value) => /;\s*Secure(?:;|$)/iu.test(value) ? value : `${value}; Secure`
          if (typeof cookie === 'string') headers = { ...headers, 'set-cookie': secureCookie(cookie) }
          if (Array.isArray(cookie)) headers = { ...headers, 'set-cookie': cookie.map(secureCookie) }
          response.writeHead(status, headers)
        },
        end: (...args) => response.end(...args),
      })
    },
  }), 'docker-gateway-auth: legacy browser session')
}
