import snapshot from './chirurgies.json' with { type:'json' }
import { number } from './hospitals.mjs'
import { cleanRecord, regionCode } from './reports.mjs'

// Relevés SIMASS (Données Québec, CC BY 4.0).
export const archiveSources = {
  index: {name:'Index Santé', url:'https://www.indexsante.ca/chirurgies/'},
  omicron: {name:'Clinique Omicron', url:'https://cliniqueomicron.ca/liste-attente-chirurgie-quebec/'},
  boussole: {name:'Boussole Santé', url:'https://sante.handled.tools/chirurgies/nord-du-quebec-chirurgie-generale'},
}

export function archiveLink(source, period) {
  const match = period?.match(/^(\d{2})(\d{2})-(P\d{2})$/)
  const base = archiveSources[source].url
  if (source!=='index' || !match) return base
  return base+'periode-financiere-'+match[3]+'-20'+match[1]+'-20'+match[2]+'.php'
}

// Les colonnes vides du relevé ne représentent pas des zéros.
export const archive = Object.entries(snapshot.periods).flatMap(([periode, regions]) =>
  Object.entries(regions).flatMap(([region, delays]) =>
    delays.flatMap((values,i) => values ? [{
      region, periode, delaisdattente:snapshot.delays[i], archiveDate:snapshot.endDates[periode],
      archiveSource:snapshot.sources[periode]?.[region] ?? 'index',
      ...Object.fromEntries(snapshot.fields.map((key,j)=>[key,values[j]])),
    }] : [])
  )
)

const cacheKey = 'uq.surgery.v1'
export function validSurgery(row) {
  return row && regionCode(row.region) && /^\d{4}-P(0[1-9]|1[0-3])$/.test(row.periode)
    && typeof row.delaisdattente === 'string' && !!row.delaisdattente
    && snapshot.fields.some(key => number(row[key]) != null)
}

// Un relevé officiel remplace les copies plus anciennes de la même période.
// Garder une seule provenance par région et période pour ne pas cumuler deux listes.
export function combineEditions(...sources) {
  const rows = []
  const seen = new Set()
  for (const source of sources) {
    const editions = new Set()
    for (const row of source) {
      if (!validSurgery(row)) continue
      const key = regionCode(row.region) + '/' + row.periode
      if (!seen.has(key)) rows.push(row)
      editions.add(key)
    }
    for (const key of editions) seen.add(key)
  }
  return rows
}

export function savedSurgery() {
  try {
    const rows = JSON.parse(localStorage.getItem(cacheKey))
    return Array.isArray(rows) ? rows.filter(Boolean).map(cleanRecord).filter(validSurgery).map(r=>({...r,cached:true})) : []
  } catch { return [] }
}

export function surgeryWithBackup(fresh = []) {
  const saved = savedSurgery()
  if (fresh.length) {
    // Une ancienne réponse du serveur ne doit pas effacer une période plus récente.
    const rows = combineEditions(fresh,saved)
    try { localStorage.setItem(cacheKey,JSON.stringify(rows)) } catch { /* stockage facultatif */ }
    return combineEditions(rows,archive)
  }
  return combineEditions(saved,archive)
}
