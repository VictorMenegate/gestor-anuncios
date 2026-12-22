import type { Hono } from 'hono'
import { z } from 'zod'
import { mesmoGtin } from '../../core/gtin.ts'
import { avaliar } from '../../core/nota.ts'
import { cortarTitulo } from '../../core/texto.ts'
import type { Anuncio } from '../../core/tipos.ts'
import { impedimentos, type Campo } from '../../core/validacao.ts'
import type { Ctx } from '../app.ts'
import { anuncioSchema, id, produtoSchema } from '../entrada.ts'
import { ErroDeRegra } from '../erros.ts'
import { comNota } from '../repo.ts'

const NOMES: Record<Campo, string> = { titulo: 'Título', descricao: 'Descrição', preco: 'Preço', gtin: 'GTIN', fotos: 'Fotos', atributos: 'Atributos', status: 'Status' }
const reais = (c: number) => `R$ ${(c / 100).toFixed(2).replace('.', ',')}`

/** Uma linha legível por campo; textos longos só dizem que mudaram. */
export function relatarMudancas(a: Anuncio, b: Anuncio): string[] {
  return (Object.keys(NOMES) as Campo[]).filter((c) => JSON.stringify(a[c]) !== JSON.stringify(b[c])).map((c) => {
    if (c === 'preco') return `Preço: ${reais(a.preco)} → ${reais(b.preco)}`
    if (c === 'fotos') return `Fotos: ${a.fotos.length} → ${b.fotos.length}`
    if (c === 'descricao' || c === 'atributos') return `${NOMES[c]} alterad${c === 'descricao' ? 'a' : 'os'}`
    return `${NOMES[c]}: ${a[c] || 'vazio'} → ${b[c] || 'vazio'}`
  })
}

