import type { RespostaCanal } from '../core/lote.ts'
import type { CampoMassa, ValorMassa } from '../core/massa.ts'

export interface Envio { codigo: string; campo: CampoMassa; antes: ValorMassa; depois: ValorMassa; loteId: number; tentativa: number }
/** O que um canal de verdade precisaria implementar. */
export interface AdaptadorCanal { enviar(e: Envio): Promise<RespostaCanal> }
export type FabricaAdaptador = (canal: { id: number; falhaPct: number }) => AdaptadorCanal

/** FNV-1a: mesma entrada, mesma falha. A demonstração se repete igual. */
function sorte(texto: string): number {
  let h = 2166136261
  for (let i = 0; i < texto.length; i++) h = Math.imul(h ^ texto.charCodeAt(i), 16777619)
  h ^= h >>> 15
  return ((Math.imul(h, 2246822507) >>> 0) >>> 8) % 100
}

/** Regra que só o canal conhece: a prévia não tem como prever a recusa. */
const VARIACAO_MAXIMA: Record<number, number> = { 1: 40, 2: 30 }
const FALHAS = ['Canal não respondeu', 'Limite de envios atingido', 'Canal em manutenção']

export const simulador = (demoraMs = 90): FabricaAdaptador => (canal) => ({
  async enviar(e) {
    if (demoraMs) await new Promise((ok) => setTimeout(ok, demoraMs))
    const n = sorte(`${e.loteId}|${e.codigo}|${e.tentativa}`)
    if (n < canal.falhaPct) return { tipo: 'temporaria', mensagem: FALHAS[n % FALHAS.length]! }
    const teto = VARIACAO_MAXIMA[canal.id]
    if (e.campo === 'preco' && teto && Math.abs(Number(e.depois) - Number(e.antes)) * 100 > teto * Number(e.antes)) {
      return { tipo: 'recusa', mensagem: `Canal não aceita variação acima de ${teto}%` }
    }
    return { tipo: 'ok' }
  },
})
