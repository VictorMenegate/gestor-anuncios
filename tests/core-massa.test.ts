import { describe, expect, test } from 'vitest'
import { decidirEnvio, estadoDaResposta, estaPreso, inverter, resumir } from '../src/core/lote.ts'
import { ajustarFinal, descrever, novoPreco, planejar, type Operacao } from '../src/core/massa.ts'
import { cortarTitulo, diferenca, localizarETrocar, tamanho } from '../src/core/texto.ts'
import { anuncio, canal } from './base.ts'

const troca = (texto: string, localizar: string, trocar: string, m = {}) => localizarETrocar(texto, { localizar, trocar, palavraInteira: true, exato: false, ...m })

describe('localizar e trocar', () => {
  test('ignora acento e caixa e preserva o resto', () => {
    expect(troca('Xícara de CAFÉ Trilho', 'xicara', 'Caneca')).toEqual({ texto: 'Caneca de CAFÉ Trilho', vezes: 1 })
    expect(troca('Café e cafe', 'café', 'Chá')).toEqual({ texto: 'Chá e Chá', vezes: 2 })
  })
  test('exato respeita acento e caixa', () => expect(troca('Café e cafe', 'cafe', 'chá', { exato: true })).toEqual({ texto: 'Café e chá', vezes: 1 }))
  test('palavra inteira', () => {
    expect(troca('Cafeteira de café', 'cafe', 'chá').texto).toBe('Cafeteira de chá')
    expect(troca('Cafeteira', 'cafe', 'Bule', { palavraInteira: false }).texto).toBe('Buleteira')
  })
  test('símbolo de expressão regular é texto comum', () => {
    expect(troca('Filtro (V60) 1.5', '(V60)', '$&').texto).toBe('Filtro $& 1.5')
    expect(troca('Filtro 1x5', '1.5', '2').vezes).toBe(0)
  })
  test('tirar palavra não deixa espaço duplo', () => expect(troca('Moedor super manual', 'super', '').texto).toBe('Moedor manual'))
  test('sem achar, o texto volta intocado', () => expect(troca('a  b', 'z', 'y')).toEqual({ texto: 'a  b', vezes: 0 }))
  test('busca vazia não faz nada', () => expect(troca('abc', '', 'x').vezes).toBe(0))
  test('troca que contém o termo não entra em laço', () => expect(troca('café café', 'café', 'café café').texto).toBe('café café café café'))
  test('acento decomposto', () => expect(troca('cafe\u0301 bom', 'café', 'chá').texto).toBe('chá bom'))
})

describe('cortar título e diferença', () => {
  test('corta em palavra e não termina em preposição', () => {
    expect(cortarTitulo('Cafeteira italiana de alumínio', 21)).toBe('Cafeteira italiana')
    expect(cortarTitulo('Cafeteira italiana', 18)).toBe('Cafeteira italiana')
    expect(cortarTitulo('Superlongapalavra', 5)).toBe('Super')
  })
  test('nunca passa do limite', () => {
    const t = 'Kit de xícaras de café em porcelana com pires, 6 peças e colher'
    for (let n = 1; n < 70; n++) expect(tamanho(cortarTitulo(t, n))).toBeLessThanOrEqual(n)
  })
  test('diferença reconstrói os dois lados', () => {
    const a = 'Moedor manual de café Trilho'
    const b = 'Moedor Trilho manual para café'
    const d = diferenca(a, b)
    expect(d.filter((t) => t.tipo !== 'entra').map((t) => t.texto).join('')).toBe(a)
    expect(d.filter((t) => t.tipo !== 'sai').map((t) => t.texto).join('')).toBe(b)
  })
  test('mostra só a palavra trocada', () => expect(diferenca('Bule azul 1 l', 'Bule preto 1 l')).toEqual([
    { tipo: 'igual', texto: 'Bule ' }, { tipo: 'sai', texto: 'azul' }, { tipo: 'entra', texto: 'preto' }, { tipo: 'igual', texto: ' 1 l' },
  ]))
  test('de vazio e para vazio', () => {
    expect(diferenca('', 'a')).toEqual([{ tipo: 'entra', texto: 'a' }])
    expect(diferenca('a', 'a')).toEqual([{ tipo: 'igual', texto: 'a' }])
  })
})

