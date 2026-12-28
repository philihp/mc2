import { useNarrow } from './useNarrow.js'

// The widths of the two panels in a wide window. A narrow window gives each
// panel the full width.
const WIDTH = { left: '70%', right: '50%' }

// A control panel on top of the active mission: Dispatch comes in from the
// left, Settings from the right. It starts below the header (`top`, in
// pixels). A click on the dim area closes it. The movement is in motion.css,
// by the transition names.
export function Panel({ side, label, top, onClose, children }) {
  const narrow = useNarrow()
  const edge = side === 'left' ? 'borderRight' : 'borderLeft'
  return (
    <>
      <div
        aria-hidden="true"
        onClick={onClose}
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 1,
          background: 'rgb(128 128 128 / 0.5)',
          viewTransitionName: 'panel-dim',
        }}
      />
      <section
        role="dialog"
        aria-label={label}
        style={{
          position: 'absolute',
          top,
          [side]: 0,
          zIndex: 2,
          width: narrow ? '100%' : WIDTH[side],
          minHeight: `calc(100vh - ${top}px)`,
          boxSizing: 'border-box',
          padding: '0 8px 8px',
          background: 'Canvas',
          color: 'CanvasText',
          [edge]: '2px outset',
          viewTransitionName: `panel-${side}`,
        }}
      >
        {children}
      </section>
    </>
  )
}
