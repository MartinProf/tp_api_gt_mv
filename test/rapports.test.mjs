import test from 'node:test'
import assert from 'node:assert/strict'
import { fetchStats } from '../src/data/feeds.mjs'
import { birthPercentage, sortBirthRows, cleanRecord, periodLabel, periodsFor, reportGroups, reportCsv } from '../src/data/reports.mjs'

const csv = [
  'Période;Région;Délais_d_attente;Chirurgie_generale;Total',
  '2526-P13;RSS06;0 à 6 mois;41;405',
  '2627-P01;RSS06;"0 à 6 mois";37;401',
  '2627-P01;RSS06;"6 à 12 mois";22;90',
  '2627-P01;RSS06;"1 an et plus";11;32',
  '2526-P13;13 - Laval;0 à 6 mois;26;207',
].join('\r\n')

test('Par défaut, chaque région a son dernier relevé et conserve tous ses délais',()=>{
  const rows=reportCsv(csv,'chirurgies')
  const groups=reportGroups(rows)
  assert.deepEqual(groups.map(g=>[g.name,g.period,g.records.length]),[
    ['Montréal','2627-P01',3],['Laval','2526-P13',1],
  ])
  assert.deepEqual(periodsFor(rows),['2627-P01','2526-P13'])
  assert.equal(periodLabel('2627-P01'),'2026–2027 · période 01')
  assert.equal(periodLabel('2526-P13'),'2025–2026 · période 13')
})

test('Une période précise ne remplace jamais les valeurs manquantes par une autre période',()=>{
  const rows=reportCsv(csv,'chirurgies')
  assert.deepEqual(reportGroups(rows,'','2627-P01').map(g=>g.records.length),[3,0])
  assert.equal(reportGroups(rows,'06','2526-P13')[0].records[0].total,'405')
  assert.deepEqual(reportGroups(rows,'10'),[])
})

test('CSV plus récent que l’API, sans doublons pour la même région et période', async t=>{
  t.mock.method(globalThis,'fetch',async url=>{
    if (url.endsWith('.csv')) return new Response(csv)
    return Response.json({result:{records:[
      {Region:'RSS06',Periode:'2526-P13',Delais_d_attente:'0 à 6 mois',Total:99},
      {Region:'RSS03',Periode:'2627-P02',Delais_d_attente:'0 à 6 mois',Total:21},
    ]}})
  })
  const data=await fetchStats('chirurgies',new AbortController().signal)
  assert.equal(data.length,6)
  assert.equal(reportGroups(data,'06','2526-P13')[0].records[0].total,'405')
  assert.deepEqual(reportGroups(data).map(g=>g.period),['2627-P02','2627-P01','2526-P13'])
})

test('API paginée et CSV inaccessible, la dernière page est prise en compte', async t=>{
  t.mock.method(globalThis,'fetch',async url=>{
    if (url.endsWith('.csv')) return new Response('<html>Indisponible</html>')
    const offset = new URL(url,'http://localhost').searchParams.get('offset')
    return Response.json({result:{total:2,records:[
      {Region:'RSS01',Periode:offset==='0'?'2526-P13':'2627-P1',Delais_d_attente:'0 à 6 mois',Total:2},
    ]}})
  })
  const data=await fetchStats('chirurgies',new AbortController().signal)
  assert.equal(data.length,2)
  assert.equal(reportGroups(data)[0].period,'2627-P01')
})

test('Seul le fichier ministériel répond, y compris avec un en-tête accentué en Windows-1252',async t=>{
  t.mock.method(globalThis,'fetch',async url=>{
    if (url.endsWith('.csv')) return new Response(Buffer.from(csv,'latin1'))
    throw Error('API inaccessible')
  })
  const data=await fetchStats('chirurgies',new AbortController().signal)
  assert.equal(reportGroups(data)[0].records[0].delaisdattente,'0 à 6 mois')
})

test('Les naissances couvrent toutes les régions présentes sans ajouter le total provincial',()=>{
  const rows=['01 - Bas-Saint-Laurent','Laval','17 Nunavik','18 - Terres-Cries-de-la-Baie-James','Total Québec']
    .map(REGION=>cleanRecord({REGION,PERIODE:'2025-2026',NBR_NAISS_VIVANT:3}))
  assert.deepEqual(reportGroups(rows).map(g=>g.code),['01','13','17','18'])
})

