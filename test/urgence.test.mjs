import test from 'node:test'
import assert from 'node:assert/strict'
import { historical, filterHospitals, level, liveReport, summary, distance } from '../src/data/hospitals.mjs'
import { fetchStats, regionalStats, fetchReport } from '../src/data/feeds.mjs'
import { fit, project, move, groupPins } from '../src/data/map.mjs'

const rows = historical.hospitals
const filter = opts => filterHospitals(rows,{query:'',sort:'name',...opts})
const timestamp='2026-12-20T04:00:00Z'

test('Le répertoire associe chaque permis à une position et à 17 heures de relevés',()=>{
  assert.equal(rows.length,120)
  assert.equal(new Set(rows.map(h=>h.id)).size,120)
  assert.equal(new Set(rows.map(h=>h.code)).size,16)
  for(const h of rows) {
    assert.ok(h.lat>=44 && h.lat<63 && h.lng>=-80 && h.lng<-55)
    assert.ok(h.city && h.postalCode)
    assert.equal(h.series.length,17)
    assert.deepEqual(h.series.at(-1),[h.rate,h.present,h.waiting])
  }
})

test('Passer de Montréal à Laval ne conserve pas le permis de Maisonneuve-Rosemont',()=>{
  const h=filter({region:'06',query:'maisonneuve rosemont'})[0]
  assert.equal(h.id,'12934659')
  assert.equal(filter({region:'13',query:h.name}).length,0)
  assert.ok(filter({region:'13'}).every(x=>x.id!==h.id && x.city==='Laval'))
  assert.equal(filter({region:'13',onlySaved:true,favorites:[h.id]}).length,0)
})

test('Recherche sans accents, par ville, par code postal ou acronyme',()=>{
  for(const query of ['H1T2M4','h1t 2m4','hopital maisonneuve','Montréal rosemont'])
    assert.ok(filter({query}).some(h=>h.id==='12934659'))
  assert.equal(filter({query:'CHUM'})[0].id,'51236297')
  assert.ok(filter({query:'rimouski'}).length)
})

test('Taux manquants en dernier dans les deux sens, seuils et favoris',()=>{
  assert.deepEqual([0,84,85,99,100,null].map(level),['low','low','medium','medium','high','unknown'])
  for(const sort of ['asc','desc']) {
    const result=filter({sort})
    assert.equal(result.at(-1).rate,null)
    const rates=rows.map(h=>h.rate).filter(Number.isFinite)
    assert.equal(result[0].rate, sort==='asc'?Math.min(...rates):Math.max(...rates))
  }
  assert.ok(filter({occupancy:'high'}).every(h=>h.rate>=100))
  assert.equal(filter({onlySaved:true,favorites:[rows[0].id]}).length,1)
})

test('Agrégation des valeurs publiées uniquement, avec zéros réels',()=>{
  assert.deepEqual(summary([]),[null,null,null,null])
  assert.deepEqual(summary([{rate:null,present:0,waiting:null},{rate:80,present:8,waiting:0}]),[80,8,0,0])
  assert.deepEqual(summary(rows),summary(rows,16))
})

test('Le flux MSSS donne une date et protège contre la division par zéro',()=>{
  const report=liveReport({msssUpdatedAt:timestamp,hospitals:[
    {id:'12934659',name:'HÔPITAL',emergency:{functionalStretchers:10,occupiedStretchers:14}},
    {id:'1234',name:'Urgence',emergency:{functionalStretchers:0,occupiedStretchers:2}},
  ]})
  assert.equal(report.hospitals[0].rate,140)
  assert.equal(report.hospitals[0].code,'06')
  assert.equal(report.hospitals[1].rate,null)
  assert.throws(()=>liveReport({hospitals:[]}))
  assert.throws(()=>liveReport({msssUpdatedAt:timestamp,hospitals:[]}))
})

test('Le tri de proximité commence par la position choisie',()=>{
  const position=rows[41]
  assert.equal(distance(position,position),0)
  assert.equal(filter({position,sort:'near'})[0].km,0)
  assert.ok(distance(position,rows[0])>1)
})

test('Cadrage sur ordinateur et téléphone, déplacement et regroupement',()=>{
  for(const [width,height] of [[350,450],[670,530]]) {
    for(const list of [rows,filter({region:'06'}),[rows[3]]]) {
      const view=fit(list,width,height)
      const [x,y]=project(view,view.zoom)
      for(const h of list) {
        const [px,py]=project(h,view.zoom)
        assert.ok(Math.abs(px-x)<width/2 && Math.abs(py-y)<height/2)
      }
      const [a,b]=project(move(view,10,20),view.zoom)
      assert.ok(Math.abs(a-x+10)<1e-5 && Math.abs(b-y+20)<1e-5)
    }
  }
  assert.equal(groupPins([{x:1,y:1},{x:2,y:2},{x:91,y:99}]).length,2)
})

test('Repli sur le point de terminaison public si le site est statique',async t=>{
  const fetch=t.mock.method(globalThis,'fetch', async url=>{
    if(url.startsWith('/')) return new Response('Page HTML')
    return Response.json({msssUpdatedAt:timestamp,hospitals:[
      {id:'12934659',name:'Hôpital',emergency:{occupancyPct:106}},
    ]})
  })
  const report=await fetchReport(new AbortController().signal)
  assert.equal(report.hospitals[0].rate,106)
  assert.equal(fetch.mock.callCount(),2)
})

test('Chirurgie par région et dernière période disponible dans les données, sans date fixe',async t=>{
  const records=[
    {Region:'RSS06',Periode:'2324-P10',Total:1},
    {Region:'RSS06',Periode:'2526-P9',Total:2},
    {Region:'RSS06',Periode:'2526-P10',Total:3,Delais_d_attente:'0 à 6 mois'},
    {Region:'RSS13',Periode:'2627-P01',Total:4},
  ]
  t.mock.method(globalThis,'fetch',async()=>Response.json({result:{records}}))
  const data=await fetchStats('chirurgies',new AbortController().signal)
  const report=regionalStats(data,'06')
  assert.equal(report.period,'2526-P10')
  assert.equal(report.records.length,1)
  assert.equal(report.records[0].delaisdattente,'0 à 6 mois')
  assert.equal(regionalStats(data,'05').records.length,0)
})

test('Rapport des naissances filtré selon le code de région et les libellés MED-ÉCHO',async t=>{
  const records=[{REGION:'13 - Laval',PERIODE:'2024-2025',NBR_NAISS_VIVANT:12}]
  t.mock.method(globalThis,'fetch',async()=>Response.json({result:{records}}))
  const data=await fetchStats('naissances',new AbortController().signal)
  assert.equal(regionalStats(data,'13').records[0].nbrnaissvivant,12)
})

test('Séries locales dédoublonnées, sans raccorder une archive au direct',async()=>{
  const {appendReading}=await import('../src/data/hospitals.mjs')
  const report={timestamp,hospitals:[{id:rows[0].id,rate:95,present:50,waiting:10}]}
  const first=appendReading(historical,report)
  const second=appendReading(first,{...report,timestamp:'2026-12-20T05:00:00Z'})
  assert.equal(first.hospitals[0].series.length,1)
  assert.equal(second.hospitals[0].series.length,2)
  assert.equal(appendReading(second,second).hospitals[0].series.length,2)
  assert.equal(appendReading(second,{...report,timestamp:'2026-12-21T13:00:00Z'}).hospitals[0].series.length,1)
})
