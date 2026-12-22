import { useState } from 'react'
import { media } from '../../core/nota.ts'
import { semAcento } from '../../core/texto.ts'
import { CATEGORIAS, CRITERIOS, type CriterioId } from '../../core/tipos.ts'
import { api, useDados } from '../kit/api.ts'
import { dinheiro, numero } from '../kit/formato.ts'
import { ir } from '../kit/rota.ts'
import { Botao, Estado, Topo, Vazio, tentar } from '../kit/ui.tsx'
import { BarraNota, Icone, LegendaPesos, Nota, SeloStatus, unir } from '../pecas.tsx'
import type { AnuncioAvaliado, Matriz, Produto } from '../tipos.ts'
import { FormProduto } from './FormProduto.tsx'

type Filtro = CriterioId | 'recusa' | null
const casa = (a: AnuncioAvaliado, f: Filtro) => {
  if (!f) return true
  if (f === 'recusa') return a.problemas.length > 0
  const c = a.avaliacao.criterios.find((k) => k.id === f)!
  return c.pontos < c.peso
}
/** Sobrevive à ida e volta da tela de edição. */
let guardada = new Set<number>()

export function TelaMatriz() {
  const { dados, recarregar, ...estado } = useDados<Matriz>('/api/matriz')
  const [busca, setBusca] = useState('')
  const [categoria, setCategoria] = useState('')
  const [filtro, setFiltro] = useState<Filtro>(null)
  const [marcados, setMarcados] = useState(guardada)
  const [form, setForm] = useState<Produto | 'novo' | null>(null)
  const marcar = (ids: number[], liga: boolean) => {
    const s = new Set(marcados)
    for (const i of ids) { if (liga) s.add(i); else s.delete(i) }
    guardada = s
    setMarcados(s)
  }
  const anuncios = dados?.anuncios ?? []
  const celula = new Map(anuncios.map((a) => [`${a.produtoId}:${a.canalId}`, a]))
  const produtos = (dados?.produtos ?? []).filter((p) => {
    if (categoria && p.categoria !== categoria) return false
    if (busca && !semAcento(`${p.nome} ${p.sku} ${p.marca}`).includes(semAcento(busca.trim()))) return false
    return !filtro || dados!.canais.some((c) => { const a = celula.get(`${p.id}:${c.id}`); return a && casa(a, filtro) })
  })
  const visiveis = produtos.flatMap((p) => dados!.canais.flatMap((c) => { const a = celula.get(`${p.id}:${c.id}`); return a && casa(a, filtro) ? [a] : [] }))
  const Marcar = ({ lista, rotulo }: { lista: AnuncioAvaliado[]; rotulo: string }) => {
    const n = lista.filter((a) => marcados.has(a.id)).length
    return <input type="checkbox" aria-label={rotulo} disabled={!lista.length} checked={n > 0 && n === lista.length}
      ref={(el) => { if (el) el.indeterminate = n > 0 && n < lista.length }} onChange={(e) => marcar(lista.map((a) => a.id), e.target.checked)} />
  }
  const criar = (p: Produto, canalId: number) => tentar(async () => { const r = await api<{ id: number }>(`/api/produtos/${p.id}/anuncios`, 'POST', { canalId }); ir(`/anuncio/${r.id}`) })
  const escolhidos = anuncios.filter((a) => marcados.has(a.id))
  const geral = media(anuncios.map((a) => a.avaliacao.nota))

  return (
    <>
      <Topo titulo="Matriz" sub={dados && `${numero(anuncios.length)} anúncios, nota média ${geral ?? 0}`}>
        <input type="search" aria-label="Buscar produto" placeholder="Produto ou SKU" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <select aria-label="Categoria" value={categoria} onChange={(e) => setCategoria(e.target.value)}><option value="">Todas</option>{CATEGORIAS.map((c) => <option key={c}>{c}</option>)}</select>
        <Botao onClick={() => setForm('novo')}>Novo produto</Botao>
      </Topo>
      <Estado {...estado}>
        <div className="filtros" role="group" aria-label="O que falta">
          {[...CRITERIOS, { id: 'recusa' as const, nome: 'Canal recusa' }].map((c) => {
            const n = anuncios.filter((a) => casa(a, c.id)).length
            return <button type="button" key={c.id} aria-pressed={filtro === c.id} className={c.id === 'recusa' ? 'recusa' : ''} onClick={() => setFiltro(filtro === c.id ? null : c.id)}>{c.nome}<b>{n}</b></button>
          })}
        </div>
        {produtos.length === 0 ? <Vazio>Nenhum produto</Vazio> : (
          <div className="cartao matriz"><div className="rolagem"><table>
            <thead><tr>
              <th scope="col"><div className="canto"><Marcar lista={visiveis} rotulo="Selecionar tudo" />Produto</div></th>
              {dados!.canais.map((c) => {
                const col = visiveis.filter((a) => a.canalId === c.id)
                return (
                  <th scope="col" key={c.id}><div className="cab-canal"><Marcar lista={col} rotulo={`Selecionar ${c.nome}`} /><span>{c.nome}</span><b>{media(anuncios.filter((a) => a.canalId === c.id).map((a) => a.avaliacao.nota)) ?? ''}</b></div><LegendaPesos pesos={c.pesos} /></th>
                )
              })}
            </tr></thead>
            <tbody>{produtos.map((p) => (
              <tr key={p.id}>
                <th scope="row"><div className="linha-produto">
                  <Marcar lista={visiveis.filter((a) => a.produtoId === p.id)} rotulo={`Selecionar ${p.nome}`} />
                  <Icone categoria={p.categoria} />
                  <button type="button" onClick={() => setForm(p)}><span>{unir(p.nome)}</span><small>{p.sku}</small></button>
                </div></th>
                {dados!.canais.map((c) => {
                  const a = celula.get(`${p.id}:${c.id}`)
                  if (!a) return <td key={c.id}><button type="button" className="celula vaga" aria-label={`Criar ${p.nome} em ${c.nome}`} onClick={() => criar(p, c.id)}>Criar</button></td>
                  return (
                    <td key={c.id}><div className={`celula ${a.status} ${casa(a, filtro) ? '' : 'apagada'} ${marcados.has(a.id) ? 'marcada' : ''}`}>
                      <a href={`#/anuncio/${a.id}`} aria-label={`${p.nome} em ${c.nome}, nota ${a.avaliacao.nota}`} />
                      <div><input type="checkbox" aria-label={`Selecionar ${a.codigo}`} checked={marcados.has(a.id)} onChange={(e) => marcar([a.id], e.target.checked)} />
                        <Nota nota={a.avaliacao.nota} />
                        {a.problemas.length > 0 ? <span className="alerta" title={a.problemas.map((x) => x.texto).join('; ')}>Recusa</span> : a.status !== 'ativo' && <SeloStatus status={a.status} />}
                        <span className="preco">{dinheiro(a.preco)}</span></div>
                      <BarraNota av={a.avaliacao} />
                    </div></td>
                  )
                })}
              </tr>))}</tbody>
          </table></div></div>
        )}
        {escolhidos.length > 0 && (
          <div className="barra-massa" role="region" aria-label="Seleção">
            <b>{escolhidos.length} {escolhidos.length === 1 ? 'anúncio' : 'anúncios'}</b>
            <Botao tipo="fantasma" pequeno onClick={() => marcar([...marcados], false)}>Limpar</Botao>
            <span className="cresce" />
            {(['preco', 'titulo', 'status'] as const).map((op) => <Botao key={op} pequeno onClick={() => ir(`/massa?op=${op}&ids=${escolhidos.map((a) => a.id).join(',')}`)}>{{ preco: 'Preço', titulo: 'Título', status: 'Status' }[op]}</Botao>)}
          </div>
        )}
      </Estado>
      {form && <FormProduto produto={form === 'novo' ? null : form} aoFechar={() => setForm(null)} aoSalvar={() => { setForm(null); void recarregar() }} />}
    </>
  )
}
