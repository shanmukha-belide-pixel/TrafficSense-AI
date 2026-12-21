const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null
const customBase = (typeof globalThis !== 'undefined' && globalThis.TS_PYTHON_API) || params?.get('python') || ''

export const pythonState = {
 checked: false,
 available: false,
 version: '',
 runtime: 'browser',
 base: String(customBase).replace(/\/$/, ''),
 endpoints: []
}

const listeners = new Set()
export const onPythonState = fn => {
 listeners.add(fn)
 return () => listeners.delete(fn)
}

function notify() {
 for (const fn of listeners) fn(pythonState)
}

function canAutoProbe() {
 if (pythonState.base) return true
 if (typeof fetch !== 'function' || typeof location === 'undefined') return false
 if (!location.hostname || location.protocol === 'file:' || location.hostname.endsWith('.github.io')) return false
 return /^https?:$/.test(location.protocol)
}

export async function probePythonBackend(force = false) {
 if (pythonState.checked && !force) return pythonState.available
 if (!canAutoProbe()) {
  pythonState.checked = true
  return false
 }
 pythonState.checked = true
 const ctrl = typeof AbortController === 'function' ? new AbortController() : null
 const timer = ctrl ? setTimeout(() => ctrl.abort(), 900) : null
 try {
  const res = await fetch((pythonState.base || '') + '/api/health', {
   signal: ctrl?.signal,
   headers: { Accept: 'application/json' }
  })
  if (!res.ok) return false
  const data = await res.json()
  if (data?.runtime === 'python') {
   Object.assign(pythonState, {
    available: true,
    version: data.version || '',
    runtime: 'python',
    endpoints: data.endpoints || []
   })
   notify()
   return true
  }
 } catch {} finally {
  if (timer) clearTimeout(timer)
 }
 return false
}

export async function callPythonAI(op, payload) {
 if (!pythonState.available || typeof fetch !== 'function') return null
 try {
  const res = await fetch((pythonState.base || '') + '/api/ai/' + encodeURIComponent(op), {
   method: 'POST',
   headers: { 'Content-Type': 'application/json' },
   body: JSON.stringify(payload)
  })
  if (!res.ok) return null
  const data = await res.json()
  return data?.ok ? data : null
 } catch {
  return null
 }
}
