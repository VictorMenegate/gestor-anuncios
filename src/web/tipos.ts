import type { Resumo, EstadoItem } from '../core/lote.ts'
import type { CampoMassa, ItemPlano, ValorMassa } from '../core/massa.ts'
import type { Resultado } from '../core/similaridade.ts'
import type { AnuncioAvaliado, AnuncioSalvo, CanalSalvo, Produto } from '../server/repo.ts'

export type { AnuncioAvaliado, AnuncioSalvo, CanalSalvo, Produto, ItemPlano, EstadoItem }
export interface Matriz { canais: CanalSalvo[]; produtos: Produto[]; anuncios: AnuncioAvaliado[] }
export interface Detalhe {
  anuncio: AnuncioSalvo; produto: Produto | null; canal: CanalSalvo; canais: CanalSalvo[]; irmaos: AnuncioAvaliado[]
  historico: { id: number; em: string; texto: string; loteId: number | null }[]
}
export interface LoteResumo { id: number; nome: string; criadoEm: string; resumo: Resumo }
export interface ItemLote {
  id: number; anuncioId: number; codigo: string; canal: string; produto: string; campo: CampoMassa
  antes: ValorMassa; depois: ValorMassa; estado: EstadoItem; mensagem: string | null; tentativas: number
}
export interface Lote extends LoteResumo { desfazId: number | null; desfeitoPor: number | null; itens: ItemLote[] }
export interface Orfaos {
  canais: { id: number; nome: string }[]; produtos: Produto[]; ocupados: Record<string, number>; seguros: number[]
  orfaos: (AnuncioSalvo & { resultado: Resultado })[]
}
export interface Retrato { media: number | null; comProblema: number; total: number }
export type CanalComRetrato = CanalSalvo & { retrato: Retrato }
