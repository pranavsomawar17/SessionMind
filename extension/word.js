import {zipSync, strToU8} from './vendor/fflate.js'

const xml = text => text.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

// Minimal Office Open XML package. All model and transcript text is literal.
export function wordDocument(title, sections) {
  function paragraph(text, size) {
    const style = size ? '<w:rPr><w:b/><w:sz w:val="' + size + '"/></w:rPr>' : ''
    return '<w:p><w:r>' + style + '<w:t>' + xml(text) + '</w:t></w:r></w:p>'
  }
  const body = paragraph(title, 36) + sections.map(([heading, rows]) =>
    paragraph(heading, 26) + rows.map(row => paragraph(row)).join('')).join('')
  return zipSync({
    '[Content_Types].xml': strToU8('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'),
    '_rels/.rels': strToU8('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'),
    'word/document.xml': strToU8('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + body + '</w:body></w:document>')
  })
}
