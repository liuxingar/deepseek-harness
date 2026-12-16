import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { createInterface } from 'node:readline'

const phase = process.argv[2]
assert.ok(phase === 'login' || phase === 'restore')
const cookie = 'dsh_browser_smoke=authenticated'
const server = createServer((request, response) => {
  if (phase === 'login') {
    response.setHeader('set-cookie', `${cookie}; Max-Age=3600; HttpOnly; Path=/`)
  }
  const signedIn = request.headers.cookie?.split('; ').includes(cookie)
  response.setHeader('content-type', 'text/html')
  response.end(phase === 'login' || signedIn ? '<h1>Browser session verified</h1>' : '<h1>Login required</h1>')
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')

const configuration = readFileSync('/app/docker/browser/cordis.patch.yml', 'utf8')
const args = [...configuration.matchAll(/^ {10}- (.+)$/gmu)].map(match => match[1])
assert.ok(args.includes('/data/browser-profile'), 'Use the deployed browser profile')
const child = spawn(process.execPath, args, { stdio: ['pipe', 'pipe', 'inherit'] })
const exited = once(child, 'exit')
const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]()
let id = 0

async function call(method, params = {}) {
  const requestId = ++id
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: requestId, method, params }) + '\n')
  for (;;) {
    const { done, value } = await lines.next()
    assert.ok(!done, `MCP closed during ${method}`)
    const message = JSON.parse(value)
    if (message.id !== requestId) continue
    assert.ok(!message.error, JSON.stringify(message.error))
    return message.result
  }
}

try {
  await call('initialize', {
    protocolVersion: '2025-11-25',
    capabilities: {},
    clientInfo: { name: 'harness-browser-smoke', version: '1.0.0' },
  })
  child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n')
  const { tools } = await call('tools/list')
  assert.ok(tools.some(tool => tool.name === 'browser_navigate'))
  const result = await call('tools/call', {
    name: 'browser_navigate',
    arguments: { url: `http://127.0.0.1:${server.address().port}/` },
  })
  assert.ok(!result.isError, JSON.stringify(result))
  assert.match(JSON.stringify(result.content), /Browser session verified/u)
  await call('tools/call', { name: 'browser_close', arguments: {} })
  console.log(`Browser profile smoke passed (${phase}).`)
} finally {
  child.stdin.end()
  await exited
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
}
