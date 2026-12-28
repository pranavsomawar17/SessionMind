import {zipSync, strToU8} from './vendor/fflate.js'
import {elapsed} from './report.js'

const w = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const drawing = 'http://schemas.openxmlformats.org/drawingml/2006'
const wordType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.'
const xml = value => String(value ?? '').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '')
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const date = value => value ? new Date(value).toLocaleString('en-GB', {
  day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
}) : '—'

function run(value, size = 21, props = '') {
  return '<w:r><w:rPr>' + props + '<w:sz w:val="' + size + '"/></w:rPr><w:t xml:space="preserve">' + xml(value) + '</w:t></w:r>'
}
const bold = '<w:b/>'
const grey = '<w:color w:val="555555"/>'
const keep = '<w:keepNext/>'
const para = (runs, props = '') => '<w:p><w:pPr>' + props + '</w:pPr>' + runs + '</w:p>'
const heading = title => para(run(title, 32), '<w:pStyle w:val="Heading1"/>')
const note = text => para(run(text, 21, '<w:i/>' + grey))
const bullets = (items, empty = 'None recorded.') => items?.length ? items.map(item =>
  para(run(item), '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>')).join('') : note(empty)

function table(headers, widths, rows) {
  const sizes = widths.map(cm => Math.round(cm * 567))
  const borders = ['top', 'bottom', 'left', 'right', 'insideH', 'insideV'].map(side =>
    '<w:' + side + ' w:val="single" w:sz="4" w:color="333333"/>').join('')
  const grid = sizes.map(n => '<w:gridCol w:w="' + n + '"/>').join('')
  const body = [headers, ...rows].map((row, i) => {
    const cells = row.map((text, j) => {
      const fill = i ? '' : '<w:shd w:fill="E8EDF5"/>'
      return '<w:tc><w:tcPr><w:tcW w:type="dxa" w:w="' + sizes[j] + '"/>' + fill +
        '</w:tcPr>' + para(run(text, 19, i ? '' : bold), i ? '' : keep) + '</w:tc>'
    })
    return '<w:tr><w:trPr><w:cantSplit/>' + (i ? '' : '<w:tblHeader/>') + '</w:trPr>' + cells.join('') + '</w:tr>'
  })
  return '<w:tbl><w:tblPr><w:tblW w:w="9638" w:type="dxa"/><w:tblBorders>' + borders +
    '</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>' + grid + '</w:tblGrid>' + body.join('') + '</w:tbl>'
}

function tree(title, topics) {
  if (!topics.length) return note('No key points were recorded.')
  const lines = [title]
  topics.forEach(({topic, points}, index) => {
    const last = index === topics.length - 1
    lines.push((last ? '└── ' : '├── ') + topic)
    points.forEach((point, i) => lines.push((last ? '    ' : '│   ') + (i === points.length - 1 ? '└── ' : '├── ') + point))
  })
  return lines.map((line, i) => para(run(line, 19, '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/>' + (i ? '' : bold)),
    (i !== lines.length - 1 && lines.length < 28 ? keep : '') + '<w:spacing w:after="0"/>')).join('')
}

function picture(id, width, height) {
  const scale = Math.min(5400000 / width, 7400000 / height)
  const size = 'cx="' + Math.round(width * scale) + '" cy="' + Math.round(height * scale) + '"'
  return para(`<w:r><w:drawing><wp:inline><wp:extent ${size}/><wp:docPr id="${id}" name="Screenshot ${id}"/>
    <a:graphic><a:graphicData uri="${drawing}/picture"><pic:pic>
    <pic:nvPicPr><pic:cNvPr id="${id}" name="Tab capture"/><pic:cNvPicPr/></pic:nvPicPr>
    <pic:blipFill><a:blip r:embed="image${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>
    <pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${size}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>
    </pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`, keep)
}

