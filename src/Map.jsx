import React, { useEffect, useRef, useState } from 'react'
import { fit, groupPins, initial, move, project } from './data/map.mjs'
import { level } from './data/hospitals.mjs'
import Icon from './Icon'

// Repères schématiques du sud du Québec, pour garder une vue utilisable hors ligne.
// Les positions des urgences sont projetées séparément depuis le répertoire du MSSS.
const river = [[-80,44],[-76,44.25],[-75,44.95],[-74.24,45.3],[-73.97,45.37],[-73.83,45.39],[-73.68,45.418],[-73.58,45.419],[-73.53,45.46],[-73.531,45.51],[-73.49,45.57],[-73.47,45.61],[-73.44,45.656],[-73.435,45.706],[-73.24,45.86],[-73.12,46.04],[-72.56,46.33],[-71.9,46.55],[-71.26,46.75],[-71.12,46.82],[-70.73,47.04],[-69.7,47.77],[-68.4,48.67],[-66,49.11],[-61,49.6]]
const channels = [
  [[-74.27,45.45],[-74,45.405],[-73.88,45.41],[-73.88,45.49],[-73.853,45.515],[-73.787,45.514],[-73.76,45.524],[-73.708,45.53],[-73.668,45.548],[-73.63,45.576],[-73.6,45.606],[-73.57,45.636],[-73.515,45.69],[-73.43,45.71]],
  [[-73.875,45.45],[-73.87,45.547],[-73.835,45.568],[-73.8,45.59],[-73.767,45.616],[-73.719,45.628],[-73.635,45.67],[-73.56,45.694],[-73.457,45.705]],
  [[-78,46.1],[-76,45.5],[-75.72,45.41],[-74.5,45.63],[-74.21,45.55],[-73.97,45.47],[-73.876,45.485]],
  [[-73.37,45],[-73.28,45.39],[-73.2,45.57],[-73.17,45.93],[-73.12,46.04]],
]
const roads = [
  [[-75.7,45.4],[-73.97,45.39],[-73.82,45.459],[-73.743,45.478],[-73.68,45.494],[-73.659,45.512],[-73.614,45.55],[-73.59,45.59],[-73.54,45.65],[-73.47,45.716],[-72.56,46.35],[-71.25,46.8]],
  [[-74.3,46.3],[-73.86,45.77],[-73.733,45.61],[-73.7,45.56],[-73.66,45.514],[-73.617,45.466],[-73.57,45.465],[-73.531,45.46],[-73.46,45.43],[-73.3,45.37],[-71.9,45.39]],
  [[-74.1,45.37],[-73.86,45.444],[-73.78,45.45],[-73.725,45.445],[-73.653,45.447],[-73.617,45.466],[-73.57,45.495],[-73.555,45.515],[-73.512,45.588],[-73.47,45.59],[-73.34,45.58],[-72.48,45.87],[-71.16,46.75]],
  [[-73.75,45.46],[-73.72,45.5],[-73.733,45.565],[-73.704,45.588],[-73.64,45.61],[-73.594,45.605],[-73.54,45.598],[-73.51,45.59]],
  [[-73.565,45.516],[-73.53,45.526],[-73.49,45.522],[-73.378,45.513]],
  [[-73.84,45.59],[-73.774,45.56],[-73.726,45.54],[-73.68,45.494]],
  [[-73.93,45.62],[-73.77,45.64],[-73.67,45.685],[-73.56,45.703],[-73.48,45.747]],
]
const towns = [
  ['Montréal',-73.614,45.522,6],['Laval',-73.707,45.589,9],['Longueuil',-73.452,45.515,9],
  ['Brossard',-73.46,45.445,10],['Boucherville',-73.429,45.592,10],['Terrebonne',-73.622,45.69,10],
  ['Pointe-Claire',-73.8,45.448,10],['Saint-Laurent',-73.697,45.499,11],['LaSalle',-73.627,45.438,11],
  ['Saint-Eustache',-73.9,45.57,10],['Saint-Jérôme',-74,45.78,8],['Repentigny',-73.46,45.74,9],
  ['Québec',-71.22,46.81,5],['Sherbrooke',-71.89,45.4,6],['Gatineau',-75.7,45.43,6],
  ['Trois-Rivières',-72.55,46.34,7],['Saguenay',-71.06,48.43,6],['Rimouski',-68.52,48.45,6],
  ['Val-d’Or',-77.78,48.1,6],['Sept-Îles',-66.38,50.22,6],['Gaspé',-64.48,48.83,6],
]

