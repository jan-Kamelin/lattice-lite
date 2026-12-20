import { useState, memo } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Check, Copy, RotateCw } from 'lucide-react'

export const Reply = memo(function Reply({
  text,
  author,
  retry,
  busy,
}: {
  text: string
  author?: string
  retry?: () => void
  busy: boolean
}) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      window.prompt('Copy this reply', text)
    }
  }
  return (
    <div className="reply">
      <img src="./mark.svg" alt="" />
      <div className="markdown">
        <div className="author">{author || 'Lattice Lite'}</div>
        <Markdown
          remarkPlugins={[remarkGfm]}
          components={{
            img: ({ alt }) => <span>{alt}</span>,
            a: ({ href, children }) => (
              <a href={href} target="_blank" rel="noreferrer">
                {children}
              </a>
            ),
          }}
        >
          {text}
        </Markdown>
        {!busy && (
          <div className="actions">
            <button
              aria-label={copied ? 'Copied' : 'Copy response'}
              title="Copy response"
              onClick={copy}
            >
              {copied ? <Check /> : <Copy />}
            </button>
            {retry && (
              <button aria-label="Regenerate" title="Regenerate" onClick={retry}>
                <RotateCw />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
})
