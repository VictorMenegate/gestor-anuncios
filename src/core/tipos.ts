export type Status = 'rascunho' | 'ativo' | 'pausado'
export type Categoria = 'Grãos' | 'Moedores' | 'Cafeteiras' | 'Filtros' | 'Chaleiras' | 'Xícaras'
export type CriterioId = 'titulo' | 'fotos' | 'atributos' | 'descricao' | 'gtin'
export type Pesos = Record<CriterioId, number>

export const CRITERIOS: { id: CriterioId; nome: string }[] = [
  { id: 'titulo', nome: 'Título' }, { id: 'fotos', nome: 'Fotos' }, { id: 'atributos', nome: 'Atributos' },
  { id: 'descricao', nome: 'Descrição' }, { id: 'gtin', nome: 'GTIN' },
]

/** Ficha de cada categoria. O canal pode dispensar alguns itens. */
export const FICHA: Record<Categoria, string[]> = {
  Grãos: ['Marca', 'Peso', 'Torra', 'Origem', 'Moagem'],
  Moedores: ['Marca', 'Material', 'Acionamento', 'Capacidade', 'Cor'],
  Cafeteiras: ['Marca', 'Material', 'Capacidade', 'Fogão', 'Cor'],
  Filtros: ['Marca', 'Material', 'Tamanho', 'Quantidade'],
  Chaleiras: ['Marca', 'Material', 'Capacidade', 'Voltagem', 'Cor'],
  Xícaras: ['Marca', 'Material', 'Capacidade', 'Quantidade', 'Cor'],
}
export const CATEGORIAS = Object.keys(FICHA) as Categoria[]

export const FOTOS = ['Frente', 'Lateral', 'Detalhe', 'Em uso', 'Medidas', 'Embalagem', 'Ambiente', 'Conjunto'] as const
export type Foto = (typeof FOTOS)[number]

export interface Canal {
  nome: string
  limiteTitulo: number
  /** Tamanho a partir do qual o título pontua por completo. */
  tituloIdeal: number
  fotosMin: number
  fotosIdeal: number
  descricaoIdeal: number
  gtinObrigatorio: boolean
  precoMin: number
  proibidas: string[]
  /** Atributos da ficha que este canal não pede. */
  dispensa: string[]
  /** Somam 100. */
  pesos: Pesos
}

export interface Anuncio {
  titulo: string
  descricao: string
  /** Centavos. */
  preco: number
  status: Status
  gtin: string | null
  fotos: string[]
  atributos: Record<string, string>
}

export interface Sku { nome: string; marca: string; categoria: Categoria; gtin: string | null }
