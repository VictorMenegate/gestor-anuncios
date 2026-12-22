import { useState } from 'react'
import { mesmoGtin } from '../../core/gtin.ts'
import { atributosPedidos, avaliar, oQueFalta } from '../../core/nota.ts'
import { tamanho } from '../../core/texto.ts'
import { CRITERIOS, FOTOS, type Anuncio, type CriterioId, type Status } from '../../core/tipos.ts'
import { impedimentos, podeMudarStatus, validar } from '../../core/validacao.ts'
import { api, useDados } from '../kit/api.ts'
import { centavos, dataHora } from '../kit/formato.ts'
import { ir } from '../kit/rota.ts'
import { Botao, Campo, Cartao, Estado, Topo, tentar } from '../kit/ui.tsx'
import { BarraNota, Icone, Nota, STATUS, recontar, unir } from '../pecas.tsx'
import type { Detalhe } from '../tipos.ts'
import { emTexto } from './FormProduto.tsx'

export function TelaAnuncio({ id }: { id: string }) {
  const { dados, recarregar, ...estado } = useDados<Detalhe>(`/api/anuncios/${id}`)
  return <Estado {...estado}>{dados && <Editor key={dados.anuncio.versao} d={dados} recarregar={recarregar} />}</Estado>
}

const nomeDe = (id: CriterioId) => CRITERIOS.find((c) => c.id === id)!.nome
const Contador = ({ n, ideal, limite }: { n: number; ideal: number; limite?: number }) => (
  <span className={`contador ${limite !== undefined && n > limite ? 'passou' : n >= ideal ? 'ok' : ''}`}>
    <i style={{ width: `${Math.min(100, (n / (limite ?? ideal)) * 100)}%` }} />{limite !== undefined && <em style={{ left: `${(ideal / limite) * 100}%` }} />}
    <small>{n} de {limite ?? ideal}</small>
  </span>
)