function Diagram({ point, zoom }) {
  const coords = ([lng,lat]) => point({lng,lat})
  const line = points => points.map(p => coords(p).join(',')).join(' ')
  const scale = 2 ** (zoom-11)
  return <svg className="diagram" width="100%" height="100%" aria-hidden="true">
    <defs>
      <pattern id="blocks" width="74" height="58" patternUnits="userSpaceOnUse" patternTransform="rotate(-32)">
        <path d="M0 0H74V58H0ZM0 14H74M0 28H74M0 42H74M19 0V58M52 0V58" fill="none" stroke="var(--street)" strokeWidth="1.8"/>
        <path d="M0 0H74V58" fill="none" stroke="var(--street)" strokeWidth="5"/>
      </pattern>
    </defs>
    {zoom >= 10 && <rect width="100%" height="100%" fill="url(#blocks)"/>}
    {[[ -73.6,45.503,14,19],[-73.588,45.561,8,11],[-73.573,45.59,14,9],[-73.717,45.514,17,9],[-73.69,45.53,10,8],[-73.63,45.606,12,7],[-73.455,45.533,19,12],[-73.788,45.496,41,21],[-73.644,45.49,13,6],[-73.735,45.437,15,9],[-73.535,45.62,12,11],[-73.49,45.445,28,10]].map(([lng,lat,w,h]) => {
      const [x,y] = point({lng,lat})
      return <rect key={lng} transform={`translate(${x} ${y}) rotate(-32)`} x={-w*scale} y={-h*scale} rx={5*scale} width={w*2*scale} height={h*2*scale} fill="var(--park)"/>
    })}
    <g fill="none" stroke="var(--water)" strokeLinejoin="round">
      <polyline points={line(river)} strokeWidth={Math.max(5,scale*34)}/>
      {channels.map((r,i) => <polyline key={i} points={line(r)} strokeWidth={Math.max(2,scale*8)}/>)}
      {[[ -73.796,45.388,110,44],[-73.966,45.47,148,42],[-72.85,46.19,145,65],[-68,49,1100,270],[-62,49,3400,1900]].map(([lng,lat,rx,ry])=>{
        const [x,y]=point({lng,lat})
        return <ellipse key={lng} cx={x} cy={y} rx={rx*scale} ry={ry*scale} fill="var(--water)"/>
      })}
    </g>
    {roads.map((r,i)=><g key={i} fill="none" strokeLinejoin="round">
      <polyline points={line(r)} stroke="var(--line)" strokeWidth={zoom>=10?6:3}/>
      <polyline points={line(r)} stroke="var(--road)" strokeWidth={zoom>=10?4:2}/>
    </g>)}
    {towns.filter(t=>zoom>=t[3]).map(([town,lng,lat])=>{
      const [x,y]=point({lng,lat})
      return <text key={town} x={x} y={y} fontSize={town==='Montréal'?21:14}>{town}</text>
    })}
  </svg>
}

function Tiles({ origin, size, zoom, onFail }) {
  const tiles = []
  for(let i=Math.floor(origin[0]/256);i*256<origin[0]+size.width;i++){
    for(let j=Math.floor(origin[1]/256);j*256<origin[1]+size.height;j++){
      const key = [zoom,i,j].join('/')
      tiles.push(<img key={key} alt="" draggable={false} width="256" height="256"
        src={'https://tile.openstreetmap.org/'+key+'.png'} onError={onFail}
        style={{left:i*256-origin[0],top:j*256-origin[1]}}/>)
    }
  }
  return <div className="tiles">{tiles}</div>
}

