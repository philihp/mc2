// The confirmation window of a claim. It belongs to the extension, so the site
// cannot press Claim for the pilot. RC2 text goes in as text, never as HTML.
const request = location.hash.slice(1)
const $ = (id) => document.getElementById(id)

const answer = (confirmed) =>
  chrome.runtime.sendMessage({ type: 'answer', request, confirmed }).finally(() => window.close())

const cell = (tag, text) => {
  const node = document.createElement(tag)
  node.textContent = text
  return node
}

const row = (item) => {
  const tr = document.createElement('tr')
  tr.append(
    cell('th', item.name),
    cell('td', [item.type, item.region].filter(Boolean).join(' · ')),
  )
  return tr
}

chrome.runtime.sendMessage({ type: 'get', request }).then((entry) => {
  if (!entry) {
    $('gone').hidden = false
    $('claim').hidden = true
    return
  }
  const count = entry.items.length
  const label = `Claim ${count} ${count === 1 ? 'task' : 'tasks'}`
  $('origin').textContent = new URL(entry.origin).host
  $('title').textContent = `${label} in RC2`
  $('claim').textContent = label
  $('items').append(...entry.items.map(row))
  $('claim').disabled = false
})

$('claim').addEventListener('click', () => answer(true))
$('cancel').addEventListener('click', () => answer(false))
