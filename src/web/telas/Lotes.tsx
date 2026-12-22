import { useCallback, useEffect, useRef, useState } from 'react'
import type { EstadoItem, SituacaoLote } from '../../core/lote.ts'
import { api, useDados } from '../kit/api.ts'
import { dataHora } from '../kit/formato.ts'
import { ir } from '../kit/rota.ts'
import { Abas, Botao, Cartao, Estado, Selo, Tabela, Topo, Vazio, avisar, tentar, type Tom } from '../kit/ui.tsx'
import { Mudanca, recontar, unir } from '../pecas.tsx'
import type { Lote, LoteResumo } from '../tipos.ts'

/** Lotes recém-criados nesta aba começam sozinhos; reabrir um lote parado espera o botão. */
export const rodarAoAbrir = new Set<number>()

const SITUACAO: Record<SituacaoLote, { nome: string; tom: Tom }> = {
  andamento: { nome: 'Em andamento', tom: 'destaque' }, concluido: { nome: 'Concluído', tom: 'bom' }, parcial: { nome: 'Parcial', tom: 'aviso' }, falhou: { nome: 'Falhou', tom: 'ruim' },
}
const ESTADO: Record<EstadoItem, { nome: string; tom: Tom }> = {
  pendente: { nome: 'Na fila', tom: 'neutro' }, enviando: { nome: 'Enviando', tom: 'destaque' }, ok: { nome: 'Aplicado', tom: 'bom' },
  falhou: { nome: 'Falhou', tom: 'ruim' }, recusado: { nome: 'Recusado', tom: 'ruim' }, conflito: { nome: 'Conflito', tom: 'aviso' },
}
const Trilha = ({ estados }: { estados: EstadoItem[] }) => <span className="trilha" aria-hidden="true">{estados.map((e, i) => <i key={i} className={`e-${e}`} />)}</span>

export function TelaLotes() {
  const { dados, ...estado } = useDados<LoteResumo[]>('/api/lotes')
  const emOrdem = (l: LoteResumo) => (['ok', 'conflito', 'recusado', 'falhou', 'enviando', 'pendente'] as const).flatMap((e) => Array<EstadoItem>(l.resumo.contas[e]).fill(e))
  return (
    <>
      <Topo titulo="Lotes" />
      <Cartao><Estado {...estado}><Tabela linhas={dados ?? []} chave={(l) => l.id} aoAbrir={(l) => ir(`/lotes/${l.id}`)} vazio="Nenhum lote" colunas={[
        { titulo: 'Mudança', ver: (l) => <>{l.nome}<small>Lote {l.id}</small></> }, { titulo: 'Criado', ver: (l) => dataHora(l.criadoEm) },
        { titulo: 'Itens', largura: '40%', ver: (l) => <Trilha estados={emOrdem(l)} /> },
        { titulo: 'Aplicados', num: true, ver: (l) => `${l.resumo.contas.ok} de ${l.resumo.total}` },
        { titulo: '', ver: (l) => <Selo tom={SITUACAO[l.resumo.situacao].tom}>{SITUACAO[l.resumo.situacao].nome}</Selo> },
      ]} /></Estado></Cartao>
    </>
  )
}

