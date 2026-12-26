// Small parts of the page, in the HTML of 1999: the color of a text is an
// attribute of a font element, and a table has a border.
import { useState } from 'react'
import { INK } from './ink.js'

export const Red = ({ children }) => <font color={INK.urgent}>{children}</font>
export const Green = ({ children }) => <font color={INK.ok}>{children}</font>
export const Gray = ({ children }) => <font color={INK.muted}>{children}</font>

// A table with a border, as wide as its column.
export const Grid = ({ children, ...rest }) => (
  <table border="1" cellPadding="4" cellSpacing="0" width="100%" {...rest}>
    {children}
  </table>
)

// A table with no border, for a layout.
export const Layout = ({ children, ...rest }) => (
  <table border="0" cellPadding="0" cellSpacing="0" width="100%" {...rest}>
    {children}
  </table>
)

// A button that copies a text. Its label changes for a moment.
export function CopyButton({ text, label = 'copy' }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(String(typeof text === 'function' ? text() : text))
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      setCopied(false)
    }
  }
  return (
    <button type="button" onClick={copy} aria-label={label} title={label}>
      <span key={copied ? 'copied' : 'copy'} className="flash">
        {copied ? 'copied' : 'copy'}
      </span>
    </button>
  )
}
