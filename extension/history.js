import {meetings, meeting, snapshots, removeMeeting, settings} from './store.js'
import {makeReport} from './report.js'
import {setupIssue} from './api.js'
import {wordDocument} from './word.js'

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
  return [row.projectName, new Date(row.startedAt).toLocaleString(), row.provider === 'ollama' ? 'Local' : 'Groq'].join(' · ')
}

async function list() {
  const rows = await meetings()
  main.replaceChildren()
  add(main, 'h1', 'Meeting history')
  add(main, 'p', rows.length ? 'Saved in this Chrome profile.' : 'Start recording on a meeting tab to see the transcript and report here.')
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
    ['Summary', [r.summary]],
    ['Decisions', r.decisions],
    ['Action items', r.tasks.map(t => t.owner + ' — ' + t.task + ' · Due ' + t.deadline)],
    ['Open questions', r.questions],
    ['Changes since previous meetings', r.changes],
    ['Mind map', r.topics.map(t => [t.topic, ...t.points].join(' · '))]
  )
  const transcript = row.lines.map(line => {
    const seconds = Math.max(0, Math.round((line.timestamp - row.startedAt) / 1000))
    return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0') + '  ' + line.speaker + ' — ' + line.text
  })
  return [...result, ['Transcript', transcript]]
}

function download(row, content) {
  const file = new Blob([wordDocument(row.title, content)], {type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'})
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
  add(actions, 'button', 'Download Word', 'primary').onclick = () => download(row, content)
  add(actions, 'button', 'Print / PDF').onclick = () => window.print()
  const {session} = await chrome.storage.session.get('session')
  const active = session?.id === id && !['ready', 'failed'].includes(session.phase)
  if (!active) {
    if (!row.report && row.lines.length) {
      const retry = add(actions, 'button', 'Generate report')
      retry.onclick = async () => {
        retry.disabled = true
        remove.disabled = true
        retry.textContent = 'Writing report…'
        try {
          const config = {...await settings(), provider: row.provider}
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
      if (session?.id === id) await chrome.runtime.sendMessage({target: 'worker', type: 'deleted', id})
      location.href = 'history.html'
    }
  }
  for (const [title, items] of content.slice(1)) {
    const article = add(main, 'article')
    add(article, 'h2', title)
    if (!items.length) add(article, 'p', 'None recorded.')
    else if (title === 'Mind map') mindMap(article, row)
    else if (title === 'Summary' || title === 'Transcript') {
      for (const item of items) add(article, 'p', item)
    } else {
      const ul = add(article, 'ul')
      for (const item of items) add(ul, 'li', item)
    }
  }
  if (params.has('word')) {
    history.replaceState(null, '', '?id=' + row.id)
    download(row, content)
  }
  const images = await snapshots(id)
  if (images.length) {
    const details = add(main, 'details')
    add(details, 'summary', 'Tab snapshots (' + images.length + ')')
    for (const {time, image} of images) {
      add(details, 'p', new Date(time * 1000).toLocaleTimeString())
      const img = add(details, 'img')
      img.loading = 'lazy'
      img.src = URL.createObjectURL(image)
    }
  }
}

;(id ? show() : list()).catch(error => add(main, 'p', error.message, 'error'))
