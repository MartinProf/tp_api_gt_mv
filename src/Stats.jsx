import React, { useEffect, useMemo, useState } from 'react'
import { fetchStats, sources } from './data/feeds.mjs'
import { archiveLink, archiveSources, surgeryWithBackup } from './data/surgery.mjs'
import { format, number, regions } from './data/hospitals.mjs'
import { birthPercentage, sortBirthRows, compareDelays, reportGroups, periodsFor, periodLabel, regionCode } from './data/reports.mjs'
import Icon from './Icon'

const specialties = {
  total:'Total', chirurgiegenerale:'Chirurgie générale', chirurgieorthopedique:'Orthopédie',
  chirurgieplastique:'Chirurgie plastique', chirurgievasculaire:'Chirurgie vasculaire',
  neurochirurgie:'Neurochirurgie', obstetriqueetgynecologie:'Obstétrique et gynécologie',
  ophtalmologie:'Ophtalmologie', orlchirurgiecervicofaciale:'ORL et chirurgie cervico-faciale',
  urologie:'Urologie', autres:'Autres',
}
const births = {
  nbraccouchetcesarien:'Accouchements, y compris les césariennes', nbrcesariennes:'Césariennes',
  nbrnaissvivant:'Naissances vivantes', nbrmortinaissanc:'Mortinaissances',
}

function BirthValue({row, field}) {
  const percentage = birthPercentage(row, field)
  return <td>
    <span className="birth-value">
      {format(number(row[field]))}
      {percentage && <span className="birth-percent">{percentage}</span>}
    </span>
  </td>
}

function BirthMenu({label, value, onChange, disabled, children}) {
  return <label>{label}
    <span className="control">
      <select value={value} onChange={e=>onChange(e.target.value)} disabled={disabled}>
        {children}
      </select>
      <Icon name="down" size={15}/>
    </span>
  </label>
}

function BirthTable({groups, fields, region, choose, title}) {
  const [care,setCare] = useState('')
  const [criterion,setCriterion] = useState('')
  const [direction,setDirection] = useState('ascending')
  const records = groups.flatMap(g=>g.records.map((row,i)=>({
    key:g.code+'-'+i, code:g.code, name:g.name, row, label:String(row.typedesoins ?? '').trim() || 'Non précisé',
  })))
  const types = [...new Set(records.map(r=>r.label))].sort((a,b)=>a.localeCompare(b,'fr-CA'))
  const filtered = records.filter(r=>!care || r.label===care)
  const indicators = fields.map(([key,label])=>({key,label}))
  const rows = region ? indicators : filtered
  const columns = region ? filtered : indicators
  const choices = columns.flatMap(column=>{
    const name = column.key==='nbraccouchetcesarien' ? 'Accouchements' : column.label
    const units = column.key==='nbraccouchetcesarien' ? ['count'] : ['count','percent']
    return units.map(unit=>({
      key:column.key+'-'+unit, column, unit, label:name+' · '+(unit==='count'?'Nombre':'%'),
    }))
  })
  if (types.length>1 && !care) choices.unshift({key:'care',unit:'care',label:'Type de soins'})
  const active = choices.find(c=>c.key===criterion)
  const byCare = active?.unit==='care'
  const cell = (item,column) => region
    ? {row:column.row,field:item.key}
    : {row:item.row,field:column.key}
  const sort = active && {unit:active.unit,direction}
  const orderedColumns = region && byCare ? sortBirthRows(columns,sort) : columns
  const orderedRows = region && byCare ? rows : sortBirthRows(rows,sort,item=>cell(item,active.column))

  function changeCare(value) {
    setCare(value)
    if (byCare || (region && value && active?.column?.label!==value)) setCriterion('')
  }

  return <>
    <div className="birth-menus">
      <BirthMenu label="Type de soins" value={care} onChange={changeCare}>
        <option value="">Tous les types de soins</option>
        {types.map(type=><option key={type} value={type}>{type}</option>)}
      </BirthMenu>
      <BirthMenu label="Trier par" value={criterion} onChange={setCriterion}>
        <option value="">Ordre initial</option>
        {choices.map(c=><option key={c.key} value={c.key}>{c.label}</option>)}
      </BirthMenu>
      <BirthMenu label="Ordre" value={direction} onChange={setDirection} disabled={!active}>
        <option value="ascending">{byCare?'A à Z':'Croissant'}</option>
        <option value="descending">{byCare?'Z à A':'Décroissant'}</option>
      </BirthMenu>
    </div>
    <div className="scroll" role="region" tabIndex={0} aria-label={title}>
      <table className={region?'births':'births comparison'}>
        <thead><tr>
          <th scope="col">{region?'Indicateur':'Région'}</th>
          {!region && <th scope="col" aria-sort={byCare?direction:undefined}>Type de soins</th>}
          {orderedColumns.map(column=><th key={column.key} scope="col"
            aria-sort={column===active?.column?direction:undefined}>{column.label}</th>)}
        </tr></thead>
        <tbody>{orderedRows.map(item=><tr key={item.key}>
          {region ? <th scope="row">{item.label}</th> : <>
            <th scope="row"><button onClick={()=>choose(item.code)}>{item.name}<Icon name="right" size={14}/></button></th>
            <td>{item.label}</td>
          </>}
          {orderedColumns.map(column=><BirthValue key={column.key} {...cell(item,column)}/>)}
        </tr>)}</tbody>
      </table>
    </div>
  </>
}

