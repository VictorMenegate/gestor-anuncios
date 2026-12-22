import { beforeEach, describe, expect, test } from 'vitest'
import type { RespostaCanal } from '../src/core/lote.ts'
import { simulador, type Envio } from '../src/server/adaptador.ts'
import { createApp } from '../src/server/app.ts'
import type { Db } from '../src/server/db.ts'
import { abrirNode } from '../src/server/db-node.ts'
import { criarTabelas, semear } from '../src/server/schema.ts'

const T0 = new Date('2026-03-10T12:00:00Z')
let db: Db
let agora: Date
let responder: (e: Envio) => RespostaCanal | Promise<RespostaCanal>
let enviados: Envio[]
let app: ReturnType<typeof createApp>

async function pedir<T = any>(metodo: string, url: string, corpo?: unknown): Promise<{ status: number; corpo: T }> {
  const r = await app.request(url, { method: metodo, ...(corpo === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo) }) })
  return { status: r.status, corpo: (r.status === 204 ? null : await r.json()) as T }
}
const anuncio = async (id: number) => (await pedir('GET', `/api/anuncios/${id}`)).corpo.anuncio
const editar = ({ titulo, descricao, preco, status, gtin, fotos, atributos, versao }: any, m = {}) => ({ titulo, descricao, preco, status, gtin, fotos, atributos, versao, ...m })
/** Anúncios ativos e sem problema, para o lote não esbarrar em outra regra. */
const limpos = async (n: number) => (await pedir('GET', '/api/matriz')).corpo.anuncios.filter((a: any) => a.status === 'ativo' && !a.problemas.length).slice(0, n).map((a: any) => a.id) as number[]
const mais10 = { tipo: 'preco', modo: 'percentual', valor: 1000, final: null }
async function criarLote(ids: number[], operacao: object = mais10) {
  const { corpo } = await pedir('POST', '/api/massa/previa', { ids, operacao })
  const itens = corpo.itens.filter((i: any) => i.situacao === 'muda').map(({ anuncioId, antes, depois }: any) => ({ anuncioId, antes, depois }))
  return (await pedir('POST', '/api/lotes', { operacao, itens })).corpo.id as number
}
async function rodar(id: number) {
  for (;;) { const { corpo } = await pedir('POST', `/api/lotes/${id}/passo`); if (!corpo.enviou || !corpo.lote.resumo.restantes) return corpo.lote }
}

beforeEach(() => {
  db = abrirNode()
  criarTabelas(db)
  semear(db, T0)
  agora = T0
  enviados = []
  responder = () => ({ tipo: 'ok' })
  app = createApp(db, { agora: () => agora, adaptador: () => ({ enviar: async (e) => { enviados.push(e); return responder(e) } }) })
})