function content(row) {
  const r = row.report
  const lines = [
    para(run(row.title, 44), '<w:pStyle w:val="Title"/>'),
    para(run('SessionMind AI Meeting Report · Project: ' + row.projectName, 21, grey)),
    para(run('Started: ' + date(row.startedAt) + '   Ended: ' + date(row.endedAt), 18, grey)),
    para(run('Source: Live capture: ' + row.lines.length + (row.lines.length === 1 ? ' transcript line' : ' transcript lines'), 18, grey)),
    para(run('Source: Engines: speech-to-text ' + (row.speechModel || row.provider) +
      ' · analysis ' + (r?.model || row.provider) + (row.ocrModel ? ' · OCR ' + row.ocrModel : ''), 18, grey))
  ]
  if (row.warning) lines.push(para(run(row.warning, 19, bold)))
  if (!r) return lines
  const questions = r.questionDetails || r.questions.map(question => ({question, status: 'Unanswered'}))
  const participants = r.participants?.length ? r.participants : [...new Set(row.lines.map(l => l.speaker))]
  lines.push(
    heading('Executive Summary'), para(run(r.summary)),
    heading('Meeting Overview'), para(run(r.overview || r.topics.map(t => t.topic).join(', ') || 'No overview recorded.')),
    heading('Participants'), bullets(participants),
    heading('Key Discussion Points'), bullets(r.discussion?.length ? r.discussion : r.topics.flatMap(t => t.points)),
    heading('Decisions'), bullets(r.decisions, 'No decisions were recorded.'),
    heading('Action Items'), r.tasks.length ? table(['Owner', 'Task', 'Deadline', 'Status', 'When'], [2.8, 7.2, 2.5, 2.2, 2.3],
      r.tasks.map(t => [t.owner, t.task, t.deadline, /^(unknown|unassigned)$/i.test(t.owner) ? 'Needs owner' : 'Assigned', t.when || '—']))
      : note('No action items were recorded.'),
    heading('Open Questions'))
  if (questions.length) {
    const counts = new Map()
    for (const q of questions) counts.set(q.status, (counts.get(q.status) || 0) + 1)
    const statuses = Array.from(counts, ([status, n]) => n + ' ' + status.toLowerCase()).join(' · ')
    lines.push(para(run(questions.length + (questions.length === 1 ? ' question recorded — ' : ' questions recorded — ') + statuses + '.', 19, grey), keep),
      table(['#', 'Question', 'Raised', 'Status', 'Evidence'], [0.9, 6, 2.4, 2.6, 5.1],
        questions.map((q, i) => [i + 1, q.question, q.speaker || '—', q.status, q.quote ? '[' + q.when + '] ' + q.quote : '—'])))
  } else lines.push(note('No open questions were recorded.'))
  lines.push(heading('Risks / Blockers'), bullets(r.risks), heading('Mind Map'),
    para(run('Tree view: root = meeting, branches = themes, leaves = points, decisions, tasks and questions.', 18, grey), keep),
    tree(row.title, r.topics), heading('Important Moments'),
    bullets(r.moments?.map(m => m.when + ' — ' + m.description + ' [' + m.speaker + ': ' + m.quote + ']')),
    heading('Changes From Previous Meeting'), bullets(r.changes, r.hasPrior ? 'No changes recorded.' : 'No previous meeting available.'))
  return lines
}

function relationships(entries) {
  return '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    entries.map(([id, type, target]) => `<Relationship Id="${id}" Type="${rel}/${type}" Target="${target}"/>`).join('') +
    '</Relationships>'
}

export function wordDocument(row, images = []) {
  const lines = content(row)
  const files = {}
  const parts = ['styles', 'numbering', 'footer']
  const links = parts.map(name => [name, name, name + '.xml'])
  lines.push(heading('Meeting Screenshots'))
  if (!images.length) lines.push(note('No screenshots captured.'))
  images.forEach(({time, bytes, width, height, text}, index) => {
    const id = index + 1
    const path = 'media/image' + id + '.jpg'
    files['word/' + path] = [bytes, {level: 0}]
    links.push(['image' + id, 'image', path])
    lines.push(picture(id, width, height), para(run('Captured at ' + elapsed(row, time * 1000), 16, grey)))
    if (text) lines.push(para(run(text, 18, grey)))
  })
  lines.push(heading('Evidence Transcript'))
  for (const l of row.lines) {
    lines.push(para(run('[' + elapsed(row, l.timestamp) + '] ' + l.speaker + '  ', 18, bold + grey) +
      run(l.text, 19), '<w:spacing w:after="40"/>'))
  }
  const types = ['document', ...parts].map(name =>
    `<Override PartName="/word/${name}.xml" ContentType="${wordType}${name === 'document' ? 'document.main' : name}+xml"/>`).join('')
  const text = (path, data) => { files[path] = strToU8(data) }
  text('[Content_Types].xml', '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="jpg" ContentType="image/jpeg"/>' + types + '</Types>')
  text('_rels/.rels', relationships([['main', 'officeDocument', 'word/document.xml']]))
  text('word/_rels/document.xml.rels', relationships(links))
  text('word/document.xml', `<w:document xmlns:w="${w}" xmlns:r="${rel}" xmlns:wp="${drawing}/wordprocessingDrawing"
    xmlns:a="${drawing}/main" xmlns:pic="${drawing}/picture"><w:body>${lines.join('')}
    <w:sectPr><w:footerReference w:type="default" r:id="footer"/><w:pgSz w:w="11906" w:h="16838"/>
    <w:pgMar w:top="1134" w:bottom="1134" w:left="1134" w:right="1134" w:footer="720" w:header="720" w:gutter="0"/>
    </w:sectPr></w:body></w:document>`)
  text('word/footer.xml', `<w:ftr xmlns:w="${w}">${para(run('SessionMind report · page ', 16) +
    '<w:fldSimple w:instr="PAGE">' + run('1', 16) + '</w:fldSimple>')}</w:ftr>`)
  text('word/numbering.xml', `<w:numbering xmlns:w="${w}"><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0">
    <w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:pPr><w:ind w:left="360" w:hanging="360"/></w:pPr>
    </w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`)
  text('word/styles.xml', `<w:styles xmlns:w="${w}">
    <w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/>
    <w:pPr><w:spacing w:after="80" w:line="276" w:lineRule="auto"/></w:pPr>
    <w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="21"/></w:rPr></w:style>
    <w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/>
    <w:pPr>${keep}<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="4" w:color="4F81BD"/></w:pBdr>
    <w:spacing w:after="300"/></w:pPr><w:rPr><w:color w:val="1F2A44"/><w:sz w:val="44"/></w:rPr></w:style>
    <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/>
    <w:pPr>${keep}<w:keepLines/><w:spacing w:before="420" w:after="50"/><w:outlineLvl w:val="0"/></w:pPr>
    <w:rPr>${bold}<w:color w:val="1F2A44"/><w:sz w:val="32"/></w:rPr></w:style></w:styles>`)
  return zipSync(files)
}