function SurgeryDetail({ records, fields }) {
  return <table>
    <thead><tr><th scope="col">Spécialité</th>
      {records.map((r,i)=><th scope="col" key={i}>{r.delaisdattente || 'Effectif'}</th>)}
    </tr></thead>
    <tbody>{fields.map(([field,label])=><tr key={field}>
      <th scope="row">{label}</th>
      {records.map((r,i)=><td key={i}>{format(number(r[field]))}</td>)}
    </tr>)}</tbody>
  </table>
}

function SurgeryComparison({groups, specialty, choose}) {
  const delays = [...new Set(groups.flatMap(g=>g.records.map(r=>r.delaisdattente || 'Effectif')))].sort(compareDelays)
  return <table className="comparison">
    <thead><tr>
      <th scope="col">Région</th>
      <th scope="col">Période financière</th>
      {delays.map(label=><th key={label} scope="col">{label}</th>)}
    </tr></thead>
    <tbody>{groups.map(({code,name,period,records})=>{
      const regionLink=<th scope="row"><button onClick={()=>choose(code)}>{name}<Icon name="right" size={14}/></button></th>
      if (!records.length) return <tr key={code}>{regionLink}<td colSpan={1+delays.length}>Données indisponibles</td></tr>
      return <tr key={code}>
        {regionLink}
        <td>{periodLabel(period)}
          {records[0].archiveDate && <small className="origin">Archive</small>}
          {records[0].cached && <small className="origin">Copie locale</small>}
          {!records.some(r=>number(r[specialty])!=null) && <small className="origin">Données partielles</small>}
        </td>
        {delays.map(label=>{
          const row=records.find(r=>(r.delaisdattente || 'Effectif')===label)
          return <td key={label}>{format(number(row?.[specialty]))}</td>
        })}
      </tr>
    })}</tbody>
  </table>
}

function ReportStatus({records, error, loading, retry}) {
  const dates=[...new Set(records.map(r=>r.archiveDate).filter(Boolean))].sort()
  const archives=new Map(records.filter(r=>r.archiveDate).map(r=>[r.archiveSource,r.periode]))
  const cached=records.some(r=>r.cached)
  const endDate=dates.length===1 && new Date(dates[0]+'T12:00:00Z').toLocaleDateString('fr-CA',
    {timeZone:'UTC', day:'numeric',month:'long',year:'numeric'})
  if (!dates.length && !cached && !loading && !error) return null
  return <div className="report-status">
    <div role="status">
      {loading && <span>Vérification du rapport en ligne… </span>}
      {error && <span>Le rapport en ligne n’a pas pu être actualisé. </span>}
      {!!dates.length && <span>
        Archives SIMASS via {[...archives].map(([key,period],i)=><React.Fragment key={key}>
          {i>0 && ' et '}<a href={archiveLink(key,dates.length===1 ? period : undefined)} target="_blank" rel="noreferrer">{archiveSources[key].name}</a>
        </React.Fragment>)}
        {endDate ? ' · période terminée le '+endDate : ' · dates selon la région'}. </span>}
      {cached && <span>Le navigateur a conservé des relevés précédents. </span>}
      {error && <details><summary>Détails de connexion</summary>{error}</details>}
    </div>
    {!loading && <button onClick={retry}><Icon name="refresh" size={16}/>{error?'Réessayer':'Actualiser'}</button>}
  </div>
}

