import { useState } from 'react'
import { Check, Copy } from 'lucide-react'

export default function CopyButton({ getText }: { getText: () => string }) {
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    await navigator.clipboard.writeText(getText())
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1500)
  }

  return (
    <button type="button" onClick={() => void copy()} title={copied ? 'Copied' : 'Copy'} aria-label="Copy">
      {copied ? <Check size={14} /> : <Copy size={14} />}
    </button>
  )
}