test('Capitale-Nationale en mode hors ligne, trois relevés SIMASS cohérents',async()=>{
  const { archive,surgeryWithBackup }=await import('../src/data/surgery.mjs')
  const rows=surgeryWithBackup()
  assert.equal(reportGroups(archive).length,16)
  const [capital]=reportGroups(rows,'03')
  assert.equal(capital.name,'Capitale-Nationale')
  assert.equal(capital.period,'2627-P08')
  assert.deepEqual(capital.records.map(r=>r.total),[11831,2478,328])
  assert.ok(capital.records.every(r=>r.archiveDate==='2026-11-14'))
  assert.deepEqual(reportGroups(rows,'03','2627-P07')[0].records.map(r=>r.total),[12368,2648,387])
  assert.deepEqual(reportGroups(rows,'03','2627-P06')[0].records.map(r=>r.total),[12582,2712,379])
  assert.equal(reportGroups(rows,'01','2627-P08')[0].records.length,2)
  const complete=archive.filter(r=>r.archiveSource==='index')
  assert.equal(complete.length,133)
  for(const {total,...row} of complete) {
    const values=Object.values(row).filter(Number.isFinite)
    assert.equal(values.length,10)
    assert.equal(values.reduce((sum,n)=>sum+n,0),total)
  }
})

test('Données Québec RSS04, PeriodeAttente et les trois délais renvoyés hors ordre',async t=>{
  const records=[
    {_id:10,PeriodeAttente:'1920-P12',Delais_d_attente:'6 à 12 mois',Region:'RSS04',Chirurgie_generale:'29',ORL_chirurgie_cervico_faciale:'6',Total:'257'},
    {_id:11,PeriodeAttente:'1920-P12',Delais_d_attente:"Plus d'1 an",Region:'RSS04',Chirurgie_generale:'0',ORL_chirurgie_cervico_faciale:'0',Total:'10'},
    {_id:9,PeriodeAttente:'1920-P12',Delais_d_attente:'0 à 6 mois',Region:'RSS04',Chirurgie_generale:'892',ORL_chirurgie_cervico_faciale:'313',Total:'4547'},
  ]
  t.mock.method(globalThis,'fetch',async url=>{
    if (url.endsWith('.csv')) return new Response('',{status:503})
    const q=new URL(url,'http://localhost').searchParams.get('q')
    if (q!=='RSS04') return new Response('',{status:503})
    return Response.json({success:true,result:{records,total:3}})
  })
  const rows=await fetchStats('chirurgies',new AbortController().signal)
  const [region]=reportGroups(rows,'04')
  assert.equal(region.name,'Mauricie et Centre-du-Québec')
  assert.equal(region.period,'1920-P12')
  assert.deepEqual(region.records.map(r=>r.delaisdattente),['0 à 6 mois','6 à 12 mois','Plus de 1 an'])
  assert.deepEqual(region.records.map(r=>r.total),['4547','257','10'])
  assert.deepEqual(region.records.map(r=>r.orlchirurgiecervicofaciale),['313','6','0'])
})

test('Mauricie, le dernier relevé complet reste disponible sans connexion et le CSV peut le remplacer',async()=>{
  const {archiveLink,surgeryWithBackup}=await import('../src/data/surgery.mjs')
  const rows=surgeryWithBackup()
  const [region]=reportGroups(rows,'04','','total')
  assert.equal(region.period,'2627-P01')
  assert.deepEqual(region.records.map(r=>r.total),[5292,1662,309])
  assert.ok(region.records.every(r=>r.archiveDate==='2026-05-02'))
  assert.equal(archiveLink('index',region.period),'https://www.indexsante.ca/chirurgies/periode-financiere-P01-2026-2027.php')
  assert.deepEqual(reportGroups(rows,'04','2627-P08')[0].records,[])
  const fresh=reportCsv('PeriodeAttente;Delais_d_attente;Region;Total\n2627-P09;0 à 6 mois;RSS04;18','chirurgies')
  const [updated]=reportGroups(surgeryWithBackup(fresh),'04')
  assert.equal(updated.period,'2627-P09')
  assert.equal(updated.records[0].total,'18')
  assert.equal(updated.records[0].archiveDate,undefined)
})

