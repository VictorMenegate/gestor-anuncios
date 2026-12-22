import type { CampoMassa, ValorMassa } from './massa.ts'

export const ESTADOS = ['pendente', 'enviando', 'ok', 'falhou', 'recusado', 'conflito'] as const
/**
 * falhou: o canal não respondeu, vale tentar de novo.
 * recusado: o canal leu e disse não; repetir dá a mesma resposta.
 * conflito: o anúncio mudou depois da prévia; precisa de uma prévia nova.
 */
export type EstadoItem = (typeof ESTADOS)[number]
export type RespostaCanal = { tipo: 'ok' } | { tipo: 'temporaria' | 'recusa'; mensagem: string }

export type Decisao = 'enviar' | 'ja_aplicado' | 'conflito'
/** Compara só o campo do lote: mudar o título não atrapalha um lote de preço. */
export function decidirEnvio(item: { antes: ValorMassa; depois: ValorMassa }, atual: ValorMassa): Decisao {
  if (atual === item.depois) return 'ja_aplicado'
  return atual === item.antes ? 'enviar' : 'conflito'
}

export const estadoDaResposta = (r: RespostaCanal): EstadoItem => (r.tipo === 'ok' ? 'ok' : r.tipo === 'recusa' ? 'recusado' : 'falhou')

export const PRESO_MS = 30_000
/** Item em envio há tempo demais: quem o pegou caiu no meio. Pode ser pego de novo. */
export const estaPreso = (enviadoEm: string | null, agora: Date) => !enviadoEm || agora.getTime() - Date.parse(enviadoEm) >= PRESO_MS

export type SituacaoLote = 'andamento' | 'concluido' | 'parcial' | 'falhou'
export interface Resumo { total: number; contas: Record<EstadoItem, number>; restantes: number; situacao: SituacaoLote }
export function resumir(estados: EstadoItem[]): Resumo {
  const contas = Object.fromEntries(ESTADOS.map((e) => [e, 0])) as Record<EstadoItem, number>
  for (const e of estados) contas[e]++
  const restantes = contas.pendente + contas.enviando
  const situacao = restantes ? 'andamento' : contas.ok === estados.length ? 'concluido' : contas.ok ? 'parcial' : 'falhou'
  return { total: estados.length, contas, restantes, situacao }
}

export interface ItemFeito { anuncioId: number; campo: CampoMassa; antes: ValorMassa; depois: ValorMassa; estado: EstadoItem }
/** Itens do lote que desfaz: só o que foi aplicado, trocando as pontas. Rascunho ativado não tem volta. */
export const inverter = (itens: ItemFeito[]) =>
  itens.filter((i) => i.estado === 'ok' && i.antes !== 'rascunho').map((i) => ({ anuncioId: i.anuncioId, campo: i.campo, antes: i.depois, depois: i.antes }))
