// Serve a built editor to the browser tests entirely from disk.
export async function localBuild(page) {
  await page.context().route(/^http:\/\/localhost(?::\d+)?\//, (route) => {
    const { pathname } = new URL(route.request().url())
    return route.fulfill({ path: 'web/dist' + (pathname === '/' ? '/index.html' : pathname) })
  })
}

// These scenarios start from an existing profile. Use the app's normal
// preference migration and reserve a clean first launch for web-saves.
export async function returningVisit(page, url) {
  await page.addInitScript(() => {
    if (window === window.top && !localStorage.getItem('goref-preferences')) {
      localStorage.setItem('goref-web-settings', '{}')
    }
  })
  await page.goto(url)
  await page.waitForSelector('.stage:not([inert])')
}

export async function openExample(page) {
  await page.waitForSelector('.empty')
  await page.locator('#menu0').click()
  await page.getByRole('menuitem', { name: '範例', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Basic', exact: true }).click()
  await page.waitForSelector('.node.image img')
}