export function rotasAnuncios(app: Hono, { db, repo, agora }: Ctx) {
  app.get('/api/matriz', (c) => {
    const canais = repo.canais()
    const produtos = repo.produtos()
    const canal = new Map(canais.map((x) => [x.id, x]))
    const produto = new Map(produtos.map((x) => [x.id, x]))
    return c.json({ canais, produtos, anuncios: repo.vinculados().map((a) => comNota(a, canal.get(a.canalId)!, produto.get(a.produtoId!)!)) })
  })

  app.get('/api/contas', (c) => c.json(db.get(`SELECT
    (SELECT count(*) FROM anuncio WHERE produto_id IS NULL AND ignorado = 0) AS orfaos,
    (SELECT count(DISTINCT lote_id) FROM lote_item WHERE estado IN ('falhou', 'pendente', 'enviando')) AS lotes`)))

  app.get('/api/anuncios/:id', (c) => {
    const a = repo.anuncio(id.parse(c.req.param('id')))
    const canais = repo.canais()
    const produto = a.produtoId === null ? null : repo.produto(a.produtoId)
    const irmaos = produto ? repo.doProduto(produto.id).map((x) => comNota(x, canais.find((k) => k.id === x.canalId)!, produto)) : []
    return c.json({
      anuncio: a, produto, canais, irmaos, canal: canais.find((k) => k.id === a.canalId)!,
      historico: db.all('SELECT id, em, texto, lote_id AS loteId FROM historico WHERE anuncio_id = ? ORDER BY em DESC, id DESC LIMIT 20', a.id),
    })
  })

  app.put('/api/anuncios/:id', async (c) => {
    const chave = id.parse(c.req.param('id'))
    const { versao, ...novo } = anuncioSchema.parse(await c.req.json())
    return db.tx(() => {
      const atual = repo.anuncio(chave)
      if (atual.versao !== versao) throw new ErroDeRegra('Este anúncio mudou enquanto você editava. Recarregue.', 409)
      const motivos = impedimentos(atual, novo, repo.canal(atual.canalId))
      if (motivos.length) throw new ErroDeRegra(motivos.join('; '))
      const mudancas = relatarMudancas(atual, novo)
      if (mudancas.length) {
        const em = agora().toISOString()
        db.run('UPDATE anuncio SET titulo = ?, descricao = ?, preco = ?, status = ?, gtin = ?, fotos = ?, atributos = ?, versao = versao + 1, atualizado_em = ? WHERE id = ?',
          novo.titulo, novo.descricao, novo.preco, novo.status, novo.gtin, JSON.stringify(novo.fotos), JSON.stringify(novo.atributos), em, chave)
        for (const m of mudancas) repo.anotar(chave, em, m)
      }
      return c.json(repo.anuncio(chave))
    })
  })

  app.delete('/api/anuncios/:id', (c) => {
    const chave = id.parse(c.req.param('id'))
    db.tx(() => {
      if (repo.anuncio(chave).status !== 'rascunho') throw new ErroDeRegra('Só rascunho pode ser excluído', 409)
      if (db.get('SELECT 1 FROM lote_item WHERE anuncio_id = ?', chave)) throw new ErroDeRegra('Este rascunho faz parte de um lote', 409)
      db.run('DELETE FROM anuncio WHERE id = ?', chave)
    })
    return c.body(null, 204)
  })

  const exigirLivre = (sku: string, gtin: string | null, menos = 0) => {
    if (db.get('SELECT 1 FROM produto WHERE sku = ? AND id <> ?', sku, menos)) throw new ErroDeRegra('Já existe um produto com este SKU', 409)
    if (gtin && repo.produtos().some((p) => p.id !== menos && mesmoGtin(p.gtin, gtin))) throw new ErroDeRegra('Este GTIN já é de outro produto', 409)
  }
  app.post('/api/produtos', async (c) => {
    const p = produtoSchema.parse(await c.req.json())
    return c.json(db.tx(() => {
      exigirLivre(p.sku, p.gtin)
      return repo.produto(db.run('INSERT INTO produto (sku, nome, marca, categoria, gtin, preco, atributos) VALUES (?,?,?,?,?,?,?)', p.sku, p.nome, p.marca, p.categoria, p.gtin, p.preco, JSON.stringify(p.atributos)).id)
    }), 201)
  })
  app.put('/api/produtos/:id', async (c) => {
    const chave = id.parse(c.req.param('id'))
    const p = produtoSchema.parse(await c.req.json())
    return c.json(db.tx(() => {
      repo.produto(chave)
      exigirLivre(p.sku, p.gtin, chave)
      db.run('UPDATE produto SET sku = ?, nome = ?, marca = ?, categoria = ?, gtin = ?, preco = ?, atributos = ? WHERE id = ?', p.sku, p.nome, p.marca, p.categoria, p.gtin, p.preco, JSON.stringify(p.atributos), chave)
      return repo.produto(chave)
    }))
  })

  /** Rascunho novo a partir do melhor anúncio que o SKU já tem, adaptado ao limite do canal. */
  app.post('/api/produtos/:id/anuncios', async (c) => {
    const chave = id.parse(c.req.param('id'))
    const { canalId } = z.object({ canalId: z.number().int() }).parse(await c.req.json())
    return c.json(db.tx(() => {
      const produto = repo.produto(chave)
      const canal = repo.canal(canalId)
      const irmaos = repo.doProduto(chave)
      if (irmaos.some((a) => a.canalId === canalId)) throw new ErroDeRegra(`Este SKU já tem anúncio em ${canal.nome}`, 409)
      const base = irmaos.map((a) => ({ a, nota: avaliar(a, canal, produto).nota })).sort((x, y) => y.nota - x.nota)[0]?.a
      const em = agora().toISOString()
      const r = db.run("INSERT INTO anuncio (canal_id, produto_id, codigo, titulo, descricao, preco, status, gtin, fotos, atributos, atualizado_em) VALUES (?, ?, 'novo', ?, ?, ?, 'rascunho', ?, ?, ?, ?)",
        canalId, chave, cortarTitulo(base?.titulo ?? `${produto.nome} ${produto.marca}`, canal.limiteTitulo), base?.descricao ?? '', produto.preco, produto.gtin,
        JSON.stringify(base?.fotos ?? []), JSON.stringify(produto.atributos), em)
      db.run('UPDATE anuncio SET codigo = ? WHERE id = ?', `RAS-${10000 + r.id}`, r.id)
      repo.anotar(r.id, em, base ? `Criado a partir de ${base.codigo}` : 'Criado a partir do SKU')
      return { id: r.id }
    }), 201)
  })
}