describe('matriz e anúncio', () => {
  test('a semente é determinística e não duplica', async () => {
    const outro = abrirNode()
    criarTabelas(outro)
    semear(outro, T0)
    semear(outro, T0)
    expect(outro.all('SELECT * FROM anuncio')).toEqual(db.all('SELECT * FROM anuncio'))
    const { corpo } = await pedir('GET', '/api/matriz')
    expect(corpo.canais).toHaveLength(4)
    for (const c of corpo.canais) expect(Object.values<number>(c.pesos).reduce((s, n) => s + n, 0)).toBe(100)
  })
  test('salva, sobe a versão e anota o histórico', async () => {
    const [id] = await limpos(1)
    const a = await anuncio(id!)
    const r = await pedir('PUT', `/api/anuncios/${id}`, editar(a, { preco: a.preco + 100 }))
    expect(r.status).toBe(200)
    expect(r.corpo).toMatchObject({ preco: a.preco + 100, versao: a.versao + 1 })
    expect((await pedir('GET', `/api/anuncios/${id}`)).corpo.historico[0].texto).toMatch(/^Preço: R\$ .* → R\$ /)
  })
  test('versão velha dá 409 e não grava', async () => {
    const [id] = await limpos(1)
    const a = await anuncio(id!)
    await pedir('PUT', `/api/anuncios/${id}`, editar(a, { preco: 5000 }))
    expect((await pedir('PUT', `/api/anuncios/${id}`, editar(a, { preco: 6000 }))).status).toBe(409)
    expect((await anuncio(id!)).preco).toBe(5000)
  })
  test('edição que o canal recusaria não entra', async () => {
    const [id] = await limpos(1)
    const r = await pedir('PUT', `/api/anuncios/${id}`, editar(await anuncio(id!), { titulo: 'x'.repeat(200) }))
    expect(r.status).toBe(422)
    expect(r.corpo.erro).toMatch(/Título com 200 de/)
  })
  test('entrada inválida e anúncio inexistente', async () => {
    const [id] = await limpos(1)
    const a = await anuncio(id!)
    expect((await pedir('PUT', `/api/anuncios/${id}`, editar(a, { preco: 10.5 }))).status).toBe(400)
    expect((await pedir('PUT', `/api/anuncios/${id}`, editar(a, { fotos: ['Frente', 'Frente'] }))).status).toBe(400)
    expect((await pedir('GET', '/api/anuncios/9999')).status).toBe(404)
    expect((await pedir('GET', '/api/anuncios/abc')).status).toBe(400)
  })
  test('cria rascunho cortado no limite do canal; o segundo no mesmo canal dá 409', async () => {
    const { corpo: m } = await pedir('GET', '/api/matriz')
    const p = m.produtos.find((x: any) => x.sku === 'CAF-IT6')
    const r = await pedir('POST', `/api/produtos/${p.id}/anuncios`, { canalId: 2 })
    expect(r.status).toBe(201)
    const a = await anuncio(r.corpo.id)
    expect(a).toMatchObject({ status: 'rascunho', gtin: p.gtin, atributos: p.atributos })
    expect((await pedir('POST', `/api/produtos/${p.id}/anuncios`, { canalId: 2 })).status).toBe(409)
    expect((await pedir('DELETE', `/api/anuncios/${a.id}`)).status).toBe(204)
    expect((await pedir('GET', `/api/anuncios/${a.id}`)).status).toBe(404)
  })
  test('anúncio publicado não é excluído', async () => {
    const [id] = await limpos(1)
    expect((await pedir('DELETE', `/api/anuncios/${id}`)).status).toBe(409)
  })
  test('produto: SKU e GTIN únicos, GTIN conferido', async () => {
    const novo = { sku: 'novo-1', nome: 'Balança de café', marca: 'Nanquim', categoria: 'Moedores', gtin: '', preco: 9900, atributos: {} }
    expect((await pedir('POST', '/api/produtos', novo)).corpo).toMatchObject({ sku: 'NOVO-1', gtin: null })
    expect((await pedir('POST', '/api/produtos', novo)).status).toBe(409)
    expect((await pedir('POST', '/api/produtos', { ...novo, sku: 'n2', gtin: '9520000000012' })).status).toBe(400)
    const { gtin, id } = db.get<{ gtin: string; id: number }>('SELECT id, gtin FROM produto ORDER BY id LIMIT 1')!
    expect((await pedir('POST', '/api/produtos', { ...novo, sku: 'n2', gtin })).status).toBe(409)
    // O mesmo código escrito com 14 posições continua sendo o mesmo produto.
    expect((await pedir('POST', '/api/produtos', { ...novo, sku: 'n2', gtin: `0${gtin}` })).status).toBe(409)
    expect((await pedir('PUT', `/api/produtos/${id}`, { ...novo, sku: 'n3', gtin })).corpo.sku).toBe('N3')
  })
})

