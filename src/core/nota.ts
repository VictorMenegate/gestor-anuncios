import { conferirGtin, mesmoGtin } from './gtin.ts'
import { palavras, tamanho, termosPresentes } from './texto.ts'
import { CRITERIOS, FICHA, type Anuncio, type Canal, type CriterioId, type Sku } from './tipos.ts'
import { validar } from './validacao.ts'

export interface Criterio { id: CriterioId; peso: number; pontos: number; faltas: string[] }
export interface Avaliacao { nota: number; criterios: Criterio[] }
/** Fração exata, para o arredondamento não depender de ponto flutuante. */
type Parte = { feito: number; total: number; faltas: string[] }

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

export const atributosPedidos = (canal: Canal, sku: Sku | null) =>
  sku ? FICHA[sku.categoria].filter((a) => !canal.dispensa.includes(a)) : ['Marca']

function titulo(a: Anuncio, canal: Canal, sku: Sku | null): Parte {
  const bloqueios = validar(a, canal).filter((p) => p.campo === 'titulo')
  if (bloqueios.length) return { feito: 0, total: 4, faltas: bloqueios.map((b) => b.texto) }
  const faltas: string[] = []
  const curto = canal.tituloIdeal - tamanho(a.titulo.trim())
  if (curto > 0) faltas.push(`Título: mais ${plural(curto, 'caractere', 'caracteres')}`)
  if (sku && !termosPresentes(a.titulo, [sku.marca]).length) faltas.push(`Marca “${sku.marca}” no título`)
  const gritadas = (a.titulo.match(/\p{L}+/gu) ?? []).filter((p) => p.length >= 4 && p === p.toUpperCase())
  if (gritadas.length >= 2) faltas.push('Título em maiúsculas')
  const longas = palavras(a.titulo).filter((p) => p.length >= 4)
  const repetida = longas.find((p, i) => longas.indexOf(p) !== i)
  if (repetida) faltas.push(`Palavra repetida no título: ${repetida}`)
  return { feito: 4 - faltas.length, total: 4, faltas }
}

function fotos(a: Anuncio, canal: Canal): Parte {
  const falta = canal.fotosIdeal - a.fotos.length
  return { feito: Math.min(a.fotos.length, canal.fotosIdeal), total: canal.fotosIdeal, faltas: falta > 0 ? [`Mais ${plural(falta, 'foto', 'fotos')}`] : [] }
}

function atributos(a: Anuncio, canal: Canal, sku: Sku | null): Parte {
  const pedidos = atributosPedidos(canal, sku)
  const vazios = pedidos.filter((n) => !a.atributos[n]?.trim())
  return { feito: pedidos.length - vazios.length, total: pedidos.length, faltas: vazios.length ? [`Preencher ${vazios.join(', ')}`] : [] }
}

function descricao(a: Anuncio, canal: Canal): Parte {
  const total = canal.descricaoIdeal
  const bloqueios = validar(a, canal).filter((p) => p.campo === 'descricao')
  if (bloqueios.length) return { feito: 0, total, faltas: bloqueios.map((b) => b.texto) }
  // Espaço repetido não conta como texto.
  const n = tamanho(a.descricao.replace(/\s+/g, ' ').trim())
  return { feito: Math.min(n, total), total, faltas: n < total ? [`Descrição: mais ${plural(total - n, 'caractere', 'caracteres')}`] : [] }
}

function gtin(a: Anuncio, sku: Sku | null): Parte {
  const g = conferirGtin(a.gtin)
  if (!g.ok) return { feito: 0, total: 1, faltas: [g.motivo] }
  if (sku && conferirGtin(sku.gtin).ok && !mesmoGtin(a.gtin, sku.gtin)) return { feito: 0, total: 1, faltas: ['GTIN diferente do SKU'] }
  return { feito: 1, total: 1, faltas: [] }
}

/** Nota de 0 a 100. A soma dos pontos exibidos é sempre a nota, e o peso inteiro só sai com o critério completo. */
export function avaliar(a: Anuncio, canal: Canal, sku: Sku | null): Avaliacao {
  const partes: Record<CriterioId, Parte> = {
    titulo: titulo(a, canal, sku), fotos: fotos(a, canal), atributos: atributos(a, canal, sku),
    descricao: descricao(a, canal), gtin: gtin(a, sku),
  }
  const criterios = CRITERIOS.map(({ id }) => {
    const { feito, total, faltas } = partes[id]
    const peso = canal.pesos[id]
    return { id, peso, faltas, pontos: total === 0 ? peso : Math.floor((peso * feito) / total) }
  })
  return { nota: criterios.reduce((s, c) => s + c.pontos, 0), criterios }
}

/** O que falta, do que rende mais pontos para o que rende menos. */
export const oQueFalta = (av: Avaliacao) =>
  av.criterios.filter((c) => c.pontos < c.peso).map((c) => ({ id: c.id, ganho: c.peso - c.pontos, faltas: c.faltas })).sort((a, b) => b.ganho - a.ganho)

export type Faixa = 'bom' | 'aviso' | 'ruim'
export const faixa = (nota: number): Faixa => (nota >= 85 ? 'bom' : nota >= 60 ? 'aviso' : 'ruim')
export const media = (notas: number[]) => (notas.length ? Math.round(notas.reduce((s, n) => s + n, 0) / notas.length) : null)
