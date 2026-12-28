import {handle} from './engine.js'

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message.target !== 'recorder') return
  handle(message).then(() => respond({ok: true}), error => respond({error: error.message}))
  return true
})