describe('lote', () => {
  test('aplica item a item e guarda o resultado', async () => {
    const ids = await limpos(3)
    const antes = await Promise.all(ids.map(anuncio))
    const id = await criarLote(ids)
    const um = await pedir('POST', `/api/lotes/${id}/passo`)
    expect(um.corpo.lote.resumo).toMatchObject({ restantes: 2, situacao: 'andamento' })
    expect((await rodar(id)).resumo.situacao).toBe('concluido')
    for (const a of antes) expect((await anuncio(a.id)).preco).toBe(Math.round(a.preco * 1.1))
  })
  test('falha não para o lote; tentar de novo envia só o que falhou, com o mesmo valor', async () => {
    const ids = await limpos(4)
    const precos = (await Promise.all(ids.map(anuncio))).map((a) => a.preco)
    const id = await criarLote(ids)
    let n = 0
    responder = () => (++n === 2 ? { tipo: 'temporaria', mensagem: 'Canal não respondeu' } : n === 3 ? { tipo: 'recusa', mensagem: 'Não' } : { tipo: 'ok' })
    const lote = await rodar(id)
    expect(lote.itens.map((i: any) => i.estado)).toEqual(['ok', 'falhou', 'recusado', 'ok'])
    expect(lote.resumo.situacao).toBe('parcial')
    expect((await anuncio(ids[1]!)).preco).toBe(precos[1])

    enviados = []
    responder = () => ({ tipo: 'ok' })
    expect((await pedir('POST', `/api/lotes/${id}/repetir`)).status).toBe(200)
    await rodar(id)
    expect(enviados).toHaveLength(1)
    expect(enviados[0]).toMatchObject({ antes: precos[1], depois: Math.round(precos[1]! * 1.1), tentativa: 2 })
    expect((await anuncio(ids[0]!)).preco).toBe(Math.round(precos[0]! * 1.1))
    expect((await pedir('POST', `/api/lotes/${id}/repetir`)).status).toBe(409)
  })
  test('adaptador que estoura vira falha temporária', async () => {
    const id = await criarLote(await limpos(1))
    responder = () => { throw new Error('rede') }
    expect((await rodar(id)).itens[0]).toMatchObject({ estado: 'falhou', mensagem: 'Canal não respondeu' })
  })
  test('preço mudado depois da prévia é conflito e não é enviado; outro campo não atrapalha', async () => {
    const [a, b] = await limpos(2)
    const id = await criarLote([a!, b!])
    await pedir('PUT', `/api/anuncios/${a}`, editar(await anuncio(a!), { preco: 7777 }))
    const x = await anuncio(b!)
    await pedir('PUT', `/api/anuncios/${b}`, editar(x, { descricao: `${x.descricao} Novo.` }))
    const lote = await rodar(id)
    expect(lote.itens.map((i: any) => i.estado)).toEqual(['conflito', 'ok'])
    expect(enviados).toHaveLength(1)
    expect((await anuncio(a!)).preco).toBe(7777)
    expect((await anuncio(b!)).descricao).toMatch(/Novo\.$/)
  })
  test('dois envios ao mesmo tempo não pegam o mesmo item', async () => {
    const id = await criarLote(await limpos(2))
    await Promise.all([1, 2, 3].map(() => pedir('POST', `/api/lotes/${id}/passo`)))
    expect(new Set(enviados.map((e) => e.codigo)).size).toBe(2)
    expect(enviados).toHaveLength(2)
  })
  test('item preso no envio volta à fila depois de 30 s, e a resposta atrasada não vale', async () => {
    const [a] = await limpos(1)
    const id = await criarLote([a!])
    let soltar!: (r: RespostaCanal) => void
    responder = () => new Promise((ok) => { soltar = ok })
    const lento = pedir('POST', `/api/lotes/${id}/passo`)
    await new Promise((ok) => setTimeout(ok, 5))
    expect((await pedir('POST', `/api/lotes/${id}/passo`)).corpo.enviou).toBe(false)
    agora = new Date(T0.getTime() + 31_000)
    responder = () => ({ tipo: 'ok' })
    expect((await pedir('POST', `/api/lotes/${id}/passo`)).corpo.lote.itens[0]).toMatchObject({ estado: 'ok', tentativas: 2 })
    soltar({ tipo: 'temporaria', mensagem: 'tarde' })
    await lento
    expect((await pedir('GET', `/api/lotes/${id}`)).corpo.itens[0].estado).toBe('ok')
  })
  test('criar lote com prévia velha, item bloqueado ou valor inventado dá 409', async () => {
    const [a] = await limpos(1)
    const { preco } = await anuncio(a!)
    const tentar = (antes: number, depois: number) => pedir('POST', '/api/lotes', { operacao: mais10, itens: [{ anuncioId: a, antes, depois }] })
    expect((await tentar(preco - 1, Math.round(preco * 1.1))).status).toBe(409)
    expect((await tentar(preco, 1)).status).toBe(409)
    const zerar = { tipo: 'preco', modo: 'fixo', valor: 1, final: null }
    expect((await pedir('POST', '/api/lotes', { operacao: zerar, itens: [{ anuncioId: a, antes: preco, depois: 1 }] })).status).toBe(409)
  })
  test('desfazer volta os valores exatos, uma vez só', async () => {
    const ids = await limpos(3)
    const antes = (await Promise.all(ids.map(anuncio))).map((a) => a.preco)
    const id = await criarLote(ids, { tipo: 'preco', modo: 'percentual', valor: 333, final: 90 })
    expect((await pedir('POST', `/api/lotes/${id}/desfazer`)).status).toBe(409)
    await rodar(id)
    const volta = await pedir('POST', `/api/lotes/${id}/desfazer`)
    await rodar(volta.corpo.id)
    expect((await Promise.all(ids.map(anuncio))).map((a) => a.preco)).toEqual(antes)
    expect((await pedir('POST', `/api/lotes/${id}/desfazer`)).status).toBe(409)
  })
  test('operação inválida, repetida ou com anúncio sem SKU', async () => {
    const [a] = await limpos(1)
    const previa = (ids: number[], operacao: object = mais10) => pedir('POST', '/api/massa/previa', { ids, operacao })
    expect((await previa([])).status).toBe(400)
    expect((await previa([a!, a!])).status).toBe(400)
    expect((await previa([a!], { tipo: 'preco', modo: 'percentual', valor: 0, final: null })).status).toBe(400)
    expect((await previa([a!], { tipo: 'titulo', localizar: '', trocar: '', palavraInteira: true, exato: false })).status).toBe(400)
    expect((await previa([db.get<{ id: number }>('SELECT id FROM anuncio WHERE produto_id IS NULL')!.id])).status).toBe(422)
    expect((await pedir('GET', '/api/lotes/999')).status).toBe(404)
  })
})

