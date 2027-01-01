import { liveReport } from './hospitals.mjs'
import { combineEditions } from './surgery.mjs'
import { cleanRecord, periodsFor, regionCode, reportGroups, reportCsv } from './reports.mjs'

export const sources = {
  urgences: 'https://www.donneesquebec.ca/recherche/dataset/fichier-horaire-des-donnees-de-la-situation-a-l-urgence',
  chirurgies: 'https://www.donneesquebec.ca/recherche/dataset/chirurgies-portrait-de-la-liste-d-attente',
  naissances: 'https://www.donneesquebec.ca/recherche/dataset/med-echo-rapport-s15-distribution-accouch-cesar-naiss-vivantes-mortinaiss-par-region-traitement',
}
const resources = {
  chirurgies: '7c83f4be-bc3a-4756-86db-115e8ead93f1',
  naissances: '1f36323b-c29d-4e51-a0e1-39c44fcc9b62',
}

async function read(url, signal) {
  const response = await fetch(url, {signal, credentials:'omit'})
  if (!response.ok) throw Error('HTTP '+response.status)
  return response.json()
}

// En développement et en prévisualisation, Vite relaie uniquement les flux publics.
// Sur un hébergement statique, les navigateurs utilisent directement les API.
async function load(path, external, signal) {
  try { return await read(path, signal) }
  catch (error) {
    if (signal.aborted) throw error
    return read(external, signal)
  }
}

export async function fetchReport(signal) {
  const json = await load('/api/urgences','https://patient.quebec/api/public/v1/urgences',signal)
  return liveReport(json)
}

const csvUrls = {
  chirurgies: 'https://www.msss.gouv.qc.ca/professionnels/statistiques/documents/chirurgie/Chirurgie_ListeAttente.csv',
  naissances: 'https://www.donneesquebec.ca/recherche/dataset/cbb3329b-11c3-4340-b145-7de0b31d3a7d/resource/' + resources.naissances + '/download/s15-distribution-accouchements-region-de-traitement.csv',
}

async function fetchFile(page, signal) {
  async function csv(url) {
    const response = await fetch(url, {signal, credentials:'omit'})
    if (!response.ok) throw Error('HTTP '+response.status)
    const bytes = await response.arrayBuffer()
    const utf8 = new TextDecoder().decode(bytes)
    return reportCsv(utf8.includes('\ufffd') ? new TextDecoder('windows-1252').decode(bytes) : utf8, page)
  }
  try { return await csv('/api/'+page+'.csv') }
  catch (error) {
    if (signal.aborted) throw error
    return csv(csvUrls[page])
  }
}

async function fetchDataStore(page, signal, region='') {
  const rows = []
  let total
  do {
    const query = '?resource_id=' + resources[page] + '&limit=1000&offset=' + rows.length
      + (region ? '&q=RSS' + region : '')
    const json = await load('/api/statistiques' + query,
      'https://www.donneesquebec.ca/recherche/api/3/action/datastore_search' + query, signal)
    const batch = json?.result?.records
    if (!Array.isArray(batch) || !batch.length) throw Error('Rapport incomplet')
    rows.push(...batch.map(cleanRecord))
    total = Number(json.result.total)
  } while (rows.length < total)
  return region ? rows.filter(row=>regionCode(row.region)===region) : rows
}

export async function fetchStats(page, signal) {
  if (page !== 'chirurgies') {
    try { return await fetchDataStore(page, signal) }
    catch (error) {
      if (signal.aborted) throw error
      return fetchFile(page, signal)
    }
  }

  // Les deux publications peuvent arriver à des dates différentes. Le CSV
  // ministériel est prioritaire pour une même région et une même période.
  const results = await Promise.allSettled([fetchFile(page, signal),fetchDataStore(page,signal)])
  const fulfilled = responses => responses.filter(r=>r.status==='fulfilled').map(r=>r.value)
  let rows = combineEditions(...fulfilled(results))
  // Une région peut avoir un dernier relevé plus ancien. Une API entièrement lue
  // n'a pas à être interrogée de nouveau dans ce cas.
  const latest = periodsFor(rows)[0]
  const covered = new Set(rows.filter(row=>results[1].status==='fulfilled' || row.periode===latest)
    .map(row=>regionCode(row.region)))
  const missing = ['04','10'].filter(code=>!covered.has(code))
  if (!signal.aborted && missing.length) {
    const extra = await Promise.allSettled(missing.map(code=>fetchDataStore(page,signal,code)))
    rows = combineEditions(rows,...fulfilled(extra))
  }
  if (!rows.length) {
    const reasons = results.map(result => {
      if (result.status === 'fulfilled') return 'colonnes non reconnues'
      if (result.reason?.name === 'AbortError') return 'délai dépassé'
      if (result.reason instanceof SyntaxError) return 'réponse non JSON'
      return result.reason?.message || 'échec de connexion'
    })
    throw Error('CSV · ' + reasons[0] + ' — API · ' + reasons[1])
  }
  return rows
}

export function regionalStats(rows, code) {
  const groups = reportGroups(rows, code)
  const periods = new Set(groups.map(g=>g.period))
  return {
    period:periods.size===1 ? groups[0].period : undefined,
    records:groups.flatMap(g=>g.records),
  }
}
