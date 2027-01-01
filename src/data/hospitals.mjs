import archive from './archive.json' with { type: 'json' }

export const normalize = value => String(value ?? '').normalize('NFD')
  .replace(/\p{M}/gu, '').toLowerCase().replace(/œ/g, 'oe').replace(/[^a-z0-9]/g, '')

export const regions = [...new Map(archive.hospitals.map(h => [h.code, h.region]))]
const facilities = new Map(archive.hospitals.map(h => [h.id, h]))

export function number(value) {
  if (value == null || typeof value === 'boolean' || !String(value).trim()) return null
  const n = Number(String(value).replace(/\s/g, '').replace(',', '.'))
  return Number.isFinite(n) && n >= 0 ? n : null
}

export const historical = {
  timestamp: archive.timestamp, archived: true,
  hospitals: archive.hospitals.map(h => {
    const [rate, present, waiting] = h.series.at(-1)
    return { ...h, rate, present, waiting }
  }),
}

function readableName(name) {
  return name === name.toUpperCase() ? name.toLowerCase()
    .replace(/(^|[ '\u2019-])\p{L}/gu, c => c.toUpperCase())
    .replace(/\b(Chus?|Chsld|Clsc)\b/gi, c => c.toUpperCase())
    .replace(/ (De|Du|Et|En|Pour|Des|La|Le|L'|D')(?= |\p{Lu})/gu, c => c.toLowerCase()) : name
}

export function liveReport(payload) {
  const timestamp = payload?.msssUpdatedAt
  if (!Number.isFinite(Date.parse(timestamp)) || !Array.isArray(payload.hospitals))
    throw Error('Relevé invalide')
  const hospitals = payload.hospitals.flatMap(row => {
    if (!row?.id || typeof row.name !== 'string' || !row.name.trim()) return []
    const id = String(row.id)
    const facility = facilities.get(id)
    const code = regions.find(([, name]) => normalize(name) === normalize(row.region))?.[0] ?? facility?.code
    const e = row.emergency || {}
    const functional = number(e.functionalStretchers)
    const occupied = number(e.occupiedStretchers)
    const ratio = functional && occupied != null ? Math.round(100 * occupied / functional) : null
    const rate = functional === 0 ? null : number(e.occupancyPct) ?? ratio
    return [{
      id, name: readableName(row.name.trim()), code,
      region: regions.find(([c]) => code === c)?.[1] || row.region,
      address: row.address || facility?.address, city: row.city || facility?.city,
      postalCode: row.postalCode || facility?.postalCode,
      lat: number(row.lat) || facility?.lat,
      lng: Number(row.lng) < 0 ? Number(row.lng) : facility?.lng,
      rate, functional, occupied, present: number(e.patientsTotal),
      waiting: number(e.patientsWaitingForPhysician),
      over24: number(e.patientsOver24h), over48: number(e.patientsOver48h),
    }]
  })
  if (!hospitals.some(h => h.rate != null)) throw Error('Aucune donnée')
  return { timestamp, hospitals, stale: !!payload.stale }
}

export function level(rate) {
  if (rate == null) return 'unknown'
  return rate < 85 ? 'low' : rate < 100 ? 'medium' : 'high'
}

export function distance(position, hospital) {
  if (!position || !hospital.lat || !hospital.lng) return null
  const rad = Math.PI / 180
  const a = Math.sin((hospital.lat - position.lat) * rad / 2) ** 2
    + Math.cos(position.lat * rad) * Math.cos(hospital.lat * rad)
    * Math.sin((hospital.lng - position.lng) * rad / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(a))
}

export function filterHospitals(hospitals, { query, region, occupancy, favorites, onlySaved, position, sort }) {
  const terms = query.trim().split(/\s+/).map(normalize)
  return hospitals.filter(h => {
    if ((region && h.code !== region) || (occupancy && level(h.rate) !== occupancy)
      || (onlySaved && !favorites.includes(h.id))) return false
    const acronym = h.name.split(/[ -]/).map(s => s[0]).join('')
    const haystack = normalize([h.name, acronym, h.city, h.postalCode, h.address, h.region,
      h.id === '51236297' ? 'CHUM' : ''].join(' '))
    return terms.every(t => haystack.includes(t))
  }).map(h => ({ ...h, km: distance(position, h) })).sort((a,b) => {
    const field = sort === 'near' ? 'km' : 'rate'
    if (sort !== 'name') {
      if ((a[field] == null) !== (b[field] == null)) return a[field] == null ? 1 : -1
      const diff = (a[field] - b[field]) * (sort === 'desc' ? -1 : 1)
      if (diff) return diff
    }
    return a.name.localeCompare(b.name, 'fr-CA')
  })
}

// Moyenne non pondérée. Une valeur absente n'est jamais comptée comme un zéro.
export function summary(rows, hour) {
  const values = rows.map(h => hour == null ? [h.rate, h.present, h.waiting] : h.series.at(hour))
  const column = i => values.map(v => v[i]).filter(Number.isFinite)
  const sum = list => list.length ? list.reduce((a,b) => a+b, 0) : null
  const rates = column(0)
  return [
    rates.length ? Math.round(sum(rates) / rates.length) : null,
    sum(column(1)), sum(column(2)),
    rates.length ? rates.filter(r => r >= 100).length : null,
  ]
}

export const format = n => n == null ? '—' : n.toLocaleString('fr-CA')
export const dateLabel = date => new Date(date).toLocaleString('fr-CA', {
  timeZone:'America/Toronto', day:'numeric', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit',
})

// Les séries ne relient que des extractions successives du même flux.
// Un trou de plus de 90 minutes recommence une nouvelle série.
export function appendReading(previous, next) {
  const gap = Date.parse(next.timestamp) - Date.parse(previous?.timestamp)
  const continuous = !previous?.archived && gap >= 0 && gap <= 90 * 60 * 1000
  const index = new Map((continuous ? previous.hospitals : []).map(h => [h.id, h.series]))
  return {
    ...next,
    hospitals: next.hospitals.map(h => {
      const series = index.get(h.id) || []
      const past = gap === 0 ? series.slice(0,-1) : series
      return { ...h, series: [...past.slice(-16), [h.rate,h.present,h.waiting]] }
    }),
  }
}
