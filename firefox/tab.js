// Use the toolbar gesture's activeTab grant. Never silently follow focus to another tab.
export async function selectedFrame(source, tabs = browser.tabs) {
  async function check() {
    const tab = await tabs.get(source.id)
    if (!tab.active || tab.windowId !== source.windowId || tab.url !== source.url) {
      throw new Error('Return to the selected meeting tab to take screenshots.')
    }
  }
  await check()
  const uri = await tabs.captureVisibleTab(source.windowId, {format: 'png'})
  await check()
  const image = new Image()
  image.src = uri
  await image.decode()
  return image
}

export async function useTab(id, resources) {
  const tab = await browser.tabs.get(id)
  if (!/^https?:/.test(tab.url || '')) throw new Error('Click SessionMind again on the meeting tab.')
  await browser.tabs.update(id, {active: true})
  let navigated = false
  const changed = (tabId, change) => {
    if (tabId === id && change.status === 'loading') navigated = true
  }
  browser.tabs.onUpdated.addListener(changed)
  resources.push(() => browser.tabs.onUpdated.removeListener(changed))
  return async () => {
    if (navigated) throw new Error('Tab navigation stopped screenshots. Start a new meeting to share this page.')
    return selectedFrame(tab)
  }
}
