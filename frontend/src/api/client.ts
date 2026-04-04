const API_KEY = import.meta.env['VITE_API_KEY'] as string ?? 'dev-mindbase-key'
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

export interface DocumentDetail {
  id: string
  title: string
  content: string
  chunkIndex: number
  sourceType: string
  metadata: Record<string, unknown>
}

export async function getDocument(id: string): Promise<DocumentDetail> {
  const res = await fetch(`${API_BASE}/api/v1/documents/${encodeURIComponent(id)}`, {
    headers: headers(),
  })
  if (!res.ok) throw new Error(`GET /documents/${id}: ${res.status}`)
  return res.json()
}

export interface ConversationSummary {
  id: string
  title: string
  lastMessage: string
  createdAt: string
  updatedAt: string
}

export async function listConversations(): Promise<ConversationSummary[]> {
  const res = await fetch(`${API_BASE}/api/v1/conversations`, { headers: headers() })
  if (!res.ok) throw new Error(`GET /conversations: ${res.status}`)
  return res.json()
}

export async function createConversation(id: string, title: string): Promise<void> {
  const res = await fetch(`${API_BASE}/api/v1/conversations`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ id, title }),
  })
  if (!res.ok) throw new Error(`POST /conversations: ${res.status}`)
}

export async function appendConversationMessage(conversationId: string, role: 'user' | 'assistant', content: string): Promise<void> {
  const res = await fetch(`${API_BASE}/api/v1/conversations/${encodeURIComponent(conversationId)}/messages`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ role, content }),
  })
  if (!res.ok) throw new Error(`POST /conversations/${conversationId}/messages: ${res.status}`)
}

export async function getConversationMessages(conversationId: string): Promise<Array<{ role: string; content: string; createdAt: string }>> {
  const res = await fetch(`${API_BASE}/api/v1/conversations/${encodeURIComponent(conversationId)}/messages`, {
    headers: headers(),
  })
  if (!res.ok) throw new Error(`GET /conversations/${conversationId}/messages: ${res.status}`)
  return res.json()
}

export async function generateTitle(message: string): Promise<string> {
  try {
    const res = await fetch(`${API_BASE}/api/v1/chat/generate-title`, {
      method: 'POST',
      headers: { ...headers(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ message }),
    })
    if (!res.ok) return message.slice(0, 40)
    const data = await res.json() as { title: string }
    return data.title || message.slice(0, 40)
  } catch {
    return message.slice(0, 40)
  }
}

export async function updateConversationTitle(conversationId: string, title: string): Promise<void> {
  await fetch(`${API_BASE}/api/v1/conversations/${encodeURIComponent(conversationId)}`, {
    method: 'PATCH',
    headers: { ...headers(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ title }),
  })
}

export async function deleteConversation(conversationId: string): Promise<void> {
  const res = await fetch(`${API_BASE}/api/v1/conversations/${encodeURIComponent(conversationId)}`, {
    method: 'DELETE',
    headers: { 'X-API-Key': API_KEY },
  })
  if (!res.ok) throw new Error(`DELETE /conversations/${conversationId}: ${res.status}`)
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
