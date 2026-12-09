import { defineConfig, loadEnv } from 'vite'
import { criarApiFalsa } from './api-falsa/orcamentos.js'

// "npm run dev:falso": responde /api/orcamentos... com a API falsa (em memória),
// sem precisar da API C# nem do banco. Só existe no servidor de dev, nunca no build.
function apiFalsa() {
  const falsa = criarApiFalsa()
  return {
    name: 'api-falsa-orcamentos',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url.startsWith('/api/orcamentos')) return next()
        let texto = ''
        for await (const parte of req) texto += parte
        let corpo
        try {
          corpo = texto ? JSON.parse(texto) : undefined
        } catch {
          corpo = undefined
        }
        const r = falsa.tratar(req.method, req.url, corpo)
        res.statusCode = r.status
        if (r.corpo === null) return res.end()
        res.setHeader('Content-Type', r.status >= 400 ? 'application/problem+json' : 'application/json')
        res.end(JSON.stringify(r.corpo))
      })
    },
  }
}

export default defineConfig(({ mode }) => ({
  // Caminhos RELATIVOS: o mesmo build funciona em /orcamentos/ (cluster) e em / (local)
  base: './',
  server: {
    port: 5173,
    // npm run dev: /api/... vai para a API local (docker compose up ou dotnet run)
    proxy: {
      '/api': 'http://localhost:8080',
    },
  },
  ...(mode === 'falso' && {
    plugins: [apiFalsa()],
    // --mode falso não lê .env.development.local, onde o gerar-token-dev.sh grava o token
    define: {
      'import.meta.env.VITE_TOKEN_DEV': JSON.stringify(
        loadEnv('development', process.cwd(), 'VITE_').VITE_TOKEN_DEV ?? '',
      ),
    },
  }),
}))