test('Nord-du-Québec, le total ministériel est reconnu dans le CSV même sans détail par spécialité',async t=>{
  const {surgeryWithBackup}=await import('../src/data/surgery.mjs')
  t.mock.method(globalThis,'fetch',async url=>{
    if (url.endsWith('.csv')) return new Response(
      'Region;Periode;Delais_d_attente;Total_general\nRSS10;2627-P08;0 à 6 mois;98\nRSS10;2627-P08;6 à 12 mois;0')
    return Response.json({result:{records:[{Region:'RSS10',Periode:'2627-P08',Delais_d_attente:'0 à 6 mois',Total_general:100}]}})
  })
  const fresh=await fetchStats('chirurgies',new AbortController().signal)
  const [north]=reportGroups(surgeryWithBackup(fresh),'10','','total')
  assert.equal(north.name,'Nord-du-Québec')
  assert.equal(north.period,'2627-P08')
  assert.deepEqual(north.records.map(r=>r.total),['98','0'])
  assert.equal(cleanRecord({Total:0,Total_general:9}).total,0)
  assert.equal(cleanRecord({Total:'',Total_general:0}).total,0)
})

test('La requête ciblée RSS10 récupère le Nord-du-Québec quand le rapport général est incomplet',async t=>{
  t.mock.method(globalThis,'fetch',async url=>{
    if (url.endsWith('.csv')) return new Response(csv+'\r\n2526-P13;RSS10;0 à 6 mois;7;12')
    const q=new URL(url,'http://localhost').searchParams.get('q')
    if (q!=='RSS10') return new Response('',{status:503})
    const sample={Periode:'2627-P09',Delais_d_attente:'0 à 6 mois',Total_general:17}
    return Response.json({result:{records:[
      {...sample,Region:'RSS10'},{...sample,Region:'RSS10',Periode:'2526-P13'},{...sample,Region:'RSS01'},
    ]}})
  })
  const rows=await fetchStats('chirurgies',new AbortController().signal)
  assert.equal(rows.length,7)
  assert.equal(reportGroups(rows,'10')[0].records[0].total,17)
  assert.equal(reportGroups(rows,'10','2526-P13')[0].records[0].total,'12')
  assert.deepEqual(reportGroups(rows,'01'),[])
})

test('Nord-du-Québec hors ligne, les archives partielles restent séparées par période et indicateur',async()=>{
  const {archive}=await import('../src/data/surgery.mjs')
  const [total]=reportGroups(archive,'10','','total')
  assert.equal(total.period,'2627-P04')
  assert.deepEqual(total.records.map(r=>r.total),[75,2,1])
  assert.deepEqual(total.records.map(r=>r.obstetriqueetgynecologie),[19,1,0])
  assert.deepEqual(total.records.map(r=>r.orlchirurgiecervicofaciale),[5,0,1])
  assert.ok(total.records.every(r=>r.chirurgiegenerale===null && r.archiveSource==='omicron'))
  const [general]=reportGroups(archive,'10','','chirurgiegenerale')
  assert.equal(general.period,'2627-P08')
  assert.deepEqual(general.records.map(r=>r.chirurgiegenerale),[63,0,0])
  assert.ok(general.records.every(r=>r.total===null && r.archiveSource==='boussole'))
  assert.deepEqual(reportGroups(archive,'10','2627-P08','total')[0].records,general.records)
  assert.deepEqual(reportGroups(archive,'10','2627-P07','total')[0].records,[])
})

test('Relevé public récent puis panne des deux services, la copie locale reste consultable',async t=>{
  const {surgeryWithBackup}=await import('../src/data/surgery.mjs')
  const storage=new Map()
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    setItem:(k,v)=>storage.set(k,v), getItem:k=>storage.get(k),
  }})
  t.after(()=>{
    if(descriptor) Object.defineProperty(globalThis,'localStorage',descriptor)
    else delete globalThis.localStorage
  })
  const sample=cleanRecord({Région:'RSS03',Période:'2627-P09',Délai:'0 à 6 mois',Total:15})
  const [online]=reportGroups(surgeryWithBackup([sample]),'03')
  assert.equal(online.period,'2627-P09')
  assert.equal(online.records[0].cached,undefined)
  t.mock.method(globalThis,'fetch',async()=>new Response('Erreur',{status:503}))
  await assert.rejects(fetchStats('chirurgies',new AbortController().signal),/CSV .*503.*API .*503/)
  const [offline]=reportGroups(surgeryWithBackup(),'03')
  assert.equal(offline.period,'2627-P09')
  assert.equal(offline.records[0].cached,true)
  assert.equal(offline.records[0].total,15)
  assert.equal(reportGroups(surgeryWithBackup(),'03','2627-P08')[0].records.length,3)
})

