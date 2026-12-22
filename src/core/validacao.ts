import { conferirGtin } from './gtin.ts'
import { tamanho, termosPresentes } from './texto.ts'
import type { Anuncio, Canal, Status } from './tipos.ts'

export type Campo = 'titulo' | 'descricao' | 'preco' | 'gtin' | 'fotos' | 'atributos' | 'status'
export interface Problema { campo: Campo; texto: string }

const CONTATO = /https?:\/\/|www\.|[\w.-]+@[\w-]+\.\w+|\(\d{2}\)\s?9?\d{4}[-\s]?\d{4}/i

/** O que o canal recusaria. Qualidade é outro assunto: fica em nota.ts. */
export function validar(a: Anuncio, canal: Canal): Problema[] {
  const p: Problema[] = []
  const n = tamanho(a.titulo.trim())
  if (!n) p.push({ campo: 'titulo', texto: 'Sem título' })
  if (n > canal.limiteTitulo) p.push({ campo: 'titulo', texto: `Título com ${n} de ${canal.limiteTitulo} caracteres` })
  for (const campo of ['titulo', 'descricao'] as const) {
    const termos = termosPresentes(a[campo], canal.proibidas)
    if (termos.length) p.push({ campo, texto: `Proibido ${campo === 'titulo' ? 'no título' : 'na descrição'}: ${termos.join(', ')}` })
    if (CONTATO.test(a[campo])) p.push({ campo, texto: campo === 'titulo' ? 'Contato no título' : 'Contato na descrição' })
  }
  if (!Number.isSafeInteger(a.preco) || a.preco <= 0) p.push({ campo: 'preco', texto: 'Preço inválido' })
  else if (a.preco < canal.precoMin) p.push({ campo: 'preco', texto: 'Preço abaixo do mínimo do canal' })
  const g = conferirGtin(a.gtin)
  if (!g.ok && (canal.gtinObrigatorio || a.gtin?.trim())) p.push({ campo: 'gtin', texto: g.motivo })
  if (a.fotos.length < canal.fotosMin) p.push({ campo: 'fotos', texto: `Mínimo de ${canal.fotosMin} ${canal.fotosMin === 1 ? 'foto' : 'fotos'}` })
  return p
}

export function podeMudarStatus(de: Status, para: Status): string | null {
  if (de === para) return null
  if (para === 'rascunho') return 'Anúncio publicado não volta a rascunho'
  if (de === 'rascunho' && para === 'pausado') return 'Rascunho não pode ser pausado'
  return null
}

const mudou = (a: Anuncio, b: Anuncio, c: Campo) => JSON.stringify(a[c]) !== JSON.stringify(b[c])

/**
 * O que impede a mudança. Problema antigo num campo que a edição não toca não trava:
 * senão, um GTIN errado de anos atrás impediria reajustar o preço. Ativar confere tudo.
 */
export function impedimentos(antes: Anuncio, depois: Anuncio, canal: Canal): string[] {
  const status = podeMudarStatus(antes.status, depois.status)
  if (status) return [status]
  const problemas = validar(depois, canal)
  if (depois.status === 'ativo' && antes.status !== 'ativo') return problemas.map((p) => p.texto)
  if (depois.status === 'rascunho') return problemas.filter((p) => p.campo === 'preco' && mudou(antes, depois, 'preco')).map((p) => p.texto)
  return problemas.filter((p) => mudou(antes, depois, p.campo)).map((p) => p.texto)
}
