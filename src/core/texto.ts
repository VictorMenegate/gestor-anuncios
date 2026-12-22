export const semAcento = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
export const palavras = (t: string) => semAcento(t).match(/[\p{L}\p{N}]+/gu) ?? []
/** Conta caracteres como a pessoa conta: letra acentuada vale um, mesmo decomposta. */
export const tamanho = (t: string) => [...t.normalize('NFC')].length

/** Termos que aparecem como palavras inteiras e em sequência ("frete grátis" não casa com "frete"). */
export function termosPresentes(texto: string, termos: string[]): string[] {
  const alvo = ` ${palavras(texto).join(' ')} `
  return termos.filter((t) => { const p = palavras(t); return p.length > 0 && alvo.includes(` ${p.join(' ')} `) })
}

export interface Troca { localizar: string; trocar: string; palavraInteira: boolean; exato: boolean }
const ehLetra = (c: string | undefined) => c !== undefined && /[\p{L}\p{N}]/u.test(c)

/** Troca literal, sem expressão regular. Sem `exato`, ignora maiúsculas e acentos. */
export function localizarETrocar(texto: string, t: Troca): { texto: string; vezes: number } {
  const dobra = (c: string) => (t.exato ? c : semAcento(c))
  const letras = [...texto.normalize('NFC')]
  const dobradas = letras.map(dobra)
  const agulha = [...t.localizar.normalize('NFC')].map(dobra)
  if (!agulha.length) return { texto, vezes: 0 }
  let saida = ''
  let vezes = 0
  for (let i = 0; i < letras.length;) {
    const casa = agulha.every((c, j) => dobradas[i + j] === c)
      && (!t.palavraInteira || (!ehLetra(letras[i - 1]) && !ehLetra(letras[i + agulha.length])))
    if (casa) { saida += t.trocar; vezes++; i += agulha.length } else saida += letras[i++]
  }
  // Tirar uma palavra do meio deixaria dois espaços.
  return vezes ? { texto: saida.replace(/\s+/g, ' ').trim(), vezes } : { texto, vezes: 0 }
}

/** Corta no fim de uma palavra; só parte uma palavra se ela sozinha não couber. */
export function cortarTitulo(texto: string, limite: number): string {
  const t = texto.normalize('NFC').replace(/\s+/g, ' ').trim()
  const letras = [...t]
  if (letras.length <= limite) return t
  const corte = letras.slice(0, limite + 1).join('')
  const espaco = corte.lastIndexOf(' ')
  if (espaco <= 0) return letras.slice(0, limite).join('')
  return corte.slice(0, espaco).replace(/(\s+(de|da|do|com|para|e|em|a|o))*[\s,.;:/-]*$/iu, '')
}

export interface Trecho { tipo: 'igual' | 'sai' | 'entra'; texto: string }
/** Diferença por palavra, pela maior subsequência comum. */
export function diferenca(antes: string, depois: string): Trecho[] {
  const a = antes.split(/(\s+)/).filter(Boolean)
  const b = depois.split(/(\s+)/).filter(Boolean)
  const m = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) m[i]![j] = a[i] === b[j] ? m[i + 1]![j + 1]! + 1 : Math.max(m[i + 1]![j]!, m[i]![j + 1]!)
  }
  const brutos: Trecho[] = []
  let i = 0
  let j = 0
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { brutos.push({ tipo: 'igual', texto: a[i]! }); i++; j++ }
    else if (i < a.length && (j >= b.length || m[i + 1]![j]! >= m[i]![j + 1]!)) brutos.push({ tipo: 'sai', texto: a[i++]! })
    else brutos.push({ tipo: 'entra', texto: b[j++]! })
  }
  const juntos: Trecho[] = []
  for (const t of brutos) {
    const u = juntos.at(-1)
    if (u?.tipo === t.tipo) u.texto += t.texto
    else juntos.push({ ...t })
  }
  return juntos
}
