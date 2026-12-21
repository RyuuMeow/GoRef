// Serve a built editor to the browser tests entirely from disk.
export async function localBuild(page) {
  await page.context().route(/^http:\/\/localhost(?::\d+)?\//, (route) => {
    const { pathname } = new URL(route.request().url())
    return route.fulfill({ path: 'web/dist' + (pathname === '/' ? '/index.html' : pathname) })
  })
}

// Start scenarios that need an empty board as a returning visitor.
export async function returningVisit(page) {
  await page.waitForSelector('.stage:not([inert])')
  if (await page.locator('.node.model').count()) {
    await page.reload()
    await page.waitForSelector('.stage:not([inert])')
  }
}
export async function openExample(page) {
  await returningVisit(page)
  await page.waitForSelector('.empty')
  await page.locator('#menu0').click()
  await page.getByRole('menuitem', { name: '範例', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Basic', exact: true }).click()
  await page.waitForSelector('.node.image img')
}
