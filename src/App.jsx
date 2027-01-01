import React, { useEffect, useRef, useState } from 'react'
import { appendReading, historical, regions, filterHospitals, summary, level, dateLabel, format } from './data/hospitals.mjs'
import { fetchReport, sources } from './data/feeds.mjs'
import MapPanel from './Map'
import Stats from './Stats'
import Icon from './Icon'

const pages = [
  ['urgences','Urgences','pulse'], ['chirurgies','Chirurgies','surgery'], ['naissances','Naissances','baby'],
]
const regionOptions = [['','Toutes les régions'], ...regions]
const levels = [['','Toute occupation'],['low','Moins de 85 %'],['medium','85 à 99 %'],['high','100 % et plus'],['unknown','Non publié']]
const sorts = [['name','Nom (A–Z)'],['asc','Occupation ↑'],['desc','Occupation ↓']]
const metrics = [
  ['pulse','Occupation moyenne','teal'], ['users','Patients présents','blue'],
  ['clock','En attente de médecin','purple'], ['hospital','Urgences à 100 % ou plus','orange'],
]

function stored(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback } catch { return fallback }
}
function save(key, value) {
  try { localStorage.setItem(key,JSON.stringify(value)) } catch { /* Navigation privée */ }
}

function useReport() {
  const [report,setReport]=useState(()=>stored('uq.latest',null) || historical)
  const [state,setState]=useState('loading')
  const [attempt,setAttempt]=useState(0)
  const refresh=()=>setAttempt(a=>a+1)
  useEffect(()=>{
    const interval=setInterval(refresh,15*60*1000)
    return ()=>clearInterval(interval)
  },[])
  useEffect(()=>{
    let active=true
    const latest=stored('uq.latest',null)
    if (latest?.retrievedAt && Date.now()-latest.retrievedAt<300000) {
      setState('cached')
      return
    }
    const controller=new AbortController()
    const timeout=setTimeout(()=>controller.abort(),12000)
    setState('loading')
    fetchReport(controller.signal).then(fresh=>{
      if(!active) return
      const next=appendReading(latest,fresh)
      next.retrievedAt=Date.now()
      setReport(next)
      save('uq.latest',next)
      setState('ready')
    }).catch(()=>{if(active) setState('failed')}).finally(()=>clearTimeout(timeout))
    return ()=>{active=false;controller.abort();clearTimeout(timeout)}
  },[attempt])
  return {report,state,refresh}
}

function Select({icon,label,options,value,onChange,className=''}) {
  return <label className={'control '+className}>
    <Icon name={icon} size={18}/>
    <select value={value} aria-label={label} onChange={e=>onChange(e.target.value)}>
      {options.map(([v,text])=><option key={v} value={v}>{text}</option>)}
    </select>
    <span>{options.find(([v])=>v===value)?.[1]}</span><Icon name="down" size={15}/>
  </label>
}

function Trend({points,id,archived}) {
  const caption=archived?'Évolution de 7 h à 23 h, heure du Québec':'Évolution des '+points.length+' derniers relevés'
  if(points.some(v=>v==null) || Math.min(...points)===Math.max(...points)) return null
  const min=Math.min(...points), range=Math.max(...points)-min
  const path=points.map((v,i)=>[i*100/(points.length-1),34-(v-min)/range*28])
    .map(([x,y],i)=>i?'L'+x+' '+y:'M'+x+' '+y).join(' ')
  return <svg className="trend" viewBox="0 0 100 42" preserveAspectRatio="none" role="img" aria-label={caption}>
    <title>{caption}</title>
    <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop stopColor="currentColor" stopOpacity=".22"/><stop offset="1" stopColor="currentColor" stopOpacity="0"/></linearGradient></defs>
    <path d={path+' L100 42H0Z'} fill={'url(#'+id+')'}/>
    <path d={path} fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>
  </svg>
}

function Overview({rows,archived}) {
  const totals=summary(rows)
  const length=rows.length ? Math.min(...rows.map(h=>h.series?.length || 0)) : 0
  const hourly=length>1 && Array.from({length},(_,i)=>summary(rows,i-length))
  return <section className="metrics" aria-label="Résumé des résultats">
    {metrics.map(([icon,title,color],i)=><article key={title} className={'panel metric '+color}>
      <div><span><Icon name={icon} size={18}/></span>{title}</div>
      <div><strong>{format(totals[i])}{i===0&&totals[i]!=null && <small> %</small>}</strong>
        {hourly && <Trend archived={archived} id={color} points={hourly.map(v=>v[i])}/>}</div>
    </article>)}
  </section>
}