describe('sem SKU', () => {
  test('vincula os seguros sem ocupar a mesma vaga duas vezes', async () => {
    const { corpo } = await pedir('GET', '/api/orfaos')
    expect(corpo.seguros.length).toBeGreaterThan(2)
    expect((await pedir('POST', '/api/orfaos/seguros', { ids: corpo.seguros })).corpo.vinculados).toBe(corpo.seguros.length)
    const depois = (await pedir('GET', '/api/orfaos')).corpo
    expect(depois.orfaos).toHaveLength(corpo.orfaos.length - corpo.seguros.length)
    expect(depois.seguros).toEqual([])
  })
  test('vaga ocupada e vínculo repetido dão 409; desvincular libera', async () => {
    const { corpo } = await pedir('GET', '/api/orfaos')
    const o = corpo.orfaos.find((x: any) => x.resultado.sugestoes.some((s: any) => corpo.ocupados[`${x.canalId}:${s.skuId}`]))
    const sku = o.resultado.sugestoes.find((s: any) => corpo.ocupados[`${o.canalId}:${s.skuId}`]).skuId
    expect((await pedir('POST', `/api/orfaos/${o.id}/vincular`, { produtoId: sku })).status).toBe(409)
    const dono = corpo.ocupados[`${o.canalId}:${sku}`]
    expect((await pedir('POST', `/api/anuncios/${dono}/desvincular`)).status).toBe(200)
    expect((await pedir('POST', `/api/orfaos/${o.id}/vincular`, { produtoId: sku })).status).toBe(200)
    expect((await pedir('POST', `/api/orfaos/${o.id}/vincular`, { produtoId: sku })).status).toBe(409)
    expect((await pedir('POST', `/api/orfaos/${dono}/vincular`, { produtoId: 999 })).status).toBe(404)
  })
  test('ignorado sai da conta e dos seguros', async () => {
    const { seguros } = (await pedir('GET', '/api/orfaos')).corpo
    const { orfaos } = (await pedir('GET', '/api/contas')).corpo
    await pedir('POST', `/api/orfaos/${seguros[0]}/ignorar`, { ignorado: true })
    expect((await pedir('GET', '/api/contas')).corpo.orfaos).toBe(orfaos - 1)
    expect((await pedir('POST', '/api/orfaos/seguros', { ids: [seguros[0]] })).corpo.vinculados).toBe(0)
  })
})

