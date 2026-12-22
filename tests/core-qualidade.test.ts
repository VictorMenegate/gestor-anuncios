import { describe, expect, test } from 'vitest'
import { conferirGtin, digitoGtin, mesmoGtin } from '../src/core/gtin.ts'
import { avaliar, faixa, media, oQueFalta } from '../src/core/nota.ts'
import { impedimentos, podeMudarStatus, validar } from '../src/core/validacao.ts'
import { anuncio, canal, sku } from './base.ts'

const pontos = (av: ReturnType<typeof avaliar>, id: string) => av.criterios.find((c) => c.id === id)!

describe('GTIN', () => {
  test('dígito dos quatro tamanhos', () => {
    // 4006381333931 e 036000291452 são os exemplos clássicos de EAN-13 e UPC-A.
    expect(digitoGtin('400638133393')).toBe(1)
    expect(digitoGtin('03600029145')).toBe(2)
    expect(digitoGtin('9638507')).toBe(4)
    expect(conferirGtin('4006381333931')).toEqual({ ok: true })
    expect(conferirGtin(' 036000291452 ')).toEqual({ ok: true })
    expect(conferirGtin('96385074')).toEqual({ ok: true })
    expect(conferirGtin(`1952000000001${digitoGtin('1952000000001')}`)).toEqual({ ok: true })
  })
  test.each([
    [null, 'Sem GTIN'], ['   ', 'Sem GTIN'], ['95200A0000011', 'GTIN só tem números'], ['123456789', 'GTIN com 9 dígitos'],
    ['0000000000000', 'GTIN zerado'], ['4006381333932', 'Dígito do GTIN deveria ser 1'],
  ])('recusa %s', (g, motivo) => expect(conferirGtin(g)).toEqual({ ok: false, motivo }))
  test('código interno da loja tem dígito certo e mesmo assim não vale', () => {
    for (const corpo of ['200000000001', '029000000001', '040000000001', '20000000001', '0200001']) {
      expect(conferirGtin(corpo + digitoGtin(corpo))).toEqual({ ok: false, motivo: 'GTIN de uso interno' })
    }
  })
  test('GTIN-12 é igual ao GTIN-13 com zero; inválido não é igual a nada', () => {
    expect(mesmoGtin('036000291452', '0036000291452')).toBe(true)
    expect(mesmoGtin('123', '123')).toBe(false)
    expect(mesmoGtin(null, null)).toBe(false)
  })
})

describe('validação', () => {
  test('anúncio bom não tem problema', () => expect(validar(anuncio(), canal())).toEqual([]))
  test('limite de título conta letra, não byte nem acento solto', () => {
    expect(validar(anuncio({ titulo: 'é'.repeat(60) }), canal())).toEqual([])
    expect(validar(anuncio({ titulo: 'e\u0301'.repeat(60) }), canal())).toEqual([])
    expect(validar(anuncio({ titulo: 'é'.repeat(61) }), canal())).toEqual([{ campo: 'titulo', texto: 'Título com 61 de 60 caracteres' }])
  })
  test('palavra proibida ignora acento e caixa, e só casa inteira', () => {
    expect(validar(anuncio({ titulo: 'Cafeteira FRETE GRATIS' }), canal())).toEqual([{ campo: 'titulo', texto: 'Proibido no título: frete grátis' }])
    expect(validar(anuncio({ titulo: 'Cafeteira frete, grátis!' }), canal())).toHaveLength(1)
    expect(validar(anuncio({ titulo: 'Cafeteira com frete' }), canal())).toEqual([])
    expect(validar(anuncio({ titulo: 'Cafeteira promoções' }), canal())).toEqual([])
  })
  test('contato na descrição', () => {
    for (const d of ['Chame em (11) 90000-0012', 'loja@example.com', 'veja www.example.com', 'https://example.com']) {
      expect(validar(anuncio({ descricao: d }), canal())).toEqual([{ campo: 'descricao', texto: 'Contato na descrição' }])
    }
    expect(validar(anuncio({ descricao: 'Medidas (20) 30x40, código 9520000000011' }), canal())).toEqual([])
  })
  test('GTIN ausente só é problema onde é obrigatório; errado é problema em todos', () => {
    const livre = canal({ gtinObrigatorio: false })
    expect(validar(anuncio({ gtin: null }), livre)).toEqual([])
    expect(validar(anuncio({ gtin: '9520000000012' }), livre)).toHaveLength(1)
    expect(validar(anuncio({ gtin: null }), canal())).toHaveLength(1)
  })
  test('preço', () => {
    expect(validar(anuncio({ preco: 0 }), canal())[0]!.texto).toBe('Preço inválido')
    expect(validar(anuncio({ preco: 10.5 }), canal())[0]!.texto).toBe('Preço inválido')
    expect(validar(anuncio({ preco: 499 }), canal())[0]!.texto).toBe('Preço abaixo do mínimo do canal')
    expect(validar(anuncio({ preco: 500 }), canal())).toEqual([])
  })
  test('transições de status', () => {
    expect(podeMudarStatus('rascunho', 'ativo')).toBeNull()
    expect(podeMudarStatus('pausado', 'ativo')).toBeNull()
    expect(podeMudarStatus('ativo', 'rascunho')).toMatch(/não volta/)
    expect(podeMudarStatus('rascunho', 'pausado')).toMatch(/Rascunho/)
  })
  test('problema antigo não trava campo que não foi tocado, mas trava a ativação', () => {
    const velho = anuncio({ gtin: '9520000000012' })
    expect(impedimentos(velho, { ...velho, preco: 9000 }, canal())).toEqual([])
    expect(impedimentos(velho, { ...velho, status: 'pausado' }, canal())).toEqual([])
    const pausado = { ...velho, status: 'pausado' as const }
    expect(impedimentos(pausado, { ...pausado, status: 'ativo' }, canal())).toEqual(['Dígito do GTIN deveria ser 1'])
  })
  test('rascunho aceita texto incompleto, mas não preço impossível', () => {
    const r = anuncio({ status: 'rascunho' })
    expect(impedimentos(r, { ...r, titulo: '', fotos: [] }, canal())).toEqual([])
    expect(impedimentos(r, { ...r, preco: 0 }, canal())).toEqual(['Preço inválido'])
  })
})

