// Migrate browser-only preferences once. The web build uses the actual
// desktop editor, including its localization, theme and persisted options.
let firstVisit = false
try {
  if (!localStorage.getItem('goref-preferences')) {
    const legacy = localStorage.getItem('goref-web-settings')
    firstVisit = !legacy
    if (firstVisit && !localStorage.getItem('goref-tool-guide') && !location.hash.startsWith('#board='))
      localStorage.setItem('goref-tool-guide', 'pending')
    const previous = JSON.parse(legacy || '{}') || {}
    localStorage.setItem(
      'goref-preferences',
      JSON.stringify({
        theme: 'dark',
        accent: 'mint',
        ...previous,
        language: 'zh-TW',
        snapObjects: localStorage.getItem('goref-snap') === 'true',
      }),
    )
    if (localStorage.getItem('goref-grid') === 'false') localStorage.setItem('grid', 'false')
    localStorage.setItem('goref-object-names', previous.names ? 'on' : 'off')
  }
} catch {}
export { firstVisit }