function Editor({ d, recarregar }: { d: Detalhe; recarregar: () => Promise<void> }) {
  const { anuncio: salvo, canal, produto } = d
  const [a, setA] = useState<Anuncio>({ titulo: salvo.titulo, descricao: salvo.descricao, preco: salvo.preco, status: salvo.status, gtin: salvo.gtin, fotos: salvo.fotos, atributos: salvo.atributos })
  const [preco, setPreco] = useState(emTexto(salvo.preco))
  const muda = (m: Partial<Anuncio>) => setA((x) => ({ ...x, ...m }))
  // Preço ilegível vira zero, que a validação recusa.
  const atual: Anuncio = { ...a, preco: centavos(preco) ?? 0 }
  const av = avaliar(atual, canal, produto)
  const antes = avaliar(salvo, canal, produto).nota
  const problemas = validar(atual, canal)
  const barra = impedimentos(salvo, atual, canal)
  const base: Anuncio = { titulo: salvo.titulo, descricao: salvo.descricao, preco: salvo.preco, status: salvo.status, gtin: salvo.gtin, fotos: salvo.fotos, atributos: salvo.atributos }
  const mudou = JSON.stringify(atual) !== JSON.stringify(base)
  const pedidos = atributosPedidos(canal, produto)
  const faltaDoSku = produto ? pedidos.filter((k) => !atual.atributos[k]?.trim() && produto.atributos[k]) : []
  const salvar = (extra: Partial<Anuncio> = {}) => tentar(async () => { await api(`/api/anuncios/${salvo.id}`, 'PUT', { ...atual, ...extra, versao: salvo.versao }); await recarregar() }, 'Anúncio salvo')
  const focar = (id: CriterioId) => { const el = document.getElementById(`c-${id}`); el?.scrollIntoView({ block: 'center' }); el?.querySelector<HTMLElement>('input, textarea, button')?.focus({ preventScroll: true }) }

  return (
    <>
      <Topo titulo={unir(produto?.nome ?? salvo.titulo)} sub={<><a href={produto ? '#/' : '#/vincular'}>{produto ? 'Matriz' : 'Sem SKU'}</a> / {canal.nome} / {salvo.codigo}</>}>
        {salvo.status === 'rascunho' && <Botao tipo="perigo" onClick={() => tentar(async () => { await api(`/api/anuncios/${salvo.id}`, 'DELETE'); ir('/') }, 'Rascunho excluído')}>Excluir</Botao>}
        {salvo.status !== 'rascunho' && produto && <Botao onClick={() => tentar(async () => { await api(`/api/anuncios/${salvo.id}/desvincular`, 'POST'); recontar(); ir('/vincular') }, 'Anúncio desvinculado')}>Desvincular</Botao>}
        <Botao tipo="primario" disabled={!mudou || barra.length > 0} onClick={() => salvar()}>Salvar</Botao>
      </Topo>
      {produto && <nav className="irmaos" aria-label="Outros canais">{d.canais.map((c) => {
        const x = d.irmaos.find((i) => i.canalId === c.id)
        return x ? <a key={c.id} href={`#/anuncio/${x.id}`} aria-current={x.id === salvo.id ? 'page' : undefined}>{c.nome}<Nota nota={x.avaliacao.nota} /></a> : <span key={c.id}>{c.nome}<small>sem anúncio</small></span>
      })}</nav>}
      <div className="editor">
        <Cartao>
          <div className="grade">
            <div id="c-titulo"><Campo rotulo="Título">{(i) => <input id={i} value={a.titulo} onChange={(e) => muda({ titulo: e.target.value })} />}</Campo><Contador n={tamanho(a.titulo.trim())} ideal={canal.tituloIdeal} limite={canal.limiteTitulo} /></div>
            <div className="grade g3">
              <Campo rotulo="Preço">{(i) => <input id={i} inputMode="decimal" value={preco} onChange={(e) => setPreco(e.target.value)} />}</Campo>
              <Campo rotulo="Status">{(i) => <select id={i} value={a.status} onChange={(e) => muda({ status: e.target.value as Status })}>{(Object.keys(STATUS) as Status[]).filter((s) => !podeMudarStatus(salvo.status, s)).map((s) => <option key={s} value={s}>{STATUS[s].nome}</option>)}</select>}</Campo>
              <div id="c-gtin"><Campo rotulo="GTIN">{(i) => <input id={i} inputMode="numeric" value={a.gtin ?? ''} onChange={(e) => muda({ gtin: e.target.value.trim() || null })} />}</Campo>
                {produto?.gtin && !mesmoGtin(a.gtin, produto.gtin) && <Botao pequeno className="abaixo" onClick={() => muda({ gtin: produto.gtin })}>Usar o do SKU</Botao>}</div>
            </div>
            <div id="c-fotos" className="campo"><span className="rotulo">Fotos <small>{a.fotos.length} de {canal.fotosIdeal}</small></span>
              <div className="fotos">{FOTOS.map((f, i) => { const n = a.fotos.indexOf(f); return (
                <button type="button" key={f} aria-pressed={n >= 0} className={`foto f${i}`} onClick={() => muda({ fotos: n >= 0 ? a.fotos.filter((x) => x !== f) : [...a.fotos, f] })}><Icone categoria={produto?.categoria ?? null} />{n >= 0 && <b>{n + 1}</b>}<span>{f}</span></button>) })}</div>
            </div>
            <div id="c-descricao"><Campo rotulo="Descrição">{(i) => <textarea id={i} rows={5} value={a.descricao} onChange={(e) => muda({ descricao: e.target.value })} />}</Campo><Contador n={tamanho(a.descricao.replace(/\s+/g, ' ').trim())} ideal={canal.descricaoIdeal} /></div>
            <div id="c-atributos" className="campo"><span className="rotulo">Atributos {faltaDoSku.length > 0 && <Botao pequeno onClick={() => muda({ atributos: { ...a.atributos, ...Object.fromEntries(faltaDoSku.map((k) => [k, produto!.atributos[k]!])) } })}>Preencher do SKU</Botao>}</span>
              <div className="grade g3">{pedidos.map((k) => <Campo key={k} rotulo={k}>{(i) => <input id={i} value={a.atributos[k] ?? ''} onChange={(e) => muda({ atributos: { ...a.atributos, [k]: e.target.value } })} />}</Campo>)}</div>
            </div>
          </div>
        </Cartao>
        <aside className="grade">
          <Cartao className="placar">
            <div className="placar-nota"><Nota nota={av.nota} />{av.nota !== antes && <span className={av.nota > antes ? 'tom-bom' : 'tom-ruim'}>{av.nota > antes ? '+' : '−'}{Math.abs(av.nota - antes)}</span>}</div>
            <BarraNota av={av} alta />
            <ul className="faltas">{oQueFalta(av).map((f) => <li key={f.id}><button type="button" onClick={() => focar(f.id)}><b>+{f.ganho}</b><span>{f.faltas.map((t) => <span key={t}>{t}</span>)}<small>{nomeDe(f.id)}</small></span></button></li>)}</ul>
            {av.nota === 100 && <p className="tom-bom">Completo para {canal.nome}</p>}
          </Cartao>
          {problemas.length > 0 && <Cartao titulo={`${canal.nome} recusa`}><ul className="recusas">{problemas.map((p) => <li key={p.texto}>{p.texto}</li>)}</ul></Cartao>}
          {mudou && barra.length > 0 && <div className="erro" role="status">Não dá para salvar: {barra.join('; ')}</div>}
          <Cartao className="registro" titulo="Histórico">{d.historico.length ? <ul className="historico">{d.historico.map((h) => <li key={h.id}><time dateTime={h.em}>{dataHora(h.em)}</time><span>{h.texto} {h.loteId && <a href={`#/lotes/${h.loteId}`}>Lote {h.loteId}</a>}</span></li>)}</ul> : <p className="mudo">Sem mudanças</p>}</Cartao>
        </aside>
      </div>
    </>
  )
}
