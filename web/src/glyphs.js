// CSS masks survive label changes and leave accessible names intact.
const glyphs = [
  [/sail|canvas|furl|reef|jib/i, 'M12 2v16H3l9-14M15 7l6 11h-6zM2 21h20'],
  [/weather|wind|gale|storm|breeze/i, 'M2 8h12a3 3 0 1 0-3-3M2 12h17a3 3 0 1 1-3 3M2 16h7a3 3 0 1 1-3 3'],
  [/ship$|aboard|model|length/i, 'M3 13l9-4 9 4-4 7H7zM7 11V6h10v5M12 3v17'],
  [
    /walk|leave|jump|crouch|stand/i,
    'M14 3a1.6 1.6 0 1 1-3 0 1.6 1.6 0 1 1 3 0M5 12l6-5 4 4 5 1M12 7l-2 7 5 3 1 5M10 14l-5 7',
  ],
  [
    /stuck|rescue/i,
    'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M5 5l4 4m6 6 4 4M5 19l4-4m6-6 4-4',
  ],
  [/mute|sound|bell/i, 'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q6 7 0 14'],
  [/filter|light|day/i, 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 3v18m3-16v14m3-12v10'],
  [/controls|show|hide|view/i, 'M2 12Q12-2 22 12 12 26 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0'],
  [/photo|save|capture/i, 'M2 7h5l2-3h6l2 3h5v13H2zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0'],
  [/close|cancel|return/i, 'M5 5l14 14M19 5L5 19'],
  [/fire|gun|broadside/i, 'M12 2v5m0 10v5M2 12h5m10 0h5M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0'],
  [/./, 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M16 7l-3 7-6 3 3-7z'],
]
function mark(b) {
  const label = b.textContent.trim()
  if (!label || b.dataset.glyph || b.querySelector('svg, img')) return
  const path = glyphs.find(([re]) => re.test(label.startsWith('Walk') ? 'walk' : label))[1]
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    path +
    '"/></svg>'
  b.style.setProperty('--glyph', 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")')
  b.dataset.glyph = 'true'
  if (b.closest('#tabs')) b.title = label
}
document.querySelectorAll('button').forEach(mark)
new MutationObserver((changes) => {
  for (const change of changes) {
    if (change.target.nodeName === 'BUTTON') {
      if (change.target.closest('#tabs')) change.target.title = change.target.textContent
      mark(change.target)
    }
    for (const el of change.addedNodes)
      if (el.nodeType === 1) {
        if (el.nodeName === 'BUTTON') mark(el)
        el.querySelectorAll('button').forEach(mark)
      }
  }
}).observe(document.body, { subtree: true, childList: true })
