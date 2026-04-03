import { render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import Message from './Message.tsx'

describe('Message', () => {
  it('renders user message in a user bubble', () => {
    const msg = { id: '1', role: 'user' as const, content: 'Ahoj!', timestamp: Date.now() }
    const { container } = render(<Message message={msg} />)
    expect(screen.getByText('Ahoj!')).toBeInTheDocument()
    expect(container.querySelector('.message-row.user')).not.toBeNull()
  })

  it('renders assistant message in an assistant bubble', () => {
    const msg = { id: '2', role: 'assistant' as const, content: 'Dobrý den!', timestamp: Date.now() }
    const { container } = render(<Message message={msg} />)
    expect(container.querySelector('.message-row.assistant')).not.toBeNull()
  })
})
