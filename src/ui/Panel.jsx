import { useLayoutEffect, useRef } from 'react'
import { useNarrow } from './useNarrow.js'

// The widths of the two panels in a wide window. A narrow window gives each
// panel the full width.
const WIDTH = { left: '70%', right: '50%' }
const GAP = 8

// A control panel that floats on top of the active mission, as a modal
// <dialog>: Dispatch at the left, Settings at the right. The browser dims the
// page under it and closes it with Esc; a click on the dim area closes it too.
// It scrolls by itself. The movement is in motion.css.
export function Panel({ side, label, onClose, children }) {
  const narrow = useNarrow()
  const ref = useRef(null)
  // Open before the transition takes its picture of the new screen.
  useLayoutEffect(() => {
    const dialog = ref.current
    if (!dialog.open) dialog.showModal()
    return () => {
      if (dialog.open) dialog.close()
    }
  }, [])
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
        viewTransitionName: `panel-${side}`,
      }}
    >
      <div style={{ padding: '0 8px 8px' }}>{children}</div>
    </dialog>
  )
}
