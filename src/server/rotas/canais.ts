import type { Hono } from 'hono'
import { avaliar, media } from '../../core/nota.ts'
import { validar } from '../../core/validacao.ts'
import type { Ctx } from '../app.ts'
import { canalSchema, id } from '../entrada.ts'

export function rotasCanais(app: Hono, { db, repo }: Ctx) {
  const retrato = (canal: ReturnType<Ctx['repo']['canal']>) => {
    const produtos = new Map(repo.produtos().map((p) => [p.id, p]))
    const lista = repo.vinculados().filter((a) => a.canalId === canal.id)
    return { media: media(lista.map((a) => avaliar(a, canal, produtos.get(a.produtoId!)!).nota)), comProblema: lista.filter((a) => validar(a, canal).length).length, total: lista.length }
  }
  app.get('/api/canais', (c) => c.json(repo.canais().map((k) => ({ ...k, retrato: retrato(k) }))))

  app.post('/api/canais/:id/previa', async (c) => {
    const atual = repo.canal(id.parse(c.req.param('id')))
    return c.json({ antes: retrato(atual), depois: retrato({ ...atual, ...canalSchema.parse(await c.req.json()) }) })
  })
  app.put('/api/canais/:id', async (c) => {
    const { id: chave } = repo.canal(id.parse(c.req.param('id')))
    const { falhaPct, ...regras } = canalSchema.parse(await c.req.json())
    db.run('UPDATE canal SET regras = ?, falha_pct = ? WHERE id = ?', JSON.stringify(regras), falhaPct, chave)
    return c.json(repo.canal(chave))
  })
}
