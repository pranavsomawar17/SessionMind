// Acknowledgement is per profile. It never triggers capture or grants browser permissions.
const key = 'privacyAcknowledged'
const local = () => (globalThis.browser ?? globalThis.chrome).storage.local

export async function restorePrivacy(box) {
  const accepted = (await local().get(key))[key] === true
  box.checked = accepted
  box.closest('label').hidden = accepted
}

export async function rememberPrivacy(box) {
  if (!box.checked) throw new Error('Please acknowledge the privacy notice.')
  await local().set({[key]: true})
  box.closest('label').hidden = true
}
