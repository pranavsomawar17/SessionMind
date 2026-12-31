// Keep the microphone and display picker in a visible, user-controlled page.
const url = browser.runtime.getURL('record.html')
browser.action.onClicked.addListener(async source => {
  const {session} = await browser.storage.session.get('session')
  if (!session && /^https?:/.test(source.url || '')) {
    await browser.storage.session.set({sourceTab: {id: source.id, title: source.title}})
  } else if (!session && source.url !== url) {
    await browser.storage.session.remove('sourceTab')
  }
  const {recorderTab} = await browser.storage.session.get('recorderTab')
  if (recorderTab !== undefined) {
    try {
      const tab = await browser.tabs.get(recorderTab)
      if (tab.url === url) {
        await browser.tabs.update(recorderTab, {active: true})
        await browser.windows.update(tab.windowId, {focused: true})
        return
      }
    } catch { /* The recorder tab closed. */ }
  }
  await browser.tabs.create({url})
})

async function clear(tabId) {
  const {recorderTab} = await browser.storage.session.get('recorderTab')
  if (recorderTab !== tabId) return
  await browser.storage.session.remove(['session', 'recorderTab'])
  await browser.action.setBadgeText({text: ''})
  await browser.action.setPopup({popup: ''})
}
browser.tabs.onRemoved.addListener(clear)
browser.tabs.onUpdated.addListener((id, change) => {
  if (change.status === 'loading') clear(id)
})
browser.commands.onCommand.addListener(async command => {
  if (command !== 'snapshot') return
  const {session} = await browser.storage.session.get('session')
  if (session?.phase === 'recording' && session.screenshots) {
    await browser.runtime.sendMessage({target: 'recorder', type: 'snapshot'}).catch(() => {})
  }
})

browser.runtime.onMessage.addListener(message => {
  if (message.type !== 'deleted') return
  return browser.storage.session.get('session').then(({session}) => {
    if (message.id === session?.id) return browser.storage.session.remove('session')
  })
})

// Explain audio source selection and link to provider setup on first install.
browser.runtime.onInstalled.addListener(({reason}) => {
  if (reason === 'install') browser.tabs.create({url})
})
