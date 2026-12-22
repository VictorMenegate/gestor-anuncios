import { useState } from 'react'
import { conferirGtin } from '../../core/gtin.ts'
import { CATEGORIAS, FICHA, type Categoria } from '../../core/tipos.ts'
import { api } from '../kit/api.ts'
import { centavos } from '../kit/formato.ts'
import { Botao, Campo, Dialogo, tentar } from '../kit/ui.tsx'
import type { Produto } from '../tipos.ts'

export const emTexto = (c: number) => (c / 100).toFixed(2).replace('.', ',')

export function FormProduto({ produto, aoFechar, aoSalvar }: { produto: Produto | null; aoFechar: () => void; aoSalvar: () => void }) {
  const [f, setF] = useState({
    sku: produto?.sku ?? '', nome: produto?.nome ?? '', marca: produto?.marca ?? '', categoria: produto?.categoria ?? ('Grãos' as Categoria),
    gtin: produto?.gtin ?? '', preco: produto ? emTexto(produto.preco) : '', atributos: produto?.atributos ?? {},
  })
  const preco = centavos(f.preco)
  const g = conferirGtin(f.gtin)
  const erroGtin = f.gtin.trim() && !g.ok ? g.motivo : undefined
  const pronto = f.sku.trim() && f.nome.trim() && f.marca.trim() && preco && !erroGtin
  const salvar = async () => {
    const atributos = Object.fromEntries(FICHA[f.categoria].map((k) => [k, k === 'Marca' ? f.marca : f.atributos[k] ?? '']).filter(([, v]) => v))
    if (await tentar(() => api(produto ? `/api/produtos/${produto.id}` : '/api/produtos', produto ? 'PUT' : 'POST', { ...f, preco, atributos }), 'Produto salvo')) aoSalvar()
  }
  const texto = (rotulo: string, k: 'sku' | 'nome' | 'marca' | 'preco' | 'gtin', dica?: string) =>
    <Campo rotulo={rotulo} dica={dica}>{(id) => <input id={id} value={f[k]} inputMode={k === 'preco' ? 'decimal' : k === 'gtin' ? 'numeric' : undefined} onChange={(e) => setF({ ...f, [k]: e.target.value })} />}</Campo>
  return (
    <Dialogo largo titulo={produto ? produto.sku : 'Novo produto'} aoFechar={aoFechar} pe={<><Botao onClick={aoFechar}>Cancelar</Botao><Botao tipo="primario" disabled={!pronto} onClick={salvar}>Salvar</Botao></>}>
      {texto('Nome', 'nome')}
      <div className="grade g3">
        {texto('SKU', 'sku')}{texto('Marca', 'marca')}
        <Campo rotulo="Categoria">{(id) => <select id={id} value={f.categoria} onChange={(e) => setF({ ...f, categoria: e.target.value as Categoria })}>{CATEGORIAS.map((c) => <option key={c}>{c}</option>)}</select>}</Campo>
        {texto('Preço', 'preco')}{texto('GTIN', 'gtin', erroGtin)}
        {FICHA[f.categoria].filter((k) => k !== 'Marca').map((k) => <Campo key={k} rotulo={k}>{(id) => <input id={id} value={f.atributos[k] ?? ''} onChange={(e) => setF({ ...f, atributos: { ...f.atributos, [k]: e.target.value } })} />}</Campo>)}
      </div>
    </Dialogo>
  )
}
