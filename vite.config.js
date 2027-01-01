import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const proxy = {
  '^/api/urgences$': {
    target: 'https://patient.quebec', changeOrigin: true,
    rewrite: () => '/api/public/v1/urgences',
  },
  '^/api/naissances[.]csv$': {
    target: 'https://www.donneesquebec.ca', changeOrigin: true,
    rewrite: () => '/recherche/dataset/cbb3329b-11c3-4340-b145-7de0b31d3a7d/resource/1f36323b-c29d-4e51-a0e1-39c44fcc9b62/download/s15-distribution-accouchements-region-de-traitement.csv',
  },
  '^/api/chirurgies[.]csv$': {
    target: 'https://www.msss.gouv.qc.ca', changeOrigin: true,
    rewrite: () => '/professionnels/statistiques/documents/chirurgie/Chirurgie_ListeAttente.csv',
  },
  '^/api/statistiques[?]': {
    target: 'https://www.donneesquebec.ca', changeOrigin: true,
    rewrite: path => '/recherche/api/3/action/datastore_search' + path.slice(path.indexOf('?')),
  },
}

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, open: true, proxy },
  preview: { port: 4173, proxy },
  build: { sourcemap: true },
})
