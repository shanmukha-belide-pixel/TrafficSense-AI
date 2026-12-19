import worker from './worker.mjs'
import {statements} from './schema.mjs'

// Initialize on the first database request per isolate. DDL is idempotent
// across isolates. Never keep a request's database handle in a global.
let initialized = false
async function initialize(db) {
  if (initialized) return
  await db.batch(statements.map(sql => db.prepare(sql)))
  initialized = true
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname
    if (!path.startsWith('/api/')) return env.ASSETS.fetch(request)
    if (['/api/city', '/api/weather', '/api/runs'].includes(path)) {
      try {
        await initialize(env.DB)
      } catch {
        return Response.json({error: 'City database unavailable'}, {status: 503})
      }
    }
    return worker.fetch(request, env)
  }
}
