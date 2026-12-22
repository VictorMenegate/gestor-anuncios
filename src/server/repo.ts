import { avaliar, type Avaliacao } from '../core/nota.ts'
import type { Anuncio, Canal, Categoria, Sku, Status } from '../core/tipos.ts'
import { validar, type Problema } from '../core/validacao.ts'
import type { Db } from './db.ts'
import { ErroDeRegra } from './erros.ts'

export interface CanalSalvo extends Canal { id: number; falhaPct: number }
export interface Produto extends Sku { id: number; sku: string; preco: number; atributos: Record<string, string> }
export interface AnuncioSalvo extends Anuncio {
  id: number; canalId: number; produtoId: number | null; codigo: string; ignorado: boolean; versao: number; atualizadoEm: string
}
export interface AnuncioAvaliado extends AnuncioSalvo { avaliacao: Avaliacao; problemas: Problema[] }

type LinhaCanal = { id: number; nome: string; regras: string; falha_pct: number }
type LinhaProduto = { id: number; sku: string; nome: string; marca: string; categoria: Categoria; gtin: string | null; preco: number; atributos: string }
type LinhaAnuncio = {
  id: number; canal_id: number; produto_id: number | null; codigo: string; titulo: string; descricao: string; preco: number
  status: Status; gtin: string | null; fotos: string; atributos: string; ignorado: number; versao: number; atualizado_em: string
}

const lerCanal = (l: LinhaCanal): CanalSalvo => ({ ...(JSON.parse(l.regras) as Omit<Canal, 'nome'>), id: l.id, nome: l.nome, falhaPct: l.falha_pct })
const lerProduto = (l: LinhaProduto): Produto => ({ ...l, atributos: JSON.parse(l.atributos) as Record<string, string> })
const lerAnuncio = (l: LinhaAnuncio): AnuncioSalvo => ({
  id: l.id, canalId: l.canal_id, produtoId: l.produto_id, codigo: l.codigo, titulo: l.titulo, descricao: l.descricao, preco: l.preco, status: l.status,
  gtin: l.gtin, fotos: JSON.parse(l.fotos) as string[], atributos: JSON.parse(l.atributos) as Record<string, string>,
  ignorado: l.ignorado === 1, versao: l.versao, atualizadoEm: l.atualizado_em,
})

function exigir<T>(v: T | undefined, nome: string): T {
  if (v === undefined) throw new ErroDeRegra(`${nome} não encontrado`, 404)
  return v
}

export const criarRepo = (db: Db) => ({
  canais: () => db.all<LinhaCanal>('SELECT * FROM canal ORDER BY id').map(lerCanal),
  canal: (id: number) => lerCanal(exigir(db.get<LinhaCanal>('SELECT * FROM canal WHERE id = ?', id), 'Canal')),
  produtos: () => db.all<LinhaProduto>('SELECT * FROM produto ORDER BY id').map(lerProduto),
  produto: (id: number) => lerProduto(exigir(db.get<LinhaProduto>('SELECT * FROM produto WHERE id = ?', id), 'Produto')),
  vinculados: () => db.all<LinhaAnuncio>('SELECT * FROM anuncio WHERE produto_id IS NOT NULL ORDER BY id').map(lerAnuncio),
  orfaos: () => db.all<LinhaAnuncio>('SELECT * FROM anuncio WHERE produto_id IS NULL ORDER BY id').map(lerAnuncio),
  doProduto: (id: number) => db.all<LinhaAnuncio>('SELECT * FROM anuncio WHERE produto_id = ? ORDER BY canal_id', id).map(lerAnuncio),
  anuncio: (id: number) => lerAnuncio(exigir(db.get<LinhaAnuncio>('SELECT * FROM anuncio WHERE id = ?', id), 'Anúncio')),
  anotar: (anuncioId: number, em: string, texto: string, loteId: number | null = null) =>
    db.run('INSERT INTO historico (anuncio_id, em, texto, lote_id) VALUES (?, ?, ?, ?)', anuncioId, em, texto, loteId),
})
export type Repo = ReturnType<typeof criarRepo>

export const comNota = (a: AnuncioSalvo, canal: Canal, sku: Sku | null): AnuncioAvaliado => ({ ...a, avaliacao: avaliar(a, canal, sku), problemas: validar(a, canal) })
