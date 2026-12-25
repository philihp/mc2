// Service worker. Answers messages from the Mission Control site only.
// It never logs RC2 data and never reads or stores cookies or passwords.
import { EVE_CLIENT_ID } from './config.js'
import { handle } from './handler.js'

const allowed = chrome.runtime.getManifest().externally_connectable?.matches ?? []
const CONFIRM_PAGE = chrome.runtime.getURL('confirm.html')

// The tokens of the EVE logins and of Edencom Link. Only this worker reads them.
const storage = {
  get: async (key) => (await chrome.storage.local.get(key))[key],
  set: (key, value) => chrome.storage.local.set({ [key]: value }),
  remove: (key) => chrome.storage.local.remove(key),
}

// Claims that wait for the pilot: request id → { items, origin, resolve, windowId }.
const pending = new Map()

const settle = (request, confirmed) => {
  const entry = pending.get(request)
  if (!entry) return
  pending.delete(request)
  entry.resolve(confirmed)
  if (entry.windowId !== undefined) chrome.windows.remove(entry.windowId).catch(() => {})
}

// Opens the confirmation window of the extension. Resolves true only when the
// pilot clicks Claim there. Closing the window is a cancel.
const confirmIn = (origin) => (items) =>
  new Promise((resolve) => {
    const request = crypto.randomUUID()
    pending.set(request, { items, origin, resolve })
    chrome.windows
      .create({ url: `${CONFIRM_PAGE}#${request}`, type: 'popup', width: 460, height: 560 })
      .then((win) => {
        const entry = pending.get(request)
        if (entry) entry.windowId = win.id
      })
      .catch(() => settle(request, false))
  })

chrome.windows.onRemoved.addListener((windowId) =>
  [...pending.entries()]
    .filter(([, entry]) => entry.windowId === windowId)
    .forEach(([request]) => settle(request, false)),
)

// Messages from the confirmation page of this extension only.
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || !sender.url?.startsWith(CONFIRM_PAGE)) return false
  const entry = pending.get(message?.request)
  if (message?.type === 'get')
    sendResponse(entry ? { items: entry.items, origin: entry.origin } : null)
  if (message?.type === 'answer') {
    settle(message.request, message.confirmed === true)
    sendResponse(true)
  }
  return false
})

chrome.runtime.onMessageExternal.addListener((message, sender, sendResponse) => {
  handle(message, sender, {
    fetch: (...args) => fetch(...args),
    allowed,
    confirm: confirmIn(sender.origin),
    storage,
    authFlow: (url) => chrome.identity.launchWebAuthFlow({ url, interactive: true }),
    redirect: (path) => chrome.identity.getRedirectURL(path),
    eveClientId: EVE_CLIENT_ID,
    now: () => Date.now(),
  }).then(sendResponse)
  return true // the answer comes later
})