function SaveButton({saved,toggle,h}) {
  const label=(saved?'Retirer des favoris':'Ajouter aux favoris')+' · '+h.name
  return <button className={'save icon'+(saved?' saved':'')} aria-pressed={saved} title={label} aria-label={label}
    onClick={()=>toggle(h.id)}><Icon name="heart" size={19} filled={saved}/></button>
}

function Modal({onClose,children}) {
  const ref=useRef(null)
  useEffect(()=>{
    const dialog=ref.current
    dialog.showModal()
    return ()=>dialog.close()
  },[])
  return <dialog ref={ref} aria-labelledby="dialog-title" onCancel={onClose} onClick={e=>{
    if(e.target===e.currentTarget) onClose()
  }}><div className="modal-content">
    <button className="icon close" onClick={onClose} aria-label="Fermer"><Icon name="close"/></button>{children}
  </div></dialog>
}

function About() {
  return <>
    <h2 id="dialog-title">À propos d’Urgence Québec</h2>
    <p>Ce tableau de bord indépendant présente l’occupation des civières. Ce pourcentage ne prédit pas ton temps d’attente.</p>
    <p>La moyenne donne le même poids à chaque urgence dont le taux est publié. Les totaux excluent les valeurs manquantes, indiquées par un tiret. Tous les filtres s’appliquent aux indicateurs.</p>
    <p>Les seuils de couleur servent à comparer les taux. Les graphiques suivent les relevés successifs conservés sur cet appareil ou, pour l’archive, ceux de 7 h à 23 h.</p>
    <h3>Sources et fréquence</h3>
    <p><a href={sources.urgences}>MSSS, Données Québec</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. Relevé horaire agrégé par <a href="https://patient.quebec/">Temps aux Urgences</a>, consulté toutes les 15 minutes.</p>
    <p>En cas de coupure, le dernier relevé enregistré ou l’<a href="https://github.com/Arephan/quebec-er-wait-times">archive du 19 décembre 2026</a> de <a href="https://sante.handled.tools/donnees">Boussole Santé</a> est affiché avec sa date. Les heures sont celles de Montréal.</p>
    <p>Les distances sont calculées à vol d’oiseau sur cet appareil. La position n’est pas enregistrée. Le plan schématique est indicatif. OpenStreetMap reçoit les demandes de tuiles pour la zone affichée.</p>
    <p>Projet de Guillaume Tremblay et Martin Vézina.</p>
  </>
}