describe('nota', () => {
  test('completo vale 100', () => {
    const av = avaliar(anuncio(), canal(), sku)
    expect(av.nota).toBe(100)
    expect(oQueFalta(av)).toEqual([])
  })
  test('vazio vale zero e lista tudo, do maior ganho para o menor', () => {
    const av = avaliar(anuncio({ titulo: '', descricao: '', fotos: [], atributos: {}, gtin: null }), canal(), sku)
    expect(av.nota).toBe(0)
    expect(oQueFalta(av).map((f) => f.id)).toEqual(['titulo', 'fotos', 'atributos', 'descricao', 'gtin'])
  })
  test('nota mais o que falta fecha em 100, com qualquer peso', () => {
    for (const pesos of [{ titulo: 33, fotos: 33, atributos: 17, descricao: 11, gtin: 6 }, { titulo: 0, fotos: 100, atributos: 0, descricao: 0, gtin: 0 }]) {
      for (let f = 0; f <= 5; f++) {
        const av = avaliar(anuncio({ fotos: Array(f).fill('Frente'), descricao: 'x'.repeat(f * 13), atributos: {} }), canal({ pesos }), sku)
        expect(av.nota + oQueFalta(av).reduce((s, x) => s + x.ganho, 0)).toBe(100)
      }
    }
  })
  test('peso cheio só com o critério completo', () => {
    const d = pontos(avaliar(anuncio({ descricao: 'x'.repeat(99) }), canal(), sku), 'descricao')
    expect(d).toMatchObject({ pontos: 14, faltas: ['Descrição: mais 1 caractere'] })
  })
  test('espaço repetido não engorda a descrição', () =>
    expect(pontos(avaliar(anuncio({ descricao: `ab${' '.repeat(200)}` }), canal(), sku), 'descricao').pontos).toBe(0))
  test('título: tamanho, marca, maiúsculas e repetição valem um quarto cada', () => {
    const t = (titulo: string) => pontos(avaliar(anuncio({ titulo }), canal(), sku), 'titulo')
    expect(t('Cafeteira italiana em alumínio 6 xícaras boa').faltas).toEqual(['Marca “Trilho” no título'])
    expect(t('CAFETEIRA ITALIANA Trilho 6 xícaras alumínio').faltas).toEqual(['Título em maiúsculas'])
    expect(t('Cafeteira italiana Trilho alumínio cafeteira').faltas).toEqual(['Palavra repetida no título: cafeteira'])
    expect(t('Cafeteira Trilho')).toMatchObject({ pontos: 22, faltas: ['Título: mais 24 caracteres'] })
  })
  test('título que o canal recusa vale zero', () => {
    const t = pontos(avaliar(anuncio({ titulo: `Trilho ${'a'.repeat(60)}` }), canal(), sku), 'titulo')
    expect(t).toMatchObject({ pontos: 0, faltas: ['Título com 67 de 60 caracteres'] })
  })
  test('atributo dispensado pelo canal não conta; em branco conta como vazio', () => {
    expect(pontos(avaliar(anuncio(), canal({ dispensa: [] }), sku), 'atributos')).toMatchObject({ pontos: 16, faltas: ['Preencher Cor'] })
    expect(pontos(avaliar(anuncio({ atributos: { Marca: '  ' } }), canal(), sku), 'atributos').pontos).toBe(0)
  })
  test('GTIN válido mas de outro produto não pontua', () => {
    const outro = '9520000000028'
    expect(conferirGtin(outro).ok).toBe(true)
    expect(pontos(avaliar(anuncio({ gtin: outro }), canal(), sku), 'gtin').faltas).toEqual(['GTIN diferente do SKU'])
    expect(pontos(avaliar(anuncio({ gtin: outro }), canal(), { ...sku, gtin: null }), 'gtin').pontos).toBe(10)
  })
  test('faixas e média', () => {
    expect([84, 85, 59, 60].map(faixa)).toEqual(['aviso', 'bom', 'ruim', 'aviso'])
    expect(media([])).toBeNull()
    expect(media([50, 51])).toBe(51)
  })
})
