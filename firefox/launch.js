async function clear(tabId) {
  const {recorderTab} = await browser.storage.session.get('recorderTab')
  if (recorderTab !== tabId) return
  await browser.storage.session.remove(['session', 'recorderTab'])
  await browser.action.setBadgeText({text: ''})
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

browser.runtime.onMessage.addListener((message, sender) => {
  if (!sender.url?.startsWith(browser.runtime.getURL(''))) return
  if (message.type !== 'deleted') return
  return browser.storage.session.get('session').then(({session}) => {
    if (message.id === session?.id) return browser.storage.session.remove(['session', 'recorderTab'])
  })
})
