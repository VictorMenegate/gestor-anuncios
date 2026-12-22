import type { Hono } from 'hono'
import { z } from 'zod'
import { criarBuscador, vinculosSeguros } from '../../core/similaridade.ts'
import type { Ctx } from '../app.ts'
import { id } from '../entrada.ts'
import { ErroDeRegra } from '../erros.ts'

export function rotasVinculos(app: Hono, { db, repo, agora }: Ctx) {
  const analisar = () => {
    const buscar = criarBuscador(repo.produtos())
    const ocupados = new Map(repo.vinculados().map((a) => [`${a.canalId}:${a.produtoId}`, a.id]))
    return { ocupados, orfaos: repo.orfaos().map((a) => ({ ...a, resultado: buscar(a) })) }
  }
  const seguros = ({ ocupados, orfaos }: ReturnType<typeof analisar>) =>
    vinculosSeguros(orfaos.filter((o) => !o.ignorado).map((o) => ({ anuncioId: o.id, canalId: o.canalId, resultado: o.resultado })), (canal, sku) => ocupados.has(`${canal}:${sku}`))
  const vincular = (anuncioId: number, skuId: number) => {
    const p = repo.produto(skuId)
    const { mudou } = db.run('UPDATE anuncio SET produto_id = ?, ignorado = 0, versao = versao + 1 WHERE id = ? AND produto_id IS NULL', skuId, anuncioId)
    if (!mudou) throw new ErroDeRegra('Este anúncio já tem SKU', 409)
    repo.anotar(anuncioId, agora().toISOString(), `Vinculado a ${p.sku}`)
  }

  app.get('/api/orfaos', (c) => {
    const analise = analisar()
    return c.json({
      canais: repo.canais().map(({ id: k, nome }) => ({ id: k, nome })),
      produtos: repo.produtos(),
      ocupados: Object.fromEntries(analise.ocupados),
      seguros: seguros(analise).map((v) => v.anuncioId),
      orfaos: analise.orfaos,
    })
  })

  app.post('/api/orfaos/seguros', async (c) => {
    // Só vincula o que a pessoa viu na tela e continua seguro.
    const { ids } = z.object({ ids: z.array(id).min(1).max(500) }).parse(await c.req.json())
    return c.json(db.tx(() => {
      const lista = seguros(analisar()).filter((v) => ids.includes(v.anuncioId))
      for (const v of lista) vincular(v.anuncioId, v.skuId)
      return { vinculados: lista.length }
    }))
  })

  app.post('/api/orfaos/:id/vincular', async (c) => {
    const chave = id.parse(c.req.param('id'))
    const { produtoId } = z.object({ produtoId: z.number().int() }).parse(await c.req.json())
    db.tx(() => {
      const a = repo.anuncio(chave)
      const outro = db.get<{ codigo: string }>('SELECT codigo FROM anuncio WHERE canal_id = ? AND produto_id = ? AND id <> ?', a.canalId, produtoId, chave)
      if (outro) throw new ErroDeRegra(`O SKU já usa ${outro.codigo} neste canal`, 409)
      vincular(chave, produtoId)
    })
    return c.json({ ok: true })
  })

  app.post('/api/orfaos/:id/ignorar', async (c) => {
    const { ignorado } = z.object({ ignorado: z.boolean() }).parse(await c.req.json())
    const a = repo.anuncio(id.parse(c.req.param('id')))
    if (a.produtoId !== null) throw new ErroDeRegra('Este anúncio já tem SKU', 409)
    db.run('UPDATE anuncio SET ignorado = ? WHERE id = ?', ignorado ? 1 : 0, a.id)
    return c.json({ ok: true })
  })

  app.post('/api/anuncios/:id/desvincular', (c) => {
    const a = repo.anuncio(id.parse(c.req.param('id')))
    db.tx(() => {
      if (a.produtoId === null) throw new ErroDeRegra('Este anúncio não tem SKU', 409)
      if (a.status === 'rascunho') throw new ErroDeRegra('Rascunho não pode ficar sem SKU; exclua', 409)
      const p = repo.produto(a.produtoId)
      db.run('UPDATE anuncio SET produto_id = NULL, versao = versao + 1 WHERE id = ?', a.id)
      repo.anotar(a.id, agora().toISOString(), `Desvinculado de ${p.sku}`)
    })
    return c.json({ ok: true })
  })
}
