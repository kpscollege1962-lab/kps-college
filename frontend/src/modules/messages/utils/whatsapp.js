// Opens WhatsApp with the number and the text filled in; the person presses Send there.
//   web  WhatsApp Web in the browser (the phone is linked once with the code)
//   app  the WhatsApp program installed on the computer
// On a phone it is always the phone's own WhatsApp.
export const WAYS = [
  ['web', 'WhatsApp Web (browser)'],
  ['app', 'WhatsApp program on this computer'],
]
const KEY = 'messages.whatsappWay'
export const onPhone = () => /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)
export const savedWay = () => { try { return localStorage.getItem(KEY) === 'app' ? 'app' : 'web' } catch { return 'web' } }
export const saveWay = (way) => { try { localStorage.setItem(KEY, way) } catch { /* private mode */ } }

// Must run directly in the click, else the browser blocks the new window. false = it was blocked.
export const openWhatsApp = (to, text, way) => {
  const t = encodeURIComponent(text)
  if (onPhone()) return Boolean(window.open(`https://wa.me/${to}?text=${t}`, '_blank'))
  if (way === 'app') {
    const a = document.createElement('a')
    a.href = `whatsapp://send?phone=${to}&text=${t}`
    document.body.appendChild(a)
    a.click()
    a.remove()
    return true
  }
  // the same window again and again, not a new tab for every parent
  return Boolean(window.open(`https://web.whatsapp.com/send?phone=${to}&text=${t}`, 'kps-whatsapp'))
}
