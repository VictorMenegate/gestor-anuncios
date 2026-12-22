import type { Hono } from 'hono'
import { decidirEnvio, estadoDaResposta, estaPreso, inverter, resumir, type EstadoItem, type RespostaCanal } from '../../core/lote.ts'
import { descrever, planejar, type CampoMassa, type ItemPlano, type Operacao, type ValorMassa } from '../../core/massa.ts'
import { impedimentos } from '../../core/validacao.ts'
import type { Ctx } from '../app.ts'
import { id, loteSchema, previaSchema } from '../entrada.ts'
import { ErroDeRegra } from '../erros.ts'
import { relatarMudancas } from './anuncios.ts'

type LinhaItem = { id: number; lote_id: number; anuncio_id: number; campo: CampoMassa; antes: string; depois: string; estado: EstadoItem; mensagem: string | null; tentativas: number; enviado_em: string | null }
type LinhaLote = { id: number; nome: string; criado_em: string; desfaz_id: number | null }

const lerValor = (campo: CampoMassa, v: string): ValorMassa => (campo === 'preco' ? Number(v) : v)
const NOME: Record<CampoMassa, string> = { preco: 'Preço', titulo: 'Título', status: 'Status' }

export function rotasLotes(app: Hono, { db, repo, agora, adaptador }: Ctx) {
  const plano = (op: Operacao, ids: number[]) => {
    const canais = new Map(repo.canais().map((k) => [k.id, k]))
    return planejar(op, ids.map((n) => {
      const anuncio = repo.anuncio(n)
      if (anuncio.produtoId === null) throw new ErroDeRegra(`${anuncio.codigo} ainda não tem SKU`)
      return { id: n, anuncio, canal: canais.get(anuncio.canalId)! }
    }))
  }
  const criar = (nome: string, itens: Pick<ItemPlano, 'anuncioId' | 'campo' | 'antes' | 'depois'>[], desfaz: number | null = null) => {
    const lote = db.run('INSERT INTO lote (nome, criado_em, desfaz_id) VALUES (?, ?, ?)', nome, agora().toISOString(), desfaz).id
    for (const i of itens) db.run('INSERT INTO lote_item (lote_id, anuncio_id, campo, antes, depois) VALUES (?, ?, ?, ?, ?)', lote, i.anuncioId, i.campo, String(i.antes), String(i.depois))
    return lote
  }
  const exigirLote = (n: number) => {
    const l = db.get<LinhaLote>('SELECT * FROM lote WHERE id = ?', n)
    if (!l) throw new ErroDeRegra('Lote não encontrado', 404)
    return l
  }
  const itensDe = (lote: number) => db.all<LinhaItem>('SELECT * FROM lote_item WHERE lote_id = ? ORDER BY id', lote)
  const verLote = (n: number) => {
    const l = exigirLote(n)
    const itens = itensDe(n)
    const desfeito = db.get<{ id: number }>('SELECT id FROM lote WHERE desfaz_id = ?', n)
    return {
      id: l.id, nome: l.nome, criadoEm: l.criado_em, desfazId: l.desfaz_id, desfeitoPor: desfeito?.id ?? null, resumo: resumir(itens.map((i) => i.estado)),
      itens: itens.map((i) => {
        const a = repo.anuncio(i.anuncio_id)
        return {
          id: i.id, anuncioId: i.anuncio_id, codigo: a.codigo, canal: repo.canal(a.canalId).nome, produto: a.produtoId === null ? a.titulo : repo.produto(a.produtoId).nome,
          campo: i.campo, antes: lerValor(i.campo, i.antes), depois: lerValor(i.campo, i.depois), estado: i.estado, mensagem: i.mensagem, tentativas: i.tentativas,
        }
      }),
    }
  }

  app.post('/api/massa/previa', async (c) => {
    const { ids, operacao } = previaSchema.parse(await c.req.json())
    return c.json({ nome: descrever(operacao), itens: plano(operacao, ids) })
  })

  app.get('/api/lotes', (c) => {
    const por = new Map<number, EstadoItem[]>()
    for (const { lote_id, estado } of db.all<{ lote_id: number; estado: EstadoItem }>('SELECT lote_id, estado FROM lote_item')) por.set(lote_id, [...(por.get(lote_id) ?? []), estado])
    return c.json(db.all<LinhaLote>('SELECT * FROM lote ORDER BY id DESC').map((l) => ({ id: l.id, nome: l.nome, criadoEm: l.criado_em, resumo: resumir(por.get(l.id) ?? []) })))
  })
  app.get('/api/lotes/:id', (c) => c.json(verLote(id.parse(c.req.param('id')))))

  /** Refaz o plano e confere com o que a pessoa viu: o lote é exatamente a prévia aprovada, ou não existe. */
  app.post('/api/lotes', async (c) => {
    const { operacao, itens } = loteSchema.parse(await c.req.json())
    return c.json(db.tx(() => {
      const agoraVale = plano(operacao, itens.map((i) => i.anuncioId))
      const diferente = agoraVale.some((p, i) => p.situacao !== 'muda' || p.antes !== itens[i]!.antes || p.depois !== itens[i]!.depois)
      if (diferente) throw new ErroDeRegra('Os anúncios mudaram desde a prévia. Confira de novo.', 409)
      return { id: criar(descrever(operacao), agoraVale) }
    }), 201)
  })

  /** Marca o item antes de enviar. Quem perde a corrida não encontra a linha no estado esperado. */
  const pegar = (lote: number): LinhaItem | undefined => db.tx(() => {
    const momento = agora()
    const item = db.all<LinhaItem>("SELECT * FROM lote_item WHERE lote_id = ? AND estado IN ('pendente', 'enviando') ORDER BY estado DESC, id", lote)
      .find((i) => i.estado === 'pendente' || estaPreso(i.enviado_em, momento))
    if (!item) return undefined
    db.run("UPDATE lote_item SET estado = 'enviando', tentativas = tentativas + 1, enviado_em = ?, mensagem = NULL WHERE id = ?", momento.toISOString(), item.id)
    return { ...item, tentativas: item.tentativas + 1 }
  })
  const fechar = (item: LinhaItem, estado: EstadoItem, mensagem: string | null) =>
    db.run("UPDATE lote_item SET estado = ?, mensagem = ? WHERE id = ? AND estado = 'enviando' AND tentativas = ?", estado, mensagem, item.id, item.tentativas).mudou > 0

  async function processar(item: LinhaItem) {
    const anuncio = repo.anuncio(item.anuncio_id)
    const canal = repo.canal(anuncio.canalId)
    const antes = lerValor(item.campo, item.antes)
    const depois = lerValor(item.campo, item.depois)
    const decisao = decidirEnvio({ antes, depois }, anuncio[item.campo])
    if (decisao === 'ja_aplicado') { fechar(item, 'ok', 'Já estava assim'); return }
    if (decisao === 'conflito') { fechar(item, 'conflito', `${NOME[item.campo]} mudou depois da prévia`); return }
    // A regra do canal pode ter mudado entre a prévia e uma nova tentativa.
    const motivos = impedimentos(anuncio, { ...anuncio, [item.campo]: depois }, canal)
    if (motivos.length) { fechar(item, 'recusado', motivos.join('; ')); return }
    const r = await adaptador(canal).enviar({ codigo: anuncio.codigo, campo: item.campo, antes, depois, loteId: item.lote_id, tentativa: item.tentativas })
      .catch((): RespostaCanal => ({ tipo: 'temporaria', mensagem: 'Canal não respondeu' }))
    db.tx(() => {
      if (!fechar(item, estadoDaResposta(r), r.tipo === 'ok' ? null : r.mensagem) || r.tipo !== 'ok') return
      const em = agora().toISOString()
      const atual = repo.anuncio(anuncio.id)
      db.run(`UPDATE anuncio SET ${item.campo} = ?, versao = versao + 1, atualizado_em = ? WHERE id = ?`, depois, em, anuncio.id)
      for (const m of relatarMudancas(atual, { ...atual, [item.campo]: depois })) repo.anotar(anuncio.id, em, m, item.lote_id)
    })
  }

  /** Envia um item por chamada. A tela mostra o progresso e, se fechar no meio, o lote continua de onde parou. */
  app.post('/api/lotes/:id/passo', async (c) => {
    const { id: lote } = exigirLote(id.parse(c.req.param('id')))
    const item = pegar(lote)
    if (item) await processar(item)
    return c.json({ enviou: Boolean(item), lote: verLote(lote) })
  })

  app.post('/api/lotes/:id/repetir', (c) => {
    const { id: lote } = exigirLote(id.parse(c.req.param('id')))
    const { mudou } = db.run("UPDATE lote_item SET estado = 'pendente' WHERE lote_id = ? AND estado = 'falhou'", lote)
    if (!mudou) throw new ErroDeRegra('Nada para tentar de novo', 409)
    return c.json(verLote(lote))
  })

  app.post('/api/lotes/:id/desfazer', (c) => {
    const lote = exigirLote(id.parse(c.req.param('id')))
    return c.json(db.tx(() => {
      if (db.get('SELECT 1 FROM lote WHERE desfaz_id = ?', lote.id)) throw new ErroDeRegra('Este lote já foi desfeito', 409)
      const linhas = itensDe(lote.id)
      if (resumir(linhas.map((l) => l.estado)).restantes) throw new ErroDeRegra('O lote ainda está em andamento', 409)
      const volta = inverter(linhas.map((l) => ({ anuncioId: l.anuncio_id, campo: l.campo, antes: lerValor(l.campo, l.antes), depois: lerValor(l.campo, l.depois), estado: l.estado })))
      if (!volta.length) throw new ErroDeRegra('Nada para desfazer', 409)
      return { id: criar(`Desfazer lote ${lote.id}`, volta, lote.id) }
    }), 201)
  })
}
