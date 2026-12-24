import { useRef, type ReactNode } from 'react'
import CopyButton from './CopyButton'

export default function CodeBlock({ children }: { children?: ReactNode }) {
  const ref = useRef<HTMLPreElement>(null)

  return (
    <div className="code-block">
      <pre ref={ref}>{children}</pre>
      <CopyButton getText={() => ref.current?.textContent?.replace(/\n$/, '') ?? ''} />
    </div>
  )
}
