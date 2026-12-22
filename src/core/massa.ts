import { localizarETrocar, type Troca } from './texto.ts'
import type { Anuncio, Canal, Status } from './tipos.ts'
import { impedimentos } from './validacao.ts'

export type Operacao =
  | { tipo: 'preco'; modo: 'percentual'; /** Pontos-base: 1000 = +10%. */ valor: number; final: number | null }
  | { tipo: 'preco'; modo: 'soma' | 'fixo'; /** Centavos. */ valor: number; final: number | null }
  | { tipo: 'status'; para: 'ativo' | 'pausado' }
  | ({ tipo: 'titulo' } & Troca)

export type CampoMassa = Operacao['tipo']
export type ValorMassa = string | number
export interface ItemPlano {
  anuncioId: number
  campo: CampoMassa
  antes: ValorMassa
  depois: ValorMassa
  situacao: 'muda' | 'igual' | 'bloqueado'
  motivos: string[]
}

/** Preço mais próximo que termina nos centavos pedidos; no empate, o maior. */
export function ajustarFinal(preco: number, final: number | null): number {
  if (final === null || preco <= 0) return preco
  return Math.max(0, Math.floor((preco - final + 50) / 100)) * 100 + final
}

export function novoPreco(preco: number, op: Extract<Operacao, { tipo: 'preco' }>): number {
  const bruto = op.modo === 'fixo' ? op.valor : op.modo === 'soma' ? preco + op.valor : Math.round((preco * (10000 + op.valor)) / 10000)
  return ajustarFinal(bruto, op.final)
}

/**
 * Transforma a operação em valores finais por anúncio. O lote guarda "de 80,00 para 88,00",
 * nunca "mais 10%": repetir um envio que falhou não aplica o aumento duas vezes.
 */
export function planejar(op: Operacao, alvos: { id: number; anuncio: Anuncio; canal: Canal }[]): ItemPlano[] {
  return alvos.map(({ id, anuncio, canal }) => {
    let depois: Anuncio
    let motivoIgual = 'Já está assim'
    if (op.tipo === 'preco') depois = { ...anuncio, preco: novoPreco(anuncio.preco, op) }
    else if (op.tipo === 'status') depois = { ...anuncio, status: op.para }
    else {
      const r = localizarETrocar(anuncio.titulo, op)
      if (!r.vezes) motivoIgual = 'Texto não encontrado'
      depois = { ...anuncio, titulo: r.texto }
    }
    const base = { anuncioId: id, campo: op.tipo, antes: anuncio[op.tipo], depois: depois[op.tipo] }
    if (base.antes === base.depois) return { ...base, situacao: 'igual' as const, motivos: [motivoIgual] }
    const motivos = impedimentos(anuncio, depois, canal)
    return { ...base, situacao: motivos.length ? 'bloqueado' as const : 'muda' as const, motivos }
  })
}

const STATUS: Record<Status, string> = { ativo: 'Ativar', pausado: 'Pausar', rascunho: 'Rascunho' }
const reais = (c: number) => (Math.abs(c) / 100).toFixed(2).replace('.', ',')

export function descrever(op: Operacao): string {
  if (op.tipo === 'status') return STATUS[op.para]
  if (op.tipo === 'titulo') return op.trocar ? `Título: “${op.localizar}” por “${op.trocar}”` : `Título: tirar “${op.localizar}”`
  const sinal = op.valor < 0 ? '−' : '+'
  if (op.modo === 'fixo') return `Preço: R$ ${reais(op.valor)}`
  return op.modo === 'soma' ? `Preço: ${sinal}R$ ${reais(op.valor)}` : `Preço: ${sinal}${String(Math.abs(op.valor) / 100).replace('.', ',')}%`
}
