import { useState } from 'react'
import type { Confianca } from '../../core/similaridade.ts'
import { api, useDados } from '../kit/api.ts'
import { dinheiro } from '../kit/formato.ts'
import { Abas, Botao, Estado, Selo, Topo, Vazio, avisar, tentar, type Tom } from '../kit/ui.tsx'
import { Icone, recontar, unir } from '../pecas.tsx'
import type { Orfaos } from '../tipos.ts'

const CONFIANCA: Record<Confianca, { nome: string; tom: Tom }> = { certo: { nome: 'Certo', tom: 'bom' }, provavel: { nome: 'Provável', tom: 'destaque' }, duvida: { nome: 'Dúvida', tom: 'aviso' } }

export function TelaVincular() {
  const { dados, recarregar, ...estado } = useDados<Orfaos>('/api/orfaos')
  const [aba, setAba] = useState<'abertos' | 'ignorados'>('abertos')
  const fazer = async (url: string, corpo: unknown, ok?: string) => { await tentar(() => api(url, 'POST', corpo), ok); await recarregar(); recontar() }
  const lista = (dados?.orfaos ?? []).filter((o) => o.ignorado === (aba === 'ignorados'))
  const seguros = dados?.seguros ?? []
  const vincularSeguros = async () => {
    await tentar(async () => { const r = await api<{ vinculados: number }>('/api/orfaos/seguros', 'POST', { ids: seguros }); avisar(`${r.vinculados} vinculados`) })
    await recarregar()
    recontar()
  }
  return (
    <>
      <Topo titulo="Anúncios sem SKU">{seguros.length > 0 && <Botao tipo="primario" onClick={vincularSeguros}>Vincular {seguros.length} seguros</Botao>}</Topo>
      <Estado {...estado}>{dados && <>
        <Abas atual={aba} aoTrocar={setAba} itens={[{ id: 'abertos', rotulo: 'Abertos', conta: dados.orfaos.filter((o) => !o.ignorado).length }, { id: 'ignorados', rotulo: 'Ignorados', conta: dados.orfaos.filter((o) => o.ignorado).length }]} />
        {lista.length === 0 && <Vazio>{aba === 'abertos' ? 'Todos os anúncios têm SKU' : 'Nenhum ignorado'}</Vazio>}
        <div className="grade">{lista.map((o) => {
          const { confianca, sugestoes } = o.resultado
          const vincular = (produtoId: number) => fazer(`/api/orfaos/${o.id}/vincular`, { produtoId }, 'Vinculado')
          return (
            <section key={o.id} className="cartao orfao">
              <div className="orfao-lado">
                <h2><a href={`#/anuncio/${o.id}`}>{o.titulo}</a></h2>
                <p className="mudo">{dados.canais.find((c) => c.id === o.canalId)?.nome}, {o.codigo}, {dinheiro(o.preco)}</p>
                <div className="linha-flex">{confianca ? <Selo tom={CONFIANCA[confianca].tom}>{CONFIANCA[confianca].nome}</Selo> : <Selo>Nada parecido</Selo>}
                  <Botao pequeno tipo="fantasma" onClick={() => fazer(`/api/orfaos/${o.id}/ignorar`, { ignorado: !o.ignorado })}>{o.ignorado ? 'Reabrir' : 'Ignorar'}</Botao></div>
              </div>
              <ul className="sugestoes">{sugestoes.map((s) => {
                const p = dados.produtos.find((x) => x.id === s.skuId)!
                const dono = dados.ocupados[`${o.canalId}:${p.id}`]
                return (
                  <li key={p.id}>
                    <Icone categoria={p.categoria} />
                    <div><b>{unir(p.nome)}</b><small>{p.sku}, {p.marca}, {dinheiro(p.preco)}</small><small className="motivos">{s.motivos.map((m) => <span key={m.texto} className={m.bom ? 'tom-bom' : 'tom-ruim'}>{m.texto}</span>)}</small></div>
                    <span className="afinidade" title="Semelhança"><i style={{ width: `${s.pontos}%` }} /><b>{s.pontos}</b></span>
                    {dono ? <a className="ocupado" href={`#/anuncio/${dono}`}>Já ocupado</a> : <Botao pequeno onClick={() => vincular(p.id)}>Vincular</Botao>}
                  </li>)
              })}
                <li className="outro"><select aria-label={`Outro SKU para ${o.titulo}`} value="" onChange={(e) => vincular(Number(e.target.value))}>
                  <option value="" disabled>Outro SKU…</option>
                  {dados.produtos.filter((p) => !dados.ocupados[`${o.canalId}:${p.id}`]).map((p) => <option key={p.id} value={p.id}>{p.nome} ({p.sku})</option>)}
                </select></li>
              </ul>
            </section>)
        })}</div>
      </>}</Estado>
    </>
  )
}
