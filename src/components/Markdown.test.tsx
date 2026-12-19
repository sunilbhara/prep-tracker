import { render, screen } from '@testing-library/react'
import { Markdown } from './Markdown'

describe('Markdown', () => {
  it('previews headings, lists, code and links, and keeps HTML as text', () => {
    const { container } = render(<Markdown text={'# Head\n- **one** [doc](https://x.dev)\n```js\nconst a = 1\n```\n<img src=x>'} />)
    expect(screen.getByText('Head')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'doc' })).toHaveAttribute('href', 'https://x.dev')
    expect(screen.getByRole('button', { name: 'Copy code' })).toBeInTheDocument()
    expect(container.querySelector('img')).toBeNull()
  })
})
