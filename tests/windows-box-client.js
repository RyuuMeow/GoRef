// Loaded only by the isolated Windows Box fixture. Exercise the editor through
// its normal commands without requiring a remote debugger on the test runner.
const child = window.__TAURI_INTERNALS__.metadata.currentWindow.label.startsWith('sheet-')
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const find = (selector) => document.querySelector(selector)
const count = (selector) => document.querySelectorAll(selector).length
async function until(predicate) {
  for (let i = 0; i < 400; i++) {
    if (predicate()) return
    await wait(80)
  }
  throw Error('Linked window did not reach expected state')
}
const key = (key, shiftKey = false) =>
  window.dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey: true, shiftKey, bubbles: true }))
const cards = '.node.palette[data-parent="linked-fixture"]'
const ready = () => find('.stage:not([inert])')
async function duplicate(n) {
  key('a')
  await until(() => count(cards + '.selected') === n)
  key('d')
  await until(() => count(cards) === 2 * n)
  key('s')
}
async function exercise() {
  if (child) {
    await until(() => ready() && count(cards) === 1 && find('.caption'))
    await duplicate(1)
    await until(() => ready() && !find('.caption b'))
    // Let the host inspect the first save before docking.
    await wait(1200)
    key('m', true)
  } else {
    await until(() => ready() && find('[data-item="linked-fixture"]'))
    if (find('.toolSetup')) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    const storageKey = 'goref-preferences'
    const value = JSON.stringify({ tabs: true, boxOpen: 'tab', autoUpdate: false, language: 'en' })
    localStorage.setItem(storageKey, value)
    window.dispatchEvent(new StorageEvent('storage', { key: storageKey, newValue: value }))
    await wait(180)
    find('[data-item="linked-fixture"]').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    await until(() => find('[data-box-tab]') && count(cards) === 1)
    key('m', true)
    await until(() => ready() && !find('[data-box-tab]') && find('[data-item="linked-fixture"]'))
    await until(
      () =>
        ready() &&
        count('.projectTab') === 2 &&
        find('[data-box-tab][aria-selected="true"]') &&
        count(cards) === 2,
    )
    await duplicate(2)
  }
}
void exercise()