describe('preço em massa', () => {
  test('final mais próximo, com empate para cima', () => {
    expect(ajustarFinal(8234, 90)).toBe(8190)
    expect(ajustarFinal(8240, 90)).toBe(8290)
    expect(ajustarFinal(8240, null)).toBe(8240)
    expect(ajustarFinal(10, 90)).toBe(90)
  })
  test('percentual, soma e fixo', () => {
    const p = (modo: 'percentual' | 'soma' | 'fixo', valor: number, final: number | null = null) => novoPreco(7990, { tipo: 'preco', modo, valor, final })
    expect(p('percentual', 1000)).toBe(8789)
    expect(p('percentual', -1000)).toBe(7191)
    expect(p('percentual', 1000, 90)).toBe(8790)
    expect(p('soma', -500)).toBe(7490)
    expect(p('fixo', 5000)).toBe(5000)
  })
  test('desconto maior que o preço é bloqueado, nunca vira preço positivo', () => {
    const op: Operacao = { tipo: 'preco', modo: 'soma', valor: -9000, final: 90 }
    expect(planejar(op, [{ id: 1, anuncio: anuncio(), canal: canal() }])[0]).toMatchObject({ situacao: 'bloqueado', motivos: ['Preço inválido'], depois: -1000 })
  })
})

describe('plano', () => {
  test('separa o que muda, o que já está e o que o canal recusaria', () => {
    const op: Operacao = { tipo: 'titulo', localizar: 'alumínio', trocar: 'alumínio polido', palavraInteira: true, exato: false }
    const plano = planejar(op, [
      { id: 1, anuncio: anuncio(), canal: canal() },
      { id: 2, anuncio: anuncio(), canal: canal({ limiteTitulo: 50 }) },
      { id: 3, anuncio: anuncio({ titulo: 'Bule' }), canal: canal() },
    ])
    expect(plano.map((p) => [p.situacao, p.motivos])).toEqual([['muda', []], ['bloqueado', ['Título com 54 de 50 caracteres']], ['igual', ['Texto não encontrado']]])
  })
  test('ativar confere o anúncio inteiro; rascunho não pausa', () => {
    const s = (para: 'ativo' | 'pausado', a: Parameters<typeof anuncio>[0]) => planejar({ tipo: 'status', para }, [{ id: 1, anuncio: anuncio(a), canal: canal() }])[0]!
    expect(s('ativo', { status: 'rascunho', fotos: [], gtin: null }).motivos).toEqual(['Sem GTIN', 'Mínimo de 1 foto'])
    expect(s('pausado', { status: 'rascunho' }).situacao).toBe('bloqueado')
    expect(s('ativo', {}).motivos).toEqual(['Já está assim'])
  })
  test('descrição da operação', () => {
    expect(descrever({ tipo: 'preco', modo: 'percentual', valor: -750, final: null })).toBe('Preço: −7,5%')
    expect(descrever({ tipo: 'preco', modo: 'soma', valor: 500, final: null })).toBe('Preço: +R$ 5,00')
    expect(descrever({ tipo: 'titulo', localizar: 'super', trocar: '', palavraInteira: true, exato: false })).toBe('Título: tirar “super”')
  })
})

describe('lote', () => {
  test('decide pelo valor atual do campo', () => {
    const item = { antes: 8000, depois: 8800 }
    expect(decidirEnvio(item, 8000)).toBe('enviar')
    expect(decidirEnvio(item, 8800)).toBe('ja_aplicado')
    expect(decidirEnvio(item, 7500)).toBe('conflito')
  })
  test('só falha temporária fica para tentar de novo', () => {
    expect(estadoDaResposta({ tipo: 'temporaria', mensagem: '' })).toBe('falhou')
    expect(estadoDaResposta({ tipo: 'recusa', mensagem: '' })).toBe('recusado')
  })
  test('situação', () => {
    expect(resumir(['ok', 'ok']).situacao).toBe('concluido')
    expect(resumir(['ok', 'falhou']).situacao).toBe('parcial')
    expect(resumir(['recusado', 'falhou']).situacao).toBe('falhou')
    expect(resumir(['ok', 'enviando', 'pendente'])).toMatchObject({ situacao: 'andamento', restantes: 2, total: 3 })
  })
  test('envio preso volta para a fila depois de 30 s', () => {
    const agora = new Date('2026-01-10T12:00:30Z')
    expect(estaPreso('2026-01-10T12:00:00Z', agora)).toBe(true)
    expect(estaPreso('2026-01-10T12:00:01Z', agora)).toBe(false)
    expect(estaPreso(null, agora)).toBe(true)
  })
  test('desfazer troca as pontas só do que foi aplicado', () => {
    const i = { campo: 'preco' as const, antes: 1, depois: 2 }
    expect(inverter([
      { ...i, anuncioId: 1, estado: 'ok' }, { ...i, anuncioId: 2, estado: 'falhou' },
      { anuncioId: 3, campo: 'status', antes: 'rascunho', depois: 'ativo', estado: 'ok' },
    ])).toEqual([{ anuncioId: 1, campo: 'preco', antes: 2, depois: 1 }])
  })
})
