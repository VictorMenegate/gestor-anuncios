import type { Anuncio, Canal, Sku } from '../src/core/tipos.ts'

export const canal = (m: Partial<Canal> = {}): Canal => ({
  nome: 'Teste', limiteTitulo: 60, tituloIdeal: 40, fotosMin: 1, fotosIdeal: 5, descricaoIdeal: 100, gtinObrigatorio: true, precoMin: 500,
  proibidas: ['frete grátis', 'promoção'], dispensa: ['Cor'], pesos: { titulo: 30, fotos: 25, atributos: 20, descricao: 15, gtin: 10 }, ...m,
})
export const sku: Sku = { nome: 'Cafeteira italiana 6 xícaras', marca: 'Trilho', categoria: 'Cafeteiras', gtin: '9520000000011' }
export const anuncio = (m: Partial<Anuncio> = {}): Anuncio => ({
  titulo: 'Cafeteira italiana Trilho 6 xícaras em alumínio', descricao: 'a'.repeat(100), preco: 8000, status: 'ativo', gtin: '9520000000011',
  fotos: ['Frente', 'Lateral', 'Detalhe', 'Em uso', 'Medidas'], atributos: { Marca: 'Trilho', Material: 'Alumínio', Capacidade: '300 ml', Fogão: 'Gás' }, ...m,
})