export default function Stats({page, initialRegion=''}) {
  const [region,setRegion]=useState(initialRegion)
  const [selectedPeriod,setSelectedPeriod]=useState('')
  const [specialty,setSpecialty]=useState('total')
  const surgery=page==='chirurgies'
  const [data,setData]=useState(()=>surgery ? surgeryWithBackup() : null)
  const [loading,setLoading]=useState(true)
  const [attempt,setAttempt]=useState(0)
  const [error,setError]=useState('')
  function retry() {
    setError('')
    setLoading(true)
    setAttempt(a=>a+1)
  }
  useEffect(()=>{
    const controller=new AbortController()
    const timeout=setTimeout(()=>controller.abort(),15000)
    let active=true
    fetchStats(page,controller.signal)
      .then(rows=>{if(active) setData(surgery ? surgeryWithBackup(rows) : rows)})
      .catch(reason=>{if(active) setError(reason.message || 'Connexion impossible')})
      .finally(()=>{
        clearTimeout(timeout)
        if(active) setLoading(false)
      })
    return ()=>{active=false;controller.abort();clearTimeout(timeout)}
  },[attempt,page,surgery])

  const periods=useMemo(()=>periodsFor((data || []).filter(row=>!region || regionCode(row.region)===region)),[data,region])
  const allGroups=useMemo(()=>reportGroups(data || [],'',selectedPeriod,surgery ? specialty : ''),[data,selectedPeriod,surgery,specialty])
  const options=new Map([...regions,...allGroups.map(g=>[g.code,g.name])])
  const groups=surgery && !region
    ? [...options].map(([code,name])=>allGroups.find(g=>g.code===code) || {code,name,records:[]})
    : allGroups.filter(g=>!region || g.code===region)
  const records=groups.flatMap(g=>g.records)
  const fields=Object.entries(surgery?specialties:births).filter(([field])=>
    records.some(r=>surgery && region ? number(r[field])!=null : field in r))
  const metric=fields.some(([key])=>key===specialty) ? specialty : fields[0]?.[0]
  const title=region ? options.get(region) : 'Toutes les régions'
  const period=region ? groups[0]?.period : selectedPeriod
  return <main className="wrap reports">
    <div className="heading">
      <div><h1>{surgery?'Attente en chirurgie':'Naissances'}</h1>
        <p>{surgery?'Nombre de personnes en attente par spécialité et par délai.':'Accouchements et naissances par région de traitement. Rapport MED-ÉCHO S15, 2025–2026.'}</p>
      </div>
    </div>
    <div className="report-filters">
      <label className="control"><Icon name="pin" size={18}/>
        <select value={region} aria-label="Région du rapport" onChange={e=>setRegion(e.target.value)}>
          <option value="">Toutes les régions</option>
          {[...options].map(([code,name])=><option key={code} value={code}>{name}</option>)}
        </select><Icon name="down" size={15}/>
      </label>
      {surgery && (periods.length>0 || selectedPeriod) && <label className="control">
        <Icon name="clock" size={18}/>
        <select value={selectedPeriod} aria-label="Période financière" onChange={e=>setSelectedPeriod(e.target.value)}>
          <option value="">Dernière période disponible</option>
          {selectedPeriod && !periods.includes(selectedPeriod) && <option value={selectedPeriod}>{periodLabel(selectedPeriod)} · indisponible</option>}
          {periods.map(value=><option key={value} value={value}>{periodLabel(value)}</option>)}
        </select><Icon name="down" size={15}/>
      </label>}
      {!region && surgery && fields.length>0 && <label className="control">
        <Icon name="sliders" size={18}/>
        <select value={metric} aria-label="Spécialité" onChange={e=>setSpecialty(e.target.value)}>
          {fields.map(([key,label])=><option key={key} value={key}>{key==='total'?'Toutes les spécialités':label}</option>)}
        </select><Icon name="down" size={15}/>
      </label>}
    </div>
    <section className="panel report">
      {surgery && <ReportStatus records={records} loading={loading} error={error} retry={retry}/>}
      {error && !surgery ? <div className="empty" role="alert">Le rapport de Données Québec est inaccessible.
        <button className="primary" onClick={retry}>Réessayer</button></div>
        : !data ? <div className="empty" role="status">Chargement du rapport…</div>
        : !records.length || !fields.length ? <div className="empty" role="status">{loading ? 'Recherche du relevé en ligne…' : 'Aucune donnée disponible pour cette sélection.'}
          {region && selectedPeriod && periods.length>0 && <button className="primary" onClick={()=>setSelectedPeriod(periods[0])}>Voir le relevé {periodLabel(periods[0])}</button>}
          <button className="primary" onClick={()=>{setRegion('');setSelectedPeriod('')}}>Voir toutes les régions</button></div>
        : <>
          <h2>{title}{period && ' · '+periodLabel(period)}</h2>
          {!surgery && <p className="report-note">
            Les césariennes sont exprimées en pourcentage des accouchements.
            Les naissances vivantes et les mortinaissances sont exprimées en pourcentage de leur somme.
          </p>}
          {surgery && <p className="report-note">Chaque exercice va d’avril à mars et compte 13 périodes.
            {!region && !selectedPeriod && ' Le tableau indique le dernier relevé disponible par région pour la spécialité choisie.'} Un tiret indique une donnée indisponible.</p>}
          {surgery && region && records[0].archiveSource==='omicron' && <p className="report-note">
            Le total inclut toutes les spécialités. L’archive en détaille cinq.
            {periods[0]!==period && ' Choisissez une période plus récente pour consulter les autres relevés disponibles.'}
          </p>}
          {surgery && region && records[0].archiveSource==='boussole' && <p className="report-note">
            Seule la chirurgie générale est détaillée par délai dans cette archive. Le total régional est indisponible pour cette période.
          </p>}
          {!surgery ? <BirthTable key={region} groups={groups} fields={fields} region={region} choose={setRegion} title={title}/> :
            <div className="scroll" role="region" tabIndex={0} aria-label={title}>
              {region ? <SurgeryDetail records={records} fields={fields}/>
                : <SurgeryComparison groups={groups} specialty={metric} choose={setRegion}/>}
            </div>}
        </>}
      <a href={sources[page]} target="_blank" rel="noreferrer">Consulter le rapport sur Données Québec <Icon size={16} name="external"/></a>
    </section>
  </main>
}
