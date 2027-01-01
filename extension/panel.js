// Content script on the Mission Control site. It puts the claim panel of the
// extension into the page when the worker asks for it, and takes it away
// again. The panel is a frame of the extension in a closed shadow root: the
// page can neither read it nor press anything in it.
//
// The frame is in a modal <dialog>, because a claim starts in Dispatch, which
// is a modal <dialog> of the page: only a newer one is above it and not inert.
//
// A classic script with no imports (Chrome does not load a content script as
// a module), so it is copied into the build as it is.
;(() => {
  const PANEL = chrome.runtime.getURL('confirm.html')
  const SLIDE_MS = 300
  const LOAD_MS = 1000
  const panels = new Map()

  // The same slide as the panels of the site (src/ui/motion.css), from the top.
  const sheet = new CSSStyleSheet()
  sheet.replaceSync(`
    dialog {
      position: fixed;
      inset: 8px 0 auto;
      margin: 0 auto;
      padding: 0;
      border: 1px solid #444;
      width: min(440px, 100vw - 18px);
      max-width: none;
      max-height: none;
      overflow: hidden;
      background: #303030;
      box-shadow: 0 8px 24px rgb(0 0 0 / 0.5);
      translate: 0 calc(-100% - 40px);
      transition:
        translate ${SLIDE_MS}ms ease-out,
        overlay ${SLIDE_MS}ms allow-discrete,
        display ${SLIDE_MS}ms allow-discrete;
    }
    dialog.in[open] { translate: 0 0; }
    dialog:not([open]) { pointer-events: none; }
    dialog::backdrop {
      background-color: transparent;
      transition:
        background-color ${SLIDE_MS}ms,
        overlay ${SLIDE_MS}ms allow-discrete,
        display ${SLIDE_MS}ms allow-discrete;
    }
    dialog.in[open]::backdrop { background-color: rgb(0 0 0 / 0.1); }
    iframe {
      display: block;
      width: 100%;
      height: 240px;
      max-height: calc(100vh - 18px);
      border: 0;
      color-scheme: dark;
    }
    @media (prefers-reduced-motion: reduce) {
      dialog, dialog::backdrop { transition: none; }
    }
  `)

  // Close slides the panel out. Without its frame the worker cancels a claim
  // that has no answer.
  const leave = (request) => () => {
    const host = panels.get(request)?.host
    panels.delete(request)
    setTimeout(() => host?.remove(), SLIDE_MS)
  }

  const show = ({ request }) => {
    if (panels.has(request)) return
    const host = document.createElement('div')
    const dialog = document.createElement('dialog')
    const frame = document.createElement('iframe')
    frame.src = `${PANEL}#${request}`
    frame.title = 'Claim tasks in RC2'
    dialog.append(frame)
    dialog.addEventListener('close', leave(request))
    // The dialog is hit only outside its frame: the dim area.
    dialog.addEventListener('click', () => dialog.close())
    const root = host.attachShadow({ mode: 'closed' })
    root.adoptedStyleSheets = [sheet]
    root.append(dialog)
    document.documentElement.append(host)
    panels.set(request, { host, dialog, frame })
    dialog.showModal()
    // The first height brings the panel in, when its list is complete. Do not
    // wait for it for ever: an unseen modal dialog would block the page.
    setTimeout(() => dialog.classList.add('in'), LOAD_MS)
  }

  const resize = ({ request, height }) => {
    const panel = panels.get(request)
    if (!panel || !Number.isFinite(height)) return
    panel.frame.style.height = `${Math.ceil(height)}px`
    panel.dialog.classList.add('in')
  }

  const hide = ({ request }) => panels.get(request)?.dialog.close()

  const act = { 'panel-show': show, 'panel-resize': resize, 'panel-hide': hide }

  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (sender.id !== chrome.runtime.id || !Object.hasOwn(act, message?.type)) return false
    act[message.type](message)
    reply(true)
    return false
  })
})()