describe('canais', () => {
  const corpoDe = ({ id: _i, nome: _n, retrato: _r, ...c }: any) => c
  test('prévia não grava; salvar muda a nota', async () => {
    const c = (await pedir('GET', '/api/canais')).corpo[0]
    const novo = { ...corpoDe(c), pesos: { titulo: 0, fotos: 0, atributos: 0, descricao: 0, gtin: 100 } }
    const p = await pedir('POST', '/api/canais/1/previa', novo)
    expect(p.corpo.depois.media).not.toBe(p.corpo.antes.media)
    expect((await pedir('GET', '/api/canais')).corpo[0].retrato).toEqual(p.corpo.antes)
    await pedir('PUT', '/api/canais/1', novo)
    expect((await pedir('GET', '/api/canais')).corpo[0].retrato).toEqual(p.corpo.depois)
  })
  test('pesos que não somam 100 e limites incoerentes', async () => {
    const c = corpoDe((await pedir('GET', '/api/canais')).corpo[0])
    expect((await pedir('PUT', '/api/canais/1', { ...c, pesos: { ...c.pesos, gtin: 99 } })).corpo.erro).toBe('Os pesos precisam somar 100')
    expect((await pedir('PUT', '/api/canais/1', { ...c, tituloIdeal: 90 })).status).toBe(400)
    expect((await pedir('PUT', '/api/canais/1', { ...c, fotosMin: 7 })).status).toBe(400)
  })
})

describe('simulador', () => {
  const envio: Envio = { codigo: 'MER-1', campo: 'preco', antes: 10000, depois: 11000, loteId: 1, tentativa: 1 }
  test('repete a mesma resposta para o mesmo envio e respeita 0% e 100%', async () => {
    const s = simulador(0)
    expect(await s({ id: 1, falhaPct: 50 }).enviar(envio)).toEqual(await s({ id: 1, falhaPct: 50 }).enviar(envio))
    expect(await s({ id: 1, falhaPct: 0 }).enviar(envio)).toEqual({ tipo: 'ok' })
    expect((await s({ id: 1, falhaPct: 100 }).enviar(envio)).tipo).toBe('temporaria')
  })
  test('recusa variação de preço acima do teto do canal, para cima e para baixo', async () => {
    const s = simulador(0)
    expect(await s({ id: 1, falhaPct: 0 }).enviar({ ...envio, depois: 14000 })).toEqual({ tipo: 'ok' })
    expect((await s({ id: 1, falhaPct: 0 }).enviar({ ...envio, depois: 14001 })).tipo).toBe('recusa')
    expect((await s({ id: 1, falhaPct: 0 }).enviar({ ...envio, depois: 5999 })).tipo).toBe('recusa')
    expect((await s({ id: 3, falhaPct: 0 }).enviar({ ...envio, depois: 90000 })).tipo).toBe('ok')
  })
})
