import { normalize, number, regions } from './hospitals.mjs'

const names = new Map([...regions, ['17', 'Nunavik'], ['18', 'Terres-Cries-de-la-Baie-James']])
const percent = new Intl.NumberFormat('fr-CA', { style:'percent', maximumFractionDigits:2 })

// Une grossesse multiple peut donner plusieurs naissances pour un seul accouchement.
function birthRatio(row, field) {
  const count = number(row[field])
  if (count == null) return null
  let total
  if (field === 'nbrcesariennes') {
    total = number(row.nbraccouchetcesarien)
  } else if (field === 'nbrnaissvivant' || field === 'nbrmortinaissanc') {
    const live = number(row.nbrnaissvivant)
    const still = number(row.nbrmortinaissanc)
    if (live == null || still == null) return null
    total = live + still
  }
  if (!total || count > total) return null
  return count / total
}

export function birthPercentage(row, field) {
  const ratio = birthRatio(row, field)
  if (ratio == null) return null
  if (ratio > 0 && ratio < 0.0001) return '< 0,01 %'
  if (ratio < 1 && ratio > 0.9999) return '> 99,99 %'
  return percent.format(ratio)
}

const careLabels = new Intl.Collator('fr-CA', { numeric:true, sensitivity:'base' })

// Les deux vues utilisent la même cellule, que l'indicateur soit en ligne ou en colonne.
export function sortBirthRows(rows, sort, getCell) {
  if (!sort) return rows
  const direction = sort.direction === 'ascending' ? 1 : -1
  const byCare = sort.unit === 'care'
  return rows.map(item => {
    if (byCare) return {item, value:String(item.row.typedesoins ?? '').trim() || null}
    const {row, field} = getCell(item)
    const value = sort.unit === 'percent' ? birthRatio(row, field) : number(row[field])
    return {item, value}
  }).sort((a,b) => {
    if (a.value == null || b.value == null) return Number(a.value == null) - Number(b.value == null)
    return direction * (byCare ? careLabels.compare(a.value,b.value) : a.value - b.value)
  }).map(entry => entry.item)
}

export function regionCode(value) {
  const key = normalize(value).replace(/^regionsociosanitaire/, "")
  const prefix = key.match(/^(?:rss|region)?(\d{1,2})(?!\d)/)
  if (prefix) {
    const code = prefix[1].padStart(2,'0')
    return names.has(code) ? code : undefined
  }
  return [...names].find(([,label]) => normalize(label) === key)?.[0]
}

export function periodLabel(period) {
  const match = String(period).match(/^(\d{2})(\d{2})-P(\d{1,2})$/i)
  if (!match) return period
  return '20' + match[1] + '–20' + match[2] + ' · période ' + match[3].padStart(2,'0')
}

export function cleanRecord(row) {
  const r = Object.fromEntries(Object.entries(row).map(([key,value]) =>
    [normalize(key), typeof value === 'string' ? value.trim() : value]))
  r.region = r.region || r.rss || r.coderss || r.regionsociosanitaire || r.coderegion
  if (number(r.total) == null && number(r.totalgeneral) != null) r.total = r.totalgeneral
  r.periode = String(r.periodeattente || r.periode || r.periodefinanciere || '').trim()
    .replace(/^20(\d{2})\s*[-–/]\s*20(\d{2})/,'$1$2')
    .replace(/^(\d{4})\s*[-– ]?\s*p(\d{1,2})$/i, (_,year,num) => year+'-P'+num.padStart(2,'0'))
  const delay = r.delaisdattente ?? r.delaidattente ?? r.delaisattente ?? r.delaiattente
    ?? r.delais ?? r.delai ?? r.tranchededelaidattente
  if (delay != null) {
    const key = normalize(delay)
    if (/^0(a|et)?6/.test(key)) r.delaisdattente = '0 à 6 mois'
    else if (/^6(a|et)?12/.test(key)) r.delaisdattente = '6 à 12 mois'
    else if (/^(plusde|plusd)?(1an|12mois)/.test(key)) r.delaisdattente = 'Plus de 1 an'
    else r.delaisdattente = String(delay).trim()
  }
  if (r.otorhinolaryngologieouchirurgiecervicofaciale != null) {
    r.orlchirurgiecervicofaciale ??= r.otorhinolaryngologieouchirurgiecervicofaciale
    delete r.otorhinolaryngologieouchirurgiecervicofaciale
  }
  return r
}

// Le fichier ministériel peut être délimité par des virgules ou des points-virgules.
export function reportCsv(text, page) {
  text = text.trimStart().replace(/^sep=[;,]\s*\r?\n/i,'').replace(/\r\n?/g,'\n')
  const firstLine = text.split('\n',1)[0]
  const delimiter = firstLine.includes(';') ? ';' : firstLine.includes('\t') ? '\t' : ','
  const rows = []
  let fields, cells = [], quoted = false, value = ''
  for (let i=0; i<=text.length; i++) {
    const c = text[i] ?? '\n'
    if (c === '"') {
      if (quoted && text[i+1] === '"') { value += '"'; i++ }
      else quoted = !quoted
    } else if (!quoted && (c === delimiter || c === '\n')) {
      cells.push(value.trim())
      value = ''
      if (c === delimiter) continue
      if (!fields) fields = cells
      else if (cells.some(Boolean)) {
        if (cells.length !== fields.length) throw Error('Ligne CSV incomplète')
        rows.push(cleanRecord(Object.fromEntries(fields.map((key,j) => [key,cells[j]]))))
      }
      cells = []
    } else value += c
  }
  const valid = page === 'chirurgies'
    ? rows.some(r => r.region && r.periode && r.delaisdattente)
    : rows.some(r => r.region && r.nbrnaissvivant != null)
  if (quoted || !valid) throw Error('Fichier de statistiques invalide')
  return rows
}

export function periodsFor(rows) {
  return [...new Set(rows.map(row => row.periode).filter(Boolean))]
    .sort((a,b) => b.localeCompare(a, 'fr', {numeric:true}))
}

// La recherche par RSS peut retourner les délais dans l'ordre de pertinence.
const delayOrder = new Map([['0 à 6 mois',0],['6 à 12 mois',1],['Plus de 1 an',2]])
export function compareDelays(a,b) {
  return (delayOrder.get(a) ?? 3) - (delayOrder.get(b) ?? 3)
}

// La vue d'ensemble conserve la période de chaque région. On ne cumule jamais
// des mesures successives d'une même liste d'attente.
export function reportGroups(rows, code='', selectedPeriod='', field='') {
  const byRegion = new Map()
  for (const row of rows) {
    const id = regionCode(row.region)
    if (!id || (code && code !== id)) continue
    if (!byRegion.has(id)) byRegion.set(id, [])
    byRegion.get(id).push(row)
  }
  return [...byRegion].sort(([a],[b])=>a.localeCompare(b)).map(([id,items])=>{
    // Un extrait récent peut couvrir une spécialité sans donner le total régional.
    const available = field && !selectedPeriod ? items.filter(r=>number(r[field]) != null) : items
    const period = selectedPeriod || periodsFor(available.length ? available : items)[0] || ''
    const records=items.filter(r=>(r.periode || '')===period)
    if (records[0]?.delaisdattente) records.sort((a,b)=>compareDelays(a.delaisdattente,b.delaisdattente))
    return {code:id, name:names.get(id), period, records}
  })
}