export function TelaLote({ id }: { id: string }) {
  const { dados, recarregar, ...estado } = useDados<Lote>(`/api/lotes/${id}`)
  const [vivo, setVivo] = useState<Lote | null>(null)
  const [rodando, setRodando] = useState(false)
  const [aba, setAba] = useState<'todos' | EstadoItem>('todos')
  const montado = useRef(true)
  useEffect(() => { montado.current = true; return () => { montado.current = false } }, [])

  const rodar = useCallback(async () => {
    setRodando(true)
    try {
      while (montado.current) {
        const r = await api<{ enviou: boolean; lote: Lote }>(`/api/lotes/${id}/passo`, 'POST')
        if (!montado.current) return
        setVivo(r.lote)
        if (r.enviou && r.lote.resumo.restantes) continue
        if (r.lote.resumo.restantes) avisar('Outra aba está enviando este lote', 'aviso')
        break
      }
    } catch (e) { avisar((e as Error).message, 'ruim') }
    setRodando(false)
    recontar()
  }, [id])
  useEffect(() => { if (rodarAoAbrir.delete(Number(id))) void rodar() }, [id, rodar])

  const lote = vivo ?? dados
  if (!lote) return <Estado {...estado}>{null}</Estado>
  const { contas, total, restantes, situacao } = lote.resumo
  const itens = lote.itens.filter((i) => aba === 'todos' || i.estado === aba)
  const repetir = async () => { if (await tentar(async () => setVivo(await api<Lote>(`/api/lotes/${id}/repetir`, 'POST')))) { setAba('todos'); await rodar() } }
  const desfazer = () => tentar(async () => { const r = await api<{ id: number }>(`/api/lotes/${id}/desfazer`, 'POST'); rodarAoAbrir.add(r.id); ir(`/lotes/${r.id}`) })
  return (
    <>
      <Topo titulo={lote.nome} sub={<><a href="#/lotes">Lotes</a> / {lote.id} / {dataHora(lote.criadoEm)}</>}>
        {!restantes && contas.ok > 0 && !lote.desfeitoPor && <Botao disabled={rodando} onClick={desfazer}>Desfazer {contas.ok}</Botao>}
        {lote.desfeitoPor && <a href={`#/lotes/${lote.desfeitoPor}`}>Desfeito no lote {lote.desfeitoPor}</a>}
        {restantes > 0 && !rodando && <Botao tipo="primario" onClick={rodar}>Continuar</Botao>}
        {!restantes && contas.falhou > 0 && <Botao tipo="primario" disabled={rodando} onClick={repetir}>Tentar de novo {contas.falhou}</Botao>}
      </Topo>
      <Cartao className="lote-placar">
        <div className="linha-flex"><strong>{contas.ok} de {total}</strong><span className="mudo">aplicados</span><span className="cresce" /><Selo tom={SITUACAO[situacao].tom}>{SITUACAO[situacao].nome}</Selo></div>
        <div className="blocos">{lote.itens.map((i) => <a key={i.id} href={`#/anuncio/${i.anuncioId}`} className={`e-${i.estado}`} title={`${i.produto}, ${i.canal}: ${ESTADO[i.estado].nome}`} aria-label={`${i.produto}, ${i.canal}: ${ESTADO[i.estado].nome}`} />)}</div>
      </Cartao>
      <Cartao className="previa">
        <Abas atual={aba} aoTrocar={setAba} itens={[{ id: 'todos' as const, rotulo: 'Todos', conta: total }, ...(Object.keys(ESTADO) as EstadoItem[]).filter((e) => contas[e]).map((e) => ({ id: e, rotulo: ESTADO[e].nome, conta: contas[e] }))]} />
        {itens.length === 0 ? <Vazio>Nenhum item</Vazio> : <div className="rolagem"><table><tbody>{itens.map((i) => (
          <tr key={i.id}>
            <td className="quem"><a href={`#/anuncio/${i.anuncioId}`}>{unir(i.produto)}</a><small>{i.canal}, {i.codigo}</small></td>
            <td><Mudanca campo={i.campo} antes={i.antes} depois={i.depois} /></td>
            <td className="motivo"><Selo tom={ESTADO[i.estado].tom}>{ESTADO[i.estado].nome}</Selo>{(i.mensagem || i.tentativas > 1) && <small>{[i.mensagem, i.tentativas > 1 && `${i.tentativas} tentativas`].filter(Boolean).join(', ')}</small>}</td>
            <td className="num">{i.estado === 'conflito' && <Botao pequeno onClick={() => ir(`/massa?op=${i.campo}&ids=${i.anuncioId}`)}>Nova prévia</Botao>}</td>
          </tr>))}</tbody></table></div>}
      </Cartao>
    </>
  )
}
