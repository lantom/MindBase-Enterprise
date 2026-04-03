const API_KEY = import.meta.env['VITE_API_KEY'] as string ?? 'dev-key'
const API_BASE = import.meta.env['VITE_API_URL'] as string ?? ''

function headers(): HeadersInit {
  return {
    'Content-Type': 'application/json',
    'X-API-Key': API_KEY,
  }
}

export async function getProtocols(): Promise<{ name: string; version: string; description?: string; protocolId: string }[]> {
  const res = await fetch(`${API_BASE}/api/v1/protocols`, { headers: headers() })
  if (!res.ok) throw new Error(`GET /protocols: ${res.status}`)
  return res.json()
}

export async function respondToHitl(ticketId: string, decision: 'approve' | 'reject' | 'modify'): Promise<void> {
  const res = await fetch(`${API_BASE}/api/v1/hitl/${ticketId}`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ action: decision, respondedBy: 'local-admin' }),
  })
  if (!res.ok) throw new Error(`POST /hitl/${ticketId}: ${res.status}`)
}

export async function uploadDocument(file: File, conversationId: string): Promise<{ ok: boolean; message: string }> {
  const form = new FormData()
  form.append('file', file)
  form.append('user_id', 'local-admin')
  form.append('conversation_id', conversationId)

  const res = await fetch(`${API_BASE}/api/v1/documents`, {
    method: 'POST',
    headers: { 'X-API-Key': API_KEY },
    body: form,
  })
  if (!res.ok) return { ok: false, message: `Upload failed: ${res.status}` }
  return { ok: true, message: `${file.name} nahrán.` }
}

export async function startChat(params: {
  message: string
  profile: string
  conversationId: string
  history: Array<{ role: 'user' | 'assistant'; content: string }>
}): Promise<Response> {
  const res = await fetch(`${API_BASE}/api/v1/chat`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify(params),
  })
  if (!res.ok) throw new Error(`POST /chat: ${res.status}`)
  return res
}
