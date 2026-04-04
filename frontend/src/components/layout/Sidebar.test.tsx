import { render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import Sidebar from './Sidebar.tsx'

describe('Sidebar', () => {
  it('renders the brand logo text', () => {
    render(<Sidebar conversationId="test" onNewChat={() => {}} onLoadConversation={() => {}} />)
    expect(screen.getByText('MB')).toBeInTheDocument()
  })

  it('renders new chat button', () => {
    render(<Sidebar conversationId="test" onNewChat={() => {}} onLoadConversation={() => {}} />)
    expect(screen.getByText('Nová konverzace')).toBeInTheDocument()
  })
})