export default function MapPanel({ rows, onOpen, focus, position, full, onExpand }) {
  const ref=useRef(null), drag=useRef(null)
  const [size,setSize]=useState({width:600,height:540})
  const [manual,setManual]=useState(null)
  const [detail,setDetail]=useState(true)
  const [visible,setVisible]=useState(false)
  const [group,setGroup]=useState(null)
  const pins=rows.filter(h=>Number.isFinite(h.lat)&&Number.isFinite(h.lng))
  const key=pins.map(p=>p.id).sort().join()+'|'+position?.lat+'|'+position?.lng
  useEffect(()=>{
    const observer=new ResizeObserver(([entry])=>{
      setVisible(entry.contentRect.width>0)
      if(entry.contentRect.width>0) setSize(entry.contentRect)
    })
    observer.observe(ref.current)
    return ()=>observer.disconnect()
  },[])
  useEffect(()=>{ setManual(null); setGroup(null) },[key])
  const nearby = position && pins.length ? [position, ...[...pins].sort((a,b)=>a.km-b.km).slice(0,4)] : pins
  const view=manual || fit(nearby,size.width,size.height)
  const {zoom}=view
  const [cx,cy]=project(view,zoom)
  const origin=[cx-size.width/2,cy-size.height/2]
  const point=h=>project(h,zoom).map((v,i)=>v-origin[i])
  const groups=groupPins(pins.map(h=>{
    const [x,y]=point(h)
    return {...h,x,y}
  }).filter(p=>p.x>-12 && p.x<size.width+12 && p.y>0 && p.y<size.height))
  function adjust(delta) {
    setManual({...view,zoom:Math.min(17,Math.max(4,zoom+delta))})
    setGroup(null)
  }
  function start(e) {
    if(e.target.closest('button,a,.group') || e.button!==0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current={x:e.clientX,y:e.clientY,view}
    setGroup(null)
  }
  function pan(e) {
    const d=drag.current
    if(!d || !e.currentTarget.hasPointerCapture(e.pointerId)) return
    setManual(move(d.view,e.clientX-d.x,e.clientY-d.y))
  }
  const detailed=detail && visible
  return <section ref={ref} aria-label="Carte des urgences" className={'map panel'+(full?' expanded':'')}
    onPointerDown={start} onPointerMove={pan} onLostPointerCapture={()=>drag.current=null}>
    <Diagram point={point} zoom={zoom}/>
    {detailed && <Tiles origin={origin} size={size} zoom={zoom} onFail={()=>setDetail(false)}/>}
    {position && <span className="me" style={{left:point(position)[0],top:point(position)[1]}}/>}
    {groups.map(({rows:items,x,y})=>{
      const h=items[0], many=items.length>1, active=items.some(p=>p.id===focus)
      const title=many?items.length+' urgences dans ce secteur':h.name+' · '+(h.rate==null?'Taux non publié':h.rate+' %')
      return <button key={h.id} title={title} aria-label={title}
        className={'marker '+(many?'cluster':level(h.rate))+(active?' focused':'')}
        style={{left:x,top:y}} onClick={()=>many?setGroup(items.map(p=>p.id)):onOpen(h)}>
        {many?<><Icon name="hospital" size={14}/>{items.length}</>:h.rate==null?'—':h.rate+' %'}
      </button>
    })}
    <div className="map-tools">
      <button title={full?'Réduire la carte':'Agrandir la carte'} onClick={onExpand}><Icon name={full?'close':'expand'}/></button>
      <button title="Recentrer sur les résultats" onClick={()=>{setManual(fit(pins,size.width,size.height));setGroup(null)}}><Icon name="locate"/></button>
      <div><button title="Zoom avant" disabled={zoom>=17} onClick={()=>adjust(1)}><Icon name="plus"/></button>
      <button title="Zoom arrière" disabled={zoom<=4} onClick={()=>adjust(-1)}><Icon name="minus"/></button></div>
    </div>
    <button className="layers" onClick={()=>setDetail(!detail)}><Icon name="layers" size={16}/>{detail?'Vue simplifiée':'Plan détaillé'}</button>
    {group && <div className="group"><div className="row"><strong>Dans ce secteur</strong>
      <button title="Fermer" onClick={()=>setGroup(null)}><Icon name="close" size={17}/></button></div>
      {rows.filter(h=>group.includes(h.id)).map(h=><button key={h.id} onClick={()=>{setGroup(null);onOpen(h)}}>{h.name}<b className={level(h.rate)}>{h.rate==null?'—':h.rate+' %'}</b></button>)}</div>}
    <div className="legend"><span className="low">Moins de 85 %</span><span className="medium">85 à 99 %</span><span className="high">100 % et plus</span></div>
    <small className="credit">{detailed ? <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© contributeurs OpenStreetMap</a> : 'Vue schématique · positions GPS des urgences'}</small>
  </section>
}
