import { conferirGtin, mesmoGtin } from './gtin.ts'
import { semAcento } from './texto.ts'

export interface Item { titulo: string; gtin: string | null; preco: number }
export interface SkuAlvo { id: number; nome: string; marca: string; gtin: string | null; preco: number }
export type Confianca = 'certo' | 'provavel' | 'duvida'
export interface Sugestao { skuId: number; pontos: number; motivos: { bom: boolean; texto: string }[] }
export interface Resultado { confianca: Confianca | null; sugestoes: Sugestao[] }

const VAZIAS = new Set(['de', 'da', 'do', 'das', 'dos', 'com', 'para', 'em', 'e', 'a', 'o', 'as', 'os', 'por', 'sem', 'c', 'p'])
const UNIDADES: Record<string, [string, number]> = {
  kg: ['g', 1000], quilo: ['g', 1000], quilos: ['g', 1000], g: ['g', 1], gr: ['g', 1], gramas: ['g', 1],
  l: ['ml', 1000], litro: ['ml', 1000], litros: ['ml', 1000], ml: ['ml', 1],
  xicara: ['xícaras', 1], xicaras: ['xícaras', 1], xic: ['xícaras', 1],
  un: ['un', 1], und: ['un', 1], unidades: ['un', 1], pecas: ['un', 1], pcs: ['un', 1], folhas: ['un', 1],
}
const MEDIDA = new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*(${Object.keys(UNIDADES).sort((a, b) => b.length - a.length).join('|')})(?![a-z0-9])`, 'g')

/** Separa medidas ("1 kg" e "1000g" viram a mesma coisa) das palavras. */
export function ler(texto: string) {
  const medidas = new Map<string, Set<number>>()
  const resto = semAcento(texto).replace(MEDIDA, (_, n: string, u: string) => {
    const [dim, fator] = UNIDADES[u]!
    if (!medidas.has(dim)) medidas.set(dim, new Set())
    medidas.get(dim)!.add(Math.round(Number(n.replace(',', '.')) * fator))
    return ' '
  })
  const termos = new Set((resto.match(/[a-z0-9]+/g) ?? []).filter((t) => !VAZIAS.has(t)).map((t) => (t.length > 3 ? t.replace(/s$/, '') : t)))
  return { termos, medidas }
}

/** Uma letra a mais, a menos, trocada ou invertida com a vizinha. */
export function quaseIgual(a: string, b: string): boolean {
  if (a === b) return true
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  const ra = a.slice(i)
  const rb = b.slice(i)
  if (ra.length === rb.length) return ra.slice(1) === rb.slice(1) || (ra[0] === rb[1] && ra[1] === rb[0] && ra.slice(2) === rb.slice(2))
  return ra.length > rb.length ? ra.slice(1) === rb : ra === rb.slice(1)
}

const texto = (s: SkuAlvo) => `${s.nome} ${s.marca}`

/** Monta o índice uma vez e compara vários anúncios contra o mesmo catálogo. */
export function criarBuscador(skus: SkuAlvo[]) {
  const lidos = skus.map((s) => ({ s, ...ler(texto(s)) }))
  const em = new Map<string, number>()
  for (const l of lidos) for (const t of l.termos) em.set(t, (em.get(t) ?? 0) + 1)
  // Termo raro no catálogo identifica; "café", que está em quase tudo, não.
  const peso = (t: string) => Math.log(1 + skus.length / (em.get(t) ?? 1))

  return (a: Item, limite = 3): Resultado => {
    const alvo = ler(a.titulo)
    const termosAlvo = [...alvo.termos]
    const sugestoes = lidos.map(({ s, termos, medidas }): Sugestao => {
      const motivos: Sugestao['motivos'] = []
      if (mesmoGtin(a.gtin, s.gtin)) return { skuId: s.id, pontos: 100, motivos: [{ bom: true, texto: 'Mesmo GTIN' }] }
      let comum = 0
      let total = 0
      const achados: string[] = []
      for (const t of termos) {
        const p = peso(t)
        total += p
        if (alvo.termos.has(t)) { comum += p; achados.push(t) }
        else if (termosAlvo.some((x) => quaseIgual(x, t))) { comum += p * 0.85; achados.push(t) }
      }
      let nota = total ? comum / total : 0
      if (achados.length) motivos.push({ bom: true, texto: `${achados.length} de ${termos.size} palavras` })
      for (const [dim, valores] of medidas) {
        const outros = alvo.medidas.get(dim)
        if (!outros) continue
        const igual = [...valores].some((v) => outros.has(v))
        if (igual) motivos.push({ bom: true, texto: `Mesma medida: ${[...valores].join(', ')} ${dim}` })
        else { nota *= 0.5; motivos.push({ bom: false, texto: `${[...outros].join(', ')} ${dim}, SKU tem ${[...valores].join(', ')}` }) }
      }
      if (conferirGtin(a.gtin).ok && conferirGtin(s.gtin).ok) { nota *= 0.6; motivos.push({ bom: false, texto: 'GTIN diferente' }) }
      if (a.preco > 0 && s.preco > 0 && Math.max(a.preco, s.preco) > 2.5 * Math.min(a.preco, s.preco)) {
        nota *= 0.85
        motivos.push({ bom: false, texto: 'Preço distante' })
      }
      return { skuId: s.id, pontos: Math.min(99, Math.round(nota * 100)), motivos }
    }).filter((s) => s.pontos >= 35).sort((x, y) => y.pontos - x.pontos || x.skuId - y.skuId)

    const [um, dois] = sugestoes
    let confianca: Confianca | null = null
    // Dois SKUs com o mesmo GTIN, ou dois quase empatados, pedem uma pessoa.
    if (um) {
      const folga = um.pontos - (dois?.pontos ?? 0)
      confianca = um.pontos === 100 && folga > 0 ? 'certo' : um.pontos >= 70 && folga >= 10 ? 'provavel' : 'duvida'
    }
    return { confianca, sugestoes: sugestoes.slice(0, limite) }
  }
}

export interface Candidato { anuncioId: number; canalId: number; resultado: Resultado }
/** Vínculos seguros para aplicar de uma vez: um anúncio por SKU em cada canal, o mais parecido primeiro. */
export function vinculosSeguros(candidatos: Candidato[], ocupado: (canalId: number, skuId: number) => boolean) {
  const usados = new Set<string>()
  return candidatos
    .filter((c) => c.resultado.confianca === 'certo' || c.resultado.confianca === 'provavel')
    .map((c) => ({ anuncioId: c.anuncioId, canalId: c.canalId, skuId: c.resultado.sugestoes[0]!.skuId, pontos: c.resultado.sugestoes[0]!.pontos }))
    .sort((a, b) => b.pontos - a.pontos || a.anuncioId - b.anuncioId)
    .filter((v) => {
      const chave = `${v.canalId}:${v.skuId}`
      if (usados.has(chave) || ocupado(v.canalId, v.skuId)) return false
      usados.add(chave)
      return true
    })
}
