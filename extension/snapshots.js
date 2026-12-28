// Compare small RGB previews, ignoring compression noise. A substantial
// localized change (e.g. a revised line of text) should keep a new slide.
export function fingerprint(canvas) {
  const preview = document.createElement('canvas')
  preview.width = 192
  preview.height = 108
  const ctx = preview.getContext('2d')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(canvas, 0, 0, preview.width, preview.height)
  return ctx.getImageData(0, 0, preview.width, preview.height).data
}

export function difference(a, b) {
  let changed = 0
  for (let i = 0; i < a.length; i += 4) {
    if (Math.abs(a[i] - b[i]) + Math.abs(a[i+1] - b[i+1]) + Math.abs(a[i+2] - b[i+2]) > 42) changed++
  }
  return changed * 4 / a.length
}

export function isDuplicate(saved, pixels, text = '') {
  const normalize = value => value.toLowerCase().replace(/\s+/g, ' ').trim()
  const words = normalize(text)
  return saved.some(item => {
    const delta = difference(pixels, item.pixels)
    if (delta <= 0.0005) return true
    // With OCR, tolerate a moving cursor or speaker tile only when the
    // extracted content is also unchanged. Empty OCR is never a match.
    return delta < 0.035 && words.length >= 24 && normalize(item.text) === words
  })
}