test('Un fichier avec séparateur, libellés différents et apostrophe reste lisible',async t=>{
  t.mock.method(globalThis,'fetch',async url=>url.endsWith('.csv')
    ? new Response("\uFEFFsep=;\r\nPériode financière;Code RSS;Délai d'attente;Total\r\n2026-2027 P8;03;0-6 mois;42")
    : new Response('<html>Service indisponible</html>'))
  const data=await fetchStats('chirurgies',new AbortController().signal)
  assert.equal(data[0].delaisdattente,'0 à 6 mois')
  assert.equal(data[0].periode,'2627-P08')
  assert.equal(data[0].total,'42')
})

test('S15 distingue les accouchements des naissances, y compris les naissances multiples',()=>{
  const row=cleanRecord({
    NBR_ACCOUCH_ET_CESARIEN:'1 000', NBR_CESARIENNES:'254',
    NBR_NAISS_VIVANT:1017, NBR_MORTINAISSANC:3,
  })
  assert.equal(birthPercentage(row,'nbraccouchetcesarien'),null)
  assert.equal(birthPercentage(row,'nbrcesariennes'),'25,4 %')
  assert.equal(birthPercentage(row,'nbrnaissvivant'),'99,71 %')
  assert.equal(birthPercentage(row,'nbrmortinaissanc'),'0,29 %')
})

test('S15 ne calcule pas de pourcentage si la base est nulle, incohérente ou manquante',()=>{
  for (const total of [0,'',null,undefined,'*',3]) {
    assert.equal(birthPercentage({nbrcesariennes:4,nbraccouchetcesarien:total},'nbrcesariennes'),null)
  }
  assert.equal(birthPercentage({nbrnaissvivant:12,nbrmortinaissanc:'ND'},'nbrnaissvivant'),null)
  assert.equal(birthPercentage({nbrnaissvivant:0,nbrmortinaissanc:0},'nbrmortinaissanc'),null)
  assert.equal(birthPercentage({nbrnaissvivant:12,nbrmortinaissanc:0},'nbrmortinaissanc'),'0 %')
})

test('S15 distingue une proportion très faible d’un zéro réel',()=>{
  const row={nbrnaissvivant:30000,nbrmortinaissanc:1}
  assert.equal(birthPercentage(row,'nbrmortinaissanc'),'< 0,01 %')
  assert.equal(birthPercentage(row,'nbrnaissvivant'),'> 99,99 %')
})

test('Tri S15 par effectif ou proportion dans les deux sens, absences en dernier',()=>{
  const rows=[
    {row:{nbraccouchetcesarien:1000,nbrcesariennes:80}},
    {row:{nbraccouchetcesarien:100,nbrcesariennes:20}},
    {row:{nbraccouchetcesarien:200,nbrcesariennes:0}},
    {row:{nbraccouchetcesarien:100,nbrcesariennes:null}},
  ]
  const ordered=(unit,direction)=>sortBirthRows(rows,{unit,direction},item=>({
    row:item.row,field:'nbrcesariennes',
  })).map(item=>item.row.nbrcesariennes)
  assert.deepEqual(ordered('count','ascending'),[0,20,80,null])
  assert.deepEqual(ordered('count','descending'),[80,20,0,null])
  assert.deepEqual(ordered('percent','ascending'),[0,80,20,null])
  assert.deepEqual(ordered('percent','descending'),[20,80,0,null])
  assert.deepEqual(rows.map(item=>item.row.nbrcesariennes),[80,20,0,null])
})

test('Le tri utilise les proportions avant arrondi et conserve les ex æquo',()=>{
  const rows=[1,2,3].map(n=>({nbrmortinaissanc:n,nbrnaissvivant:n*100000}))
  rows[1].nbrnaissvivant=150000
  const ordered=sortBirthRows(rows,{unit:'percent',direction:'descending'},row=>({row,field:'nbrmortinaissanc'}))
  assert.deepEqual(ordered.map(r=>r.nbrmortinaissanc),[2,1,3])
})

test('Tri alphabétique des types de soins avec accents et données absentes',()=>{
  const rows=['Soins','Établissement',null,'Ambulatoire'].map(typedesoins=>({row:{typedesoins}}))
  const order=direction=>sortBirthRows(rows,{unit:'care',direction}).map(item=>item.row.typedesoins)
  assert.deepEqual(order('ascending'),['Ambulatoire','Établissement','Soins',null])
  assert.deepEqual(order('descending'),['Soins','Établissement','Ambulatoire',null])
})