function Hospital({h,report,saved,toggle,status}) {
  const details=[
    ['Patients présents',h.present],['En attente de médecin',h.waiting],
    ['Civières fonctionnelles',h.functional],['Civières occupées',h.occupied],
    ['Sur civière depuis plus de 24 h',h.over24],['Sur civière depuis plus de 48 h',h.over48],
  ]
  return <>
    <span className="sub">{status} · {dateLabel(report.timestamp)}</span>
    <h2 id="dialog-title">{h.name}</h2>
    <p>{[h.address,h.city,h.postalCode].filter(Boolean).join(', ')}</p>
    <div className={'detail-rate '+level(h.rate)}><b>{h.rate==null?'—':h.rate+' %'}</b> Occupation des civières</div>
    <dl>{details.map(([text,value])=><div key={text}><dt>{text}</dt><dd>{format(value)}</dd></div>)}</dl>
    <p>Un tiret indique une donnée non publiée. Le taux d’occupation ne permet pas de prévoir le temps d’attente.</p>
    <div className="row"><a href={'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent([h.name,h.address,h.city,'Québec'].join(', '))} target="_blank" rel="noreferrer">Voir l’adresse sur Google Maps <Icon name="external" size={16}/></a>
      <SaveButton h={h} toggle={toggle} saved={saved}/></div>
  </>
}

export default function App() {
  const [page,setPage]=useState('urgences')
  const [dark,setDark]=useState(()=>stored('uq.dark',false))
  const [favorites,setFavorites]=useState(()=>stored('uq.favorites',[]))
  const [onlySaved,setOnlySaved]=useState(false)
  const [region,setRegion]=useState('')
  const [occupancy,setOccupancy]=useState('')
  const [query,setQuery]=useState('')
  const [sort,setSort]=useState('name')
  const [position,setPosition]=useState(null)
  const [locationState,setLocationState]=useState('')
  const [selected,setSelected]=useState(null)
  const [focus,setFocus]=useState(null)
  const [full,setFull]=useState(false)
  const [mapOnly,setMapOnly]=useState(false)
  const {report,state,refresh}=useReport()
  const list=useRef(null), geoRequest=useRef(0)
  const rows=filterHospitals(report.hospitals,{query,region,occupancy,favorites,onlySaved,position,sort})
  const details=rows.find(h=>h.id===selected)
  useEffect(()=>{ if(selected && selected!=='about' && !details) setSelected(null) },[selected,details])
  const outdated=report.stale || Date.now()-Date.parse(report.timestamp)>2*3600000
  const status=report.archived?'Archive':state==='failed'?'Hors ligne':outdated?'Ancien relevé':'Relevé du'
  useEffect(()=>{list.current?.scrollTo(0,0)},[query,region,occupancy,sort,onlySaved])
  useEffect(()=>{
    if(!full) return
    const escape=e=>{if(e.key==='Escape'&&!selected) setFull(false)}
    window.addEventListener('keydown',escape)
    return ()=>window.removeEventListener('keydown',escape)
  },[full,selected])
  function toggle(id) {
    const next=favorites.includes(id)?favorites.filter(v=>v!==id):[...favorites,id]
    setFavorites(next); save('uq.favorites',next)
    if(onlySaved) setSelected(null)
  }
  function reset() {
    geoRequest.current++
    setOnlySaved(false); setRegion(''); setQuery(''); setOccupancy('')
    setLocationState(''); setPosition(null); setSort('name')
  }
  function locate() {
    if(position) {reset();return}
    const id=++geoRequest.current
    setLocationState('loading')
    const failed=()=>{if(id===geoRequest.current) setLocationState('error')}
    if(!navigator.geolocation) return failed()
    navigator.geolocation.getCurrentPosition(({coords})=>{
      if(id!==geoRequest.current) return
      reset(); setPosition({lat:coords.latitude,lng:coords.longitude}); setSort('near')
    },failed,{timeout:10000})
  }
  return <div className={'app'+(dark?' dark':'')}>
    <header><div className="wrap bar">
      <button className="brand" onClick={()=>{reset();setPage('urgences');setMapOnly(false);setFull(false)}}>
        <img src="/urgence.svg" alt="" width="40" height="40"/>Urgence<span>Québec</span>
      </button>
      <nav>{pages.map(([id,label,icon])=><button key={id} aria-current={page===id?'page':undefined} onClick={()=>setPage(id)}>
        <Icon name={icon} size={19}/>{label}</button>)}</nav>
      <div className="actions">
        <button className="about" aria-label="À propos" onClick={()=>setSelected('about')}><Icon name="info" size={18}/><span>À propos</span></button>
        <button title={dark?'Mode clair':'Mode sombre'} className="icon" onClick={()=>{save('uq.dark',!dark);setDark(!dark)}}><Icon name={dark?'sun':'moon'}/></button>
      </div>
    </div></header>
    {page!=='urgences' ? <Stats key={page} initialRegion={region} page={page}/> :
    <main className="wrap">
      <div className="heading">
        <h1>État des urgences</h1>
        <div className="update" role="status">
          <span className={status==='Relevé du'?'fresh':'past'}>{status}</span>
          <time dateTime={report.timestamp}>{dateLabel(report.timestamp)}</time>
          <button className="icon" title="Actualiser le relevé" aria-label="Actualiser le relevé" disabled={state==='loading'} onClick={refresh}><Icon name="refresh" size={17}/></button>
        </div>
      </div>
      {state==='failed' && <p className="notice" role="status">Relevé en ligne indisponible. Les chiffres affichés sont historiques.</p>}
      {state==='cached'  && <p className="notice" role="status">Le dernier relevé a été consulté il y a moins de cinq minutes. Le site le vérifiera automatiquement.</p>}
      <Overview rows={rows} archived={report.archived}/>
      <div className="filters">
        <label className="search control"><Icon name="search" size={20}/>
          <input type="search" aria-label="Rechercher un hôpital, une ville ou un code postal" placeholder="Hôpital, ville ou code postal" value={query}
            onChange={e=>setQuery(e.target.value)}/></label>
        <Select icon="pin" label="Région" options={regionOptions} value={region} onChange={code=>{
          setRegion(code); setPosition(null);setLocationState('');geoRequest.current++
          if(sort==='near')setSort('name')
        }}/>
        <Select icon="sliders" label="Taux d’occupation" options={levels} value={occupancy} onChange={setOccupancy}/>
        <button className="primary" aria-pressed={!!position} disabled={locationState==='loading'} onClick={locate}>
          <Icon name="locate" size={19}/>{locationState==='loading'?'Localisation…':position?'Quitter la proximité':'Près de moi'}</button>
      </div>
      {locationState==='error'&&<p role="alert">Position indisponible. Autorise la localisation sur HTTPS ou localhost, ou saisis une ville.</p>}
      <div className="mobile-tabs">{['Liste','Carte'].map((v,i)=><button key={v} aria-pressed={mapOnly===!!i} onClick={()=>setMapOnly(!!i)}><Icon name={i?'map':'list'} size={17}/>{v}</button>)}</div>
      <div className={'split'+(mapOnly?' map-only':'')+(rows.length?'':' no-results')}>
        <section className="panel results">
          <div className="list-head">
            <h2 aria-live="polite">{onlySaved?'Favoris':'Urgences'} <small>{rows.length}</small></h2>
            <button className={'icon favorites'+(onlySaved?' saved':'')} aria-label="Afficher mes favoris" title="Mes favoris" aria-pressed={onlySaved}
              onClick={()=>{setOnlySaved(!onlySaved);if(!onlySaved){setRegion('');setQuery('');setOccupancy('')}}}>
              <Icon name="heart" size={18} filled={onlySaved}/></button>
            <Select icon="sort" className="sort" label="Trier par" options={position?[['near','Distance'],...sorts]:sorts} value={sort} onChange={setSort}/>
          </div>
          <div className="entries" ref={list}>
            {!rows.length&&<div className="empty">{onlySaved && !favorites.length?'Clique sur un cœur pour ajouter une urgence à tes favoris.':'Aucune urgence ne correspond à ta recherche.'}
              <button className="primary" onClick={reset}>Voir toutes les urgences</button></div>}
            {rows.map(h=><div className="entry" key={h.id} onMouseEnter={()=>setFocus(h.id)} onMouseLeave={()=>setFocus(null)}>
              <button className="hospital-row" onClick={()=>setSelected(h.id)}>
                <span className="name"><strong>{h.name}</strong><small><Icon name="pin" size={14}/>{h.city}{h.km!=null && ' · '+h.km.toLocaleString('fr-CA',{maximumFractionDigits:1})+' km'}</small></span>
                <span className={'gauge '+level(h.rate)}>{h.rate==null?'—':h.rate+' %'}
                  <span><i style={{width:Math.min(100,(h.rate||0)/2)+'%'}}/></span>
                </span>
              </button>
              <SaveButton h={h} toggle={toggle} saved={favorites.includes(h.id)}/>
            </div>)}
          </div>
        </section>
        {!!rows.length&&<MapPanel rows={rows} focus={focus} position={position} full={full}
          onExpand={()=>setFull(!full)} onOpen={h=>setSelected(h.id)}/>}
      </div>
      <footer><span>Données du <a href={sources.urgences}>MSSS</a> · {report.archived?<a href="https://sante.handled.tools/donnees">Archive Boussole Santé</a>:<a href="https://patient.quebec/">Temps aux Urgences</a>}</span>
        <span>Le taux d’occupation ne prédit pas le temps d’attente.</span></footer>
    </main>}
    {(selected==='about'||details)&&<Modal onClose={()=>setSelected(null)}>
      {details?<Hospital h={details} status={status} report={report} saved={favorites.includes(details.id)} toggle={toggle}/>:<About/>}
    </Modal>}
  </div>
}
