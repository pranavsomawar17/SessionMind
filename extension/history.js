import {settingsWidget} from './widget.js'
import {providerLabel, settingsForMeeting} from './providers.js'
import {meetings, meeting, snapshots, removeMeeting, settings} from './store.js'
import {makeReport, elapsed} from './report.js'
import {setupIssue} from './api.js'
import {wordDocument} from './word.js'

const api = globalThis.browser ?? globalThis.chrome
const main = document.querySelector('main')
const params = new URL(location.href).searchParams
const id = params.get('id')

function add(parent, tag, text = '', style = '') {
  const node = document.createElement(tag)
  node.textContent = text
  node.className = style
  parent.append(node)
  return node
}

function info(row) {
  return [row.projectName, new Date(row.startedAt).toLocaleString(), row.endpoint || providerLabel(row)].join(' · ')
}

async function list() {
  const rows = await meetings()
  main.replaceChildren()
  add(main, 'h1', 'Meeting history')
  add(main, 'p', rows.length ? 'Saved in this browser profile.' : 'Start a recording to see the transcript and report here.')
  for (const row of rows) {
    const article = add(main, 'article')
    add(article, 'a', row.title).href = '?id=' + row.id
    add(article, 'p', info(row))
    add(article, 'p', row.report?.summary || row.lines.length + ' transcript lines · No report yet')
  }
}

function sections(row) {
  const r = row.report
  const result = [['Meeting', [info(row), row.warning].filter(Boolean)]]
  if (r) result.push(
    ['Executive Summary', [r.summary]],
    ['Meeting Overview', [r.overview || r.topics.map(t => t.topic).join(', ')].filter(Boolean)],
    ['Participants', r.participants?.length ? r.participants : [...new Set(row.lines.map(l => l.speaker))]],
    ['Key Discussion Points', r.discussion?.length ? r.discussion : r.topics.flatMap(t => t.points)],
    ['Decisions', r.decisions],
    ['Action items', r.tasks.map(t => t.owner + ' — ' + t.task + ' · Due ' + t.deadline)],
    ['Open Questions', r.questionDetails?.map(q => q.question + ' · ' + q.status + (q.when ? ' · ' + q.when : '')) || r.questions],
    ['Risks / Blockers', r.risks || []],
    ['Mind map', r.topics.map(t => [t.topic, ...t.points].join(' · '))],
    ['Important Moments', r.moments?.map(m => m.when + ' — ' + m.description + ' · “' + m.quote + '”') || []],
    ['Changes From Previous Meeting', r.changes]
  )
  if (row.slides?.length) result.push(['Slide text', row.slides.map(slide => slide.text)])
  const transcript = row.lines.map(line => {
    return elapsed(row, line.timestamp) + '  ' + line.speaker + ' — ' + line.text
  })
  return [...result, ['Evidence Transcript', transcript]]
}

async function download(row, images) {
  const pictures = []
  for (const {image, time} of await images) {
    const bitmap = await createImageBitmap(image)
    const {width, height} = bitmap
    bitmap.close()
    const text = row.slides?.find(slide => slide.timestamp === time * 1000)?.text
    pictures.push({width, height, time, text, bytes: new Uint8Array(await image.arrayBuffer())})
  }
  const file = new Blob([wordDocument(row, pictures)], {type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'})
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = 'SessionMind-' + row.id + '.docx'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}

function mindMap(article, row) {
  add(article, 'div', row.title, 'root')
  const branches = add(article, 'div', '', 'branches')
  for (const topic of row.report.topics) {
    const branch = add(branches, 'div', '', 'branch')
    add(branch, 'strong', topic.topic)
    const ul = add(branch, 'ul')
    for (const point of topic.points) add(ul, 'li', point)
  }
}

async function show() {
  const row = await meeting(id)
  if (!row) return list()
  main.replaceChildren()
  add(main, 'a', '← Meeting history').href = 'history.html'
  add(main, 'h1', row.title)
  add(main, 'p', info(row))
  if (row.warning) add(main, 'p', row.warning, 'error')
  const actions = add(main, 'div', '', 'actions')
  const content = sections(row)
  const images = snapshots(id)
  const word = add(actions, 'button', 'Download Word', 'primary')
  word.onclick = async () => {
    word.disabled = true
    try { await download(row, images) }
    catch { add(actions, 'p', 'Could not create the Word document. Try printing to PDF.', 'error') }
    finally { word.disabled = false }
  }
  add(actions, 'button', 'Print / PDF').onclick = () => window.print()
  const {session} = await api.storage.session.get('session')
  const active = session?.id === id && !['ready', 'failed'].includes(session.phase)
  if (!active) {
    if (!row.report && (row.lines.length || row.slides?.length)) {
      const retry = add(actions, 'button', 'Generate report')
      retry.onclick = async () => {
        retry.disabled = true
        remove.disabled = true
        retry.textContent = 'Writing report…'
        try {
          const config = settingsForMeeting(await settings(), row)
          if (setupIssue(config)) throw new Error(setupIssue(config))
          row.report = await makeReport(config, row, await meetings())
          await saveMeeting(row)
          location.reload()
        } catch (error) {
          retry.disabled = false
          remove.disabled = false
          retry.textContent = 'Retry report'
          add(actions, 'p', error.message, 'error')
        }
      }
    }
    const remove = add(actions, 'button', 'Delete meeting', 'stop')
    remove.onclick = async () => {
      if (!confirm('Delete this meeting, transcript, snapshots and report permanently?')) return
      await removeMeeting(id)
      if (session?.id === id) await api.runtime.sendMessage({target: 'worker', type: 'deleted', id})
      location.href = 'history.html'
    }
  }
  for (const [title, items] of content.slice(1)) {
    const article = add(main, 'article')
    add(article, 'h2', title)
    if (!items.length) add(article, 'p', 'None recorded.')
    else if (title === 'Mind map') mindMap(article, row)
    else if (title === 'Action items') {
      for (const task of row.report.tasks) {
        const line = add(article, 'div', '', 'task')
        add(line, 'strong', task.owner)
        add(line, 'span', task.task)
        add(line, 'small', task.deadline === 'Unspecified' ? 'No due date' : 'Due ' + task.deadline)
      }
    }
    else if (['Executive Summary', 'Meeting Overview', 'Evidence Transcript'].includes(title)) {
      for (const item of items) add(article, 'p', item)
    } else {
      const ul = add(article, 'ul')
      for (const item of items) add(ul, 'li', item)
    }
  }
  if (params.has('word')) {
    history.replaceState(null, '', '?id=' + row.id)
    word.click()
  }
  const saved = await images
  if (saved.length) {
    const details = add(main, 'details')
    add(details, 'summary', 'Tab snapshots (' + saved.length + ')')
    for (const {time, image} of saved) {
      add(details, 'p', 'Captured at ' + elapsed(row, time * 1000))
      const img = add(details, 'img')
      img.loading = 'lazy'
      img.src = URL.createObjectURL(image)
    }
  }
}

;(id ? show() : list()).catch(error => add(main, 'p', error.message, 'error'))

settingsWidget(() => {})
