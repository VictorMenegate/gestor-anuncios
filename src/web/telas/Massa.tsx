import { useEffect, useState } from 'react'
import type { Operacao } from '../../core/massa.ts'
import { api, useDados } from '../kit/api.ts'
import { centavos } from '../kit/formato.ts'
import { ir } from '../kit/rota.ts'
import { Abas, Botao, Campo, Cartao, Estado, Selo, Topo, Vazio, tentar } from '../kit/ui.tsx'
import { Mudanca, recontar, unir } from '../pecas.tsx'
import type { ItemPlano, Matriz } from '../tipos.ts'
import { rodarAoAbrir } from './Lotes.tsx'

type Aba = 'todos' | ItemPlano['situacao']
const ORDEM = { muda: 0, bloqueado: 1, igual: 2 }

export function TelaMassa({ busca }: { busca: URLSearchParams }) {
  const ids = [...new Set((busca.get('ids') ?? '').split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0))]
  const inicial = busca.get('op')
  const [tipo, setTipo] = useState<Operacao['tipo']>(inicial === 'titulo' || inicial === 'status' ? inicial : 'preco')
  const [modo, setModo] = useState<'percentual' | 'soma' | 'fixo'>('percentual')
  const [sinal, setSinal] = useState(1)
  const [valor, setValor] = useState('10')
  const [final, setFinal] = useState<string>('90')
  const [para, setPara] = useState<'ativo' | 'pausado'>('pausado')
  const [localizar, setLocalizar] = useState(busca.get('localizar') ?? '')
  const [trocar, setTrocar] = useState(busca.get('trocar') ?? '')
  const [palavraInteira, setInteira] = useState(true)
  const [exato, setExato] = useState(false)
  const [plano, setPlano] = useState<{ chave: string; nome: string; itens: ItemPlano[] } | null>(null)
  const [erro, setErro] = useState<string>()
  const [aba, setAba] = useState<Aba>('todos')
  const [fora, setFora] = useState<Set<number>>(new Set())
  const [enviando, setEnviando] = useState(false)
  const [refazer, setRefazer] = useState(0)
  const { dados } = useDados<Matriz>('/api/matriz')

  const lido = centavos(valor)
  let operacao: Operacao | null = null
  if (tipo === 'status') operacao = { tipo, para }
  else if (tipo === 'titulo') operacao = localizar ? { tipo, localizar, trocar, palavraInteira, exato } : null
  // 10% digitado vira 1000 pontos-base: a mesma conta de centavos.
  else if (lido) operacao = { tipo, modo, valor: modo === 'fixo' ? lido : lido * sinal, final: final === '' ? null : Number(final) }
  const chave = operacao && ids.length ? JSON.stringify({ ids, operacao }) : ''

  useEffect(() => {
    setErro(undefined)
    if (!chave) return
    let vale = true
    const t = setTimeout(() => {
      api<{ nome: string; itens: ItemPlano[] }>('/api/massa/previa', 'POST', JSON.parse(chave))
        .then((r) => { if (vale) setPlano({ ...r, chave }) }, (e: Error) => { if (vale) setErro(e.message) })
    }, 180)
    return () => { vale = false; clearTimeout(t) }
  }, [chave, refazer])

  if (!ids.length) return <Vazio><h1>Nenhum anúncio selecionado</h1><a href="#/">Escolher na matriz</a></Vazio>
  const itens = (chave && plano?.itens) || []
  const conta = (s: ItemPlano['situacao']) => itens.filter((i) => i.situacao === s).length
  const vai = itens.filter((i) => i.situacao === 'muda' && !fora.has(i.anuncioId))
  const atualizado = plano?.chave === chave && !erro
  const ver = itens.filter((i) => aba === 'todos' || i.situacao === aba).sort((a, b) => ORDEM[a.situacao] - ORDEM[b.situacao])
  const de = (id: number) => {
    const a = dados?.anuncios.find((x) => x.id === id)
    return { produto: dados?.produtos.find((p) => p.id === a?.produtoId)?.nome ?? '', canal: dados?.canais.find((c) => c.id === a?.canalId)?.nome ?? '' }
  }
  const aplicar = async () => {
    setEnviando(true)
    const ok = await tentar(async () => {
      const { id } = await api<{ id: number }>('/api/lotes', 'POST', { operacao, itens: vai.map(({ anuncioId, antes, depois }) => ({ anuncioId, antes, depois })) })
      rodarAoAbrir.add(id)
      recontar()
      ir(`/lotes/${id}`)
    })
    setEnviando(false)
    if (!ok) setRefazer((n) => n + 1)
  }

  return (
    <>
      <Topo titulo="Editar em massa" sub={<><a href="#/">Matriz</a> / {ids.length} {ids.length === 1 ? 'anúncio' : 'anúncios'}</>}>
        <Botao tipo="primario" disabled={!vai.length || !atualizado || enviando} onClick={aplicar}>Aplicar em {vai.length}</Botao>
      </Topo>
      <Cartao>
        <Abas atual={tipo} aoTrocar={(t) => { setTipo(t); setFora(new Set()); setPlano(null) }} itens={[{ id: 'preco', rotulo: 'Preço' }, { id: 'titulo', rotulo: 'Título' }, { id: 'status', rotulo: 'Status' }]} />
        <div className="operacao">
          {tipo === 'preco' && <>
            <Campo rotulo="Como">{(i) => <select id={i} value={modo} onChange={(e) => setModo(e.target.value as typeof modo)}><option value="percentual">Percentual</option><option value="soma">Valor em reais</option><option value="fixo">Preço fixo</option></select>}</Campo>
            {modo !== 'fixo' && <Campo rotulo="Direção">{(i) => <select id={i} value={sinal} onChange={(e) => setSinal(Number(e.target.value))}><option value={1}>Aumentar</option><option value={-1}>Baixar</option></select>}</Campo>}
            <Campo rotulo={modo === 'percentual' ? 'Quanto (%)' : 'Quanto (R$)'}>{(i) => <input id={i} inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} />}</Campo>
            <Campo rotulo="Final">{(i) => <select id={i} value={final} onChange={(e) => setFinal(e.target.value)}><option value="">Exato</option><option value="90">,90</option><option value="99">,99</option><option value="0">,00</option></select>}</Campo>
          </>}
          {tipo === 'titulo' && <>
            <Campo rotulo="Localizar">{(i) => <input id={i} value={localizar} onChange={(e) => setLocalizar(e.target.value)} />}</Campo>
            <Campo rotulo="Trocar por">{(i) => <input id={i} value={trocar} onChange={(e) => setTrocar(e.target.value)} />}</Campo>
            <div className="opcoes"><label><input type="checkbox" checked={palavraInteira} onChange={(e) => setInteira(e.target.checked)} /> Palavra inteira</label><label><input type="checkbox" checked={exato} onChange={(e) => setExato(e.target.checked)} /> Diferenciar acentos e maiúsculas</label></div>
          </>}
          {tipo === 'status' && <Campo rotulo="Mudar para">{(i) => <select id={i} value={para} onChange={(e) => setPara(e.target.value as typeof para)}><option value="pausado">Pausado</option><option value="ativo">Ativo</option></select>}</Campo>}
        </div>
      </Cartao>
      {!chave ? <Cartao><Vazio>{tipo === 'titulo' ? 'Digite o texto a localizar' : 'Digite o valor'}</Vazio></Cartao> : (
        <Estado carregando={!plano || !dados} erro={erro}>
          <Cartao className="previa">
            <Abas atual={aba} aoTrocar={setAba} itens={[{ id: 'todos', rotulo: 'Todos', conta: itens.length }, { id: 'muda', rotulo: 'Mudam', conta: conta('muda') }, { id: 'bloqueado', rotulo: 'Bloqueados', conta: conta('bloqueado') }, { id: 'igual', rotulo: 'Sem mudança', conta: conta('igual') }]} />
            {ver.length === 0 ? <Vazio>Nenhum anúncio</Vazio> : <div className="rolagem"><table><tbody>{ver.map((i) => { const x = de(i.anuncioId); return (
              <tr key={i.anuncioId} className={i.situacao !== 'muda' || fora.has(i.anuncioId) ? 'fraca' : ''}>
                <td className="marca-col"><input type="checkbox" aria-label={`Incluir ${x.produto} em ${x.canal}`} disabled={i.situacao !== 'muda'} checked={i.situacao === 'muda' && !fora.has(i.anuncioId)}
                  onChange={(e) => { const s = new Set(fora); if (e.target.checked) s.delete(i.anuncioId); else s.add(i.anuncioId); setFora(s) }} /></td>
                <td className="quem"><a href={`#/anuncio/${i.anuncioId}`}>{unir(x.produto)}</a><small>{x.canal}</small></td>
                <td>{i.situacao === 'igual' ? <span className="mudo">{i.motivos[0]}</span> : <Mudanca campo={i.campo} antes={i.antes} depois={i.depois} />}</td>
                <td className="motivo">{i.situacao === 'bloqueado' && i.motivos.map((m) => <Selo key={m} tom="ruim">{m}</Selo>)}</td>
              </tr>) })}</tbody></table></div>}
          </Cartao>
        </Estado>
      )}
    </>
  )
}
