import { z } from 'zod'
import { conferirGtin } from '../core/gtin.ts'
import { CATEGORIAS, FOTOS } from '../core/tipos.ts'

export const id = z.coerce.number().int().positive()
const preco = z.number().int().positive().max(100_000_000)
const ficha = z.record(z.string().min(1).max(40), z.string().trim().max(120))
/** Campo vazio na tela significa "sem GTIN". */
const gtin = z.string().trim().max(20).nullable().transform((g) => g || null)

export const anuncioSchema = z.object({
  versao: z.number().int(),
  titulo: z.string().trim().max(300),
  descricao: z.string().trim().max(5000),
  preco, gtin,
  status: z.enum(['rascunho', 'ativo', 'pausado']),
  fotos: z.array(z.enum(FOTOS)).max(FOTOS.length).refine((f) => new Set(f).size === f.length, 'Foto repetida'),
  atributos: ficha,
})

export const produtoSchema = z.object({
  sku: z.string().trim().min(2).max(30).regex(/^[A-Za-z0-9-]+$/, 'use letras, números e hífen').transform((s) => s.toUpperCase()),
  nome: z.string().trim().min(3).max(120),
  marca: z.string().trim().min(1).max(40),
  categoria: z.enum(CATEGORIAS),
  gtin: gtin.refine((g) => g === null || conferirGtin(g).ok, 'inválido'),
  preco,
  atributos: ficha,
})

const inteiro = (min: number, max: number) => z.number().int().min(min).max(max)
const termos = z.array(z.string().trim().min(1).max(60)).max(50)
export const canalSchema = z.object({
  limiteTitulo: inteiro(10, 300), tituloIdeal: inteiro(1, 300), fotosMin: inteiro(0, FOTOS.length), fotosIdeal: inteiro(1, FOTOS.length),
  descricaoIdeal: inteiro(1, 5000), gtinObrigatorio: z.boolean(), precoMin: inteiro(1, 100_000_000), proibidas: termos, dispensa: termos,
  pesos: z.object({ titulo: inteiro(0, 100), fotos: inteiro(0, 100), atributos: inteiro(0, 100), descricao: inteiro(0, 100), gtin: inteiro(0, 100) }),
  falhaPct: inteiro(0, 100),
})
  .refine((c) => c.pesos.titulo + c.pesos.fotos + c.pesos.atributos + c.pesos.descricao + c.pesos.gtin === 100, 'Os pesos precisam somar 100')
  .refine((c) => c.tituloIdeal <= c.limiteTitulo, 'O título ideal não cabe no limite')
  .refine((c) => c.fotosMin <= c.fotosIdeal, 'O mínimo de fotos passa do ideal')

const final = z.union([z.literal(90), z.literal(99), z.literal(0), z.null()])
export const operacaoSchema = z.union([
  z.object({ tipo: z.literal('preco'), modo: z.literal('percentual'), valor: inteiro(-9900, 100_000).refine((v) => v !== 0, 'Informe a variação'), final }),
  z.object({ tipo: z.literal('preco'), modo: z.literal('soma'), valor: inteiro(-10_000_000, 10_000_000).refine((v) => v !== 0, 'Informe o valor'), final }),
  z.object({ tipo: z.literal('preco'), modo: z.literal('fixo'), valor: inteiro(1, 100_000_000), final }),
  z.object({ tipo: z.literal('status'), para: z.enum(['ativo', 'pausado']) }),
  z.object({ tipo: z.literal('titulo'), localizar: z.string().min(1).max(100), trocar: z.string().max(100), palavraInteira: z.boolean(), exato: z.boolean() }),
])
const ids = z.array(id).min(1).max(500).refine((l) => new Set(l).size === l.length, 'Anúncio repetido')
export const previaSchema = z.object({ ids, operacao: operacaoSchema })
export const loteSchema = z.object({
  operacao: operacaoSchema,
  itens: z.array(z.object({ anuncioId: id, antes: z.union([z.string(), z.number()]), depois: z.union([z.string(), z.number()]) })).min(1).max(500)
    .refine((l) => new Set(l.map((i) => i.anuncioId)).size === l.length, 'Anúncio repetido'),
})
