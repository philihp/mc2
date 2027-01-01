// Content script on the Mission Control site. It puts the claim panel of the
// extension into the page, in the top right, when the worker asks for it, and
// takes it away again. The panel is a frame of the extension in a closed
// shadow root: the page can neither read it nor press anything in it.
//
// A classic script with no imports (Chrome does not load a content script as
// a module), so it is copied into the build as it is.
;(() => {
  const PANEL = chrome.runtime.getURL('confirm.html')
  const GAP = 16
  const WIDTH = 380
  const panels = new Map()

  const important = (node, styles) =>
    Object.entries(styles).forEach(([key, value]) =>
      node.style.setProperty(key, value, 'important'),
    )

  const fit = (frame, height) =>
    important(frame, { height: `min(${Math.ceil(height)}px, calc(100vh - ${2 * GAP}px))` })

  const show = ({ request }) => {
    if (panels.has(request)) return
    const host = document.createElement('div')
    important(host, {
      all: 'initial',
      position: 'fixed',
      top: `${GAP}px`,
      right: `${GAP}px`,
      'z-index': '2147483647',
      width: `min(${WIDTH}px, calc(100vw - ${2 * GAP}px))`,
    })
    const frame = document.createElement('iframe')
    frame.src = `${PANEL}#${request}`
    frame.title = 'Claim tasks in RC2'
    important(frame, {
      display: 'block',
      width: '100%',
      border: '2px outset ButtonBorder',
      'color-scheme': 'light dark',
      background: 'Canvas',
    })
    fit(frame, 240)
    host.attachShadow({ mode: 'closed' }).append(frame)
    document.documentElement.append(host)
    panels.set(request, { host, frame })
  }

  const resize = ({ request, height }) => {
    const panel = panels.get(request)
    if (panel && Number.isFinite(height)) fit(panel.frame, height)
  }

  const hide = ({ request }) => {
    panels.get(request)?.host.remove()
    panels.delete(request)
  }

  const act = { 'panel-show': show, 'panel-resize': resize, 'panel-hide': hide }

  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (sender.id !== chrome.runtime.id || !(message?.type in act)) return false
    act[message.type](message)
    reply(true)
    return false
  })
})()
