export const initial = { lat:45.53, lng:-73.62, zoom:11 }

export function project({lat,lng}, zoom) {
  const scale = 256 * 2 ** zoom
  return [(lng + 180) / 360 * scale, (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * scale]
}

export function move(view, x, y) {
  const [cx,cy] = project(view, view.zoom)
  const scale = 256 * 2 ** view.zoom
  return {
    zoom:view.zoom,
    lng: Math.min(-55, Math.max(-82, (cx-x) / scale * 360 - 180)),
    lat: Math.min(63, Math.max(43, Math.atan(Math.sinh(Math.PI * (1 - 2 * (cy-y)/scale))) * 180 / Math.PI)),
  }
}

export function fit(rows, width, height) {
  if (!rows.length) return initial
  const xs = rows.map(h => h.lng), ys = rows.map(h => h.lat)
  const left = Math.min(...xs), right = Math.max(...xs)
  const top = Math.max(...ys), bottom = Math.min(...ys)
  let zoom = 14
  while (zoom > 4) {
    const [x,y] = project({lng:left,lat:top}, zoom)
    const [x2,y2] = project({lng:right,lat:bottom}, zoom)
    if (x2-x <= width-86 && y2-y <= height-150) break
    zoom--
  }
  const [x1,y1]=project({lng:left,lat:top},zoom)
  const [x2,y2]=project({lng:right,lat:bottom},zoom)
  return move({lat:top,lng:left,zoom},(x1-x2)/2,(y1-y2)/2)
}

export function groupPins(points) {
  const groups = []
  for (const p of points) {
    const prior = groups.find(g => Math.abs(g.x-p.x)<55 && Math.abs(g.y-p.y)<38)
    if (prior) prior.rows.push(p)
    else groups.push({x:p.x,y:p.y,rows:[p]})
  }
  return groups
}
