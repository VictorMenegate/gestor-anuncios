import { describe, expect, test } from 'vitest'
import { criarBuscador, ler, quaseIgual, vinculosSeguros, type Resultado, type SkuAlvo } from '../src/core/similaridade.ts'

const skus: SkuAlvo[] = [
  { id: 1, nome: 'Café em grãos Serra 250 g', marca: 'Trilho', gtin: '9520000000011', preco: 3990 },
  { id: 2, nome: 'Café em grãos Serra 1 kg', marca: 'Trilho', gtin: '9520000000028', preco: 12900 },
  { id: 3, nome: 'Moedor manual cônico', marca: 'Nanquim', gtin: null, preco: 18900 },
  { id: 4, nome: 'Cafeteira italiana 6 xícaras', marca: 'Lumeira', gtin: null, preco: 9900 },
  { id: 5, nome: 'Cafeteira italiana 3 xícaras', marca: 'Lumeira', gtin: null, preco: 7900 },
]
const buscar = criarBuscador(skus)
const achar = (titulo: string, m: { gtin?: string | null; preco?: number } = {}) => buscar({ titulo, gtin: null, preco: 0, ...m })

describe('leitura', () => {
  test('medidas equivalentes ficam iguais', () => {
    expect(ler('Café 1kg').medidas).toEqual(ler('cafe 1000 g').medidas)
    expect(ler('Chaleira 1,2 L').medidas.get('ml')).toEqual(new Set([1200]))
  })
  test('número colado em palavra não vira medida', () => expect(ler('Filtro 102 grande').medidas.size).toBe(0))
  test('quase igual tolera um erro em palavra longa', () => {
    expect(quaseIgual('moedor', 'moeodr')).toBe(true)
    expect(quaseIgual('moedor', 'moedo')).toBe(true)
    expect(quaseIgual('cafeteira', 'cafetera')).toBe(true)
    expect(quaseIgual('mesa', 'meia')).toBe(false)
    expect(quaseIgual('moedor', 'medidor')).toBe(false)
  })
})

describe('sugestão', () => {
  test('GTIN igual decide, mesmo com título ruim', () => {
    expect(achar('produto importado', { gtin: '9520000000028' })).toMatchObject({ confianca: 'certo', sugestoes: [{ skuId: 2, pontos: 100 }] })
  })
  test('GTIN repetido em dois SKUs pede uma pessoa', () => {
    const b = criarBuscador([skus[0]!, { ...skus[1]!, gtin: skus[0]!.gtin }])
    expect(b({ titulo: 'x', gtin: skus[0]!.gtin, preco: 0 }).confianca).toBe('duvida')
  })
  test('a medida separa irmãos', () => {
    const r = achar('CAFE GRAOS SERRA TRILHO 1000G')
    expect(r).toMatchObject({ confianca: 'provavel', sugestoes: [{ skuId: 2 }, { skuId: 1 }] })
    expect(r.sugestoes[1]!.motivos).toContainEqual({ bom: false, texto: '1000 g, SKU tem 250' })
  })
  test('sem a medida, os irmãos empatam e fica em dúvida', () => {
    expect(achar('Cafeteira italiana Lumeira').confianca).toBe('duvida')
  })
  test('erro de digitação e palavras de enfeite não atrapalham', () => {
    expect(achar('Super Moeodr manual conico Nanquim envio rápido')).toMatchObject({ confianca: 'provavel', sugestoes: [{ skuId: 3 }] })
  })
  test('GTIN diferente e preço distante derrubam', () => {
    const base = achar('Café em grãos Serra Trilho 250 g').sugestoes[0]!.pontos
    const outro = achar('Café em grãos Serra Trilho 250 g', { gtin: '9520000000035', preco: 90000 }).sugestoes[0]!
    expect(outro.pontos).toBeLessThan(base)
    expect(outro.motivos.map((m) => m.texto)).toEqual(expect.arrayContaining(['GTIN diferente', 'Preço distante']))
  })
  test('nada parecido e título vazio', () => {
    expect(achar('Furadeira de impacto')).toEqual({ confianca: null, sugestoes: [] })
    expect(achar('')).toEqual({ confianca: null, sugestoes: [] })
    expect(criarBuscador([])({ titulo: 'x', gtin: null, preco: 1 }).sugestoes).toEqual([])
  })
  test('texto igual sem GTIN nunca chega a 100', () => expect(achar('Moedor manual cônico Nanquim').sugestoes[0]!.pontos).toBe(99))
})

test('em lote: um por SKU e canal, o melhor primeiro, sem os ocupados nem as dúvidas', () => {
  const r = (skuId: number, pontos: number, confianca: Resultado['confianca']): Resultado => ({ confianca, sugestoes: [{ skuId, pontos, motivos: [] }] })
  const v = vinculosSeguros([
    { anuncioId: 1, canalId: 1, resultado: r(1, 80, 'provavel') },
    { anuncioId: 2, canalId: 1, resultado: r(1, 100, 'certo') },
    { anuncioId: 3, canalId: 2, resultado: r(1, 90, 'provavel') },
    { anuncioId: 4, canalId: 2, resultado: r(2, 90, 'duvida') },
    { anuncioId: 5, canalId: 3, resultado: r(3, 95, 'provavel') },
    { anuncioId: 6, canalId: 3, resultado: { confianca: null, sugestoes: [] } },
  ], (c, s) => c === 3 && s === 3)
  expect(v.map((x) => x.anuncioId)).toEqual([2, 3])
})
