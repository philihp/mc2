import { useLayoutEffect, useRef, useState } from 'react'
import { INK } from './ink.js'
import { useNarrow } from './useNarrow.js'

// The widths of the two panels in a wide window. A narrow window gives each
// panel the full width.
const WIDTH = { left: '70%', right: '50%' }
const GAP = 8

// A control panel that floats on top of the active mission, as a modal
// <dialog>: Dispatch at the left, Settings at the right. The browser dims the
// page under it and closes it with Esc; a click on the dim area closes it too.
// It scrolls by itself. It stays in the page while closed, so that CSS can
// slide it in and out (motion.css); while it slides out it keeps the content
// that it had when it was open.
export function Panel({ side, label, open, onClose, children }) {
  const narrow = useNarrow()
  const ref = useRef(null)
  const [kept, setKept] = useState(null)
  if (open && kept !== children) setKept(children)
  useLayoutEffect(() => {
    const dialog = ref.current
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])
  const other = side === 'left' ? 'right' : 'left'
  return (
    <dialog
      ref={ref}
      aria-label={label}
      className={`panel panel-${side}`}
      // Esc: the address closes the panel, not the browser.
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      // The dialog itself is only hit outside its content: the dim area.
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      style={{
        position: 'fixed',
        margin: 0,
        padding: 0,
        // The browser gives a dialog its own colors, not those of the body.
        background: INK.page,
        color: INK.text,
        top: GAP,
        bottom: GAP,
        [side]: GAP,
        [other]: 'auto',
        width: narrow ? `calc(100% - ${2 * GAP}px)` : WIDTH[side],
        maxWidth: `calc(100% - ${2 * GAP}px)`,
        height: 'auto',
        maxHeight: 'none',
        overflowY: 'auto',
        overscrollBehavior: 'contain',
      }}
    >
      <div style={{ padding: '0 8px 8px' }}>
        <p align={side} style={{ margin: '8px 0 0' }}>
          <a
            href="#/"
            onClick={(e) => {
              e.preventDefault()
              onClose()
            }}
          >
            {side === 'left' ? '<< Close' : 'Close >>'}
          </a>
        </p>
        {open ? children : kept}
      </div>
    </dialog>
  )
}
