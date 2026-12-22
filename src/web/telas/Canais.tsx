import { useEffect, useRef, useState } from 'react'
import { CRITERIOS, FICHA, type Pesos } from '../../core/tipos.ts'
import { api, useDados } from '../kit/api.ts'
import { centavos } from '../kit/formato.ts'
import { Abas, Botao, Campo, Cartao, Estado, Topo, tentar } from '../kit/ui.tsx'
import type { CanalComRetrato, Retrato } from '../tipos.ts'
import { emTexto } from './FormProduto.tsx'

export function TelaCanais() {
  const { dados, recarregar, ...estado } = useDados<CanalComRetrato[]>('/api/canais')
  const [id, setId] = useState('1')
  const [vez, setVez] = useState(0)
  const canal = dados?.find((c) => String(c.id) === id)
  return (
    <>
      <Topo titulo="Canais" />
      <Estado {...estado}>
        <Abas atual={id} aoTrocar={setId} itens={(dados ?? []).map((c) => ({ id: String(c.id), rotulo: c.nome, conta: c.retrato.media ?? 0 }))} />
        {canal && <EditorCanal key={`${id}-${vez}`} canal={canal} aoSalvar={async () => { await recarregar(); setVez((v) => v + 1) }} descartar={() => setVez((v) => v + 1)} />}
      </Estado>
    </>
  )
}

/** Os divisores repartem 100 pontos: mexer em um tira do vizinho, e a soma nunca sai do lugar. */
function Divisor({ pesos, mudar }: { pesos: Pesos; mudar: (p: Pesos) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const limites = CRITERIOS.map((_, i) => CRITERIOS.slice(0, i + 1).reduce((s, c) => s + pesos[c.id], 0))
  const mover = (i: number, alvo: number) => {
    const esq = CRITERIOS[i]!.id
    const dir = CRITERIOS[i + 1]!.id
    const ini = limites[i]! - pesos[esq]
    const v = Math.max(ini, Math.min(limites[i + 1]!, Math.round(alvo)))
    mudar({ ...pesos, [esq]: v - ini, [dir]: limites[i + 1]! - v })
  }
  return (
    <div className="divisor" ref={ref}>
      {CRITERIOS.map((c, i) => <div key={c.id} className={`fatia s${i} ${pesos[c.id] < 12 ? 'estreita' : ''}`} style={{ width: `${pesos[c.id]}%` }}>{pesos[c.id] > 0 && <><b>{pesos[c.id]}</b><span>{c.nome}</span></>}</div>)}
      {CRITERIOS.slice(0, -1).map((c, i) => (
        <button type="button" key={c.id} role="slider" aria-label={`${c.nome} e ${CRITERIOS[i + 1]!.nome}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pesos[c.id]} style={{ left: `${limites[i]}%` }}
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={(e) => { if (!e.currentTarget.hasPointerCapture(e.pointerId)) return; const r = ref.current!.getBoundingClientRect(); mover(i, ((e.clientX - r.left) / r.width) * 100) }}
          onKeyDown={(e) => { const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key]; if (d) { e.preventDefault(); mover(i, limites[i]! + d) } }} />
      ))}
    </div>
  )
}

const ATRIBUTOS = [...new Set(Object.values(FICHA).flat())].filter((a) => a !== 'Marca')
type Num = 'limiteTitulo' | 'tituloIdeal' | 'fotosMin' | 'fotosIdeal' | 'descricaoIdeal' | 'falhaPct'

function EditorCanal({ canal, aoSalvar, descartar }: { canal: CanalComRetrato; aoSalvar: () => Promise<void>; descartar: () => void }) {
  const [pesos, setPesos] = useState<Pesos>(canal.pesos)
  const [n, setN] = useState<Record<Num, string>>(() => ({ limiteTitulo: String(canal.limiteTitulo), tituloIdeal: String(canal.tituloIdeal), fotosMin: String(canal.fotosMin), fotosIdeal: String(canal.fotosIdeal), descricaoIdeal: String(canal.descricaoIdeal), falhaPct: String(canal.falhaPct) }))
  const [precoMin, setPrecoMin] = useState(emTexto(canal.precoMin))
  const [gtinObrigatorio, setGtin] = useState(canal.gtinObrigatorio)
  const [proibidas, setProibidas] = useState(canal.proibidas)
  const [dispensa, setDispensa] = useState(canal.dispensa)
  const [termo, setTermo] = useState('')
  const [previa, setPrevia] = useState<{ depois: Retrato } | null>(null)
  const [erro, setErro] = useState('')
  const num = (k: Num) => (/^\d+$/.test(n[k].trim()) ? Number(n[k]) : null)
  const montar = (x: { pesos: Pesos; proibidas: string[]; dispensa: string[]; gtinObrigatorio: boolean }) => JSON.stringify({
    limiteTitulo: num('limiteTitulo'), tituloIdeal: num('tituloIdeal'), fotosMin: num('fotosMin'), fotosIdeal: num('fotosIdeal'), descricaoIdeal: num('descricaoIdeal'),
    gtinObrigatorio: x.gtinObrigatorio, precoMin: centavos(precoMin), proibidas: x.proibidas, dispensa: x.dispensa, pesos: x.pesos, falhaPct: num('falhaPct'),
  })
  const corpo = montar({ pesos, proibidas, dispensa, gtinObrigatorio })
  const original = JSON.stringify({
    limiteTitulo: canal.limiteTitulo, tituloIdeal: canal.tituloIdeal, fotosMin: canal.fotosMin, fotosIdeal: canal.fotosIdeal, descricaoIdeal: canal.descricaoIdeal,
    gtinObrigatorio: canal.gtinObrigatorio, precoMin: canal.precoMin, proibidas: canal.proibidas, dispensa: canal.dispensa, pesos: canal.pesos, falhaPct: canal.falhaPct,
  })
  const mudou = corpo !== original
  useEffect(() => {
    if (!mudou) { setPrevia(null); setErro(''); return }
    let vale = true
    const t = setTimeout(() => {
      api<{ depois: Retrato }>(`/api/canais/${canal.id}/previa`, 'POST', JSON.parse(corpo))
        .then((r) => { if (vale) { setPrevia(r); setErro('') } }, (e: Error) => { if (vale) { setPrevia(null); setErro(e.message) } })
    }, 150)
    return () => { vale = false; clearTimeout(t) }
  }, [corpo, mudou, canal.id])
  const adicionar = () => { const t = termo.trim().toLowerCase(); if (t && !proibidas.includes(t)) setProibidas([...proibidas, t]); setTermo('') }
  const campo = (rotulo: string, k: Num) => <Campo rotulo={rotulo}>{(id) => <input id={id} inputMode="numeric" value={n[k]} onChange={(e) => setN({ ...n, [k]: e.target.value })} />}</Campo>
  const depois = previa?.depois ?? canal.retrato
  const Troca = ({ de, para }: { de: number; para: number }) => <dd>{de !== para && <s>{de}</s>} {para}</dd>
  return (
    <>
      <Cartao titulo="Peso na nota"><Divisor pesos={pesos} mudar={setPesos} /></Cartao>
      <div className="efeito">
        <dl><div><dt>Nota média</dt><Troca de={canal.retrato.media ?? 0} para={depois.media ?? 0} /></div><div><dt>Recusados</dt><Troca de={canal.retrato.comProblema} para={depois.comProblema} /></div><div><dt>Anúncios</dt><dd>{canal.retrato.total}</dd></div></dl>
        <div className="acoes">{mudou && <Botao onClick={descartar}>Descartar</Botao>}<Botao tipo="primario" disabled={!mudou || Boolean(erro)} onClick={async () => { if (await tentar(() => api(`/api/canais/${canal.id}`, 'PUT', JSON.parse(corpo)), 'Canal salvo')) await aoSalvar() }}>Salvar</Botao></div>
      </div>
      {erro && <div className="erro" role="alert">Confira os valores: {erro}</div>}
      <div className="grade g2">
        <Cartao titulo="Limites"><div className="grade g3 compacta">
          {campo('Título máximo', 'limiteTitulo')}{campo('Título ideal', 'tituloIdeal')}{campo('Descrição ideal', 'descricaoIdeal')}
          {campo('Fotos, mínimo', 'fotosMin')}{campo('Fotos, ideal', 'fotosIdeal')}
          <Campo rotulo="Preço mínimo">{(id) => <input id={id} inputMode="decimal" value={precoMin} onChange={(e) => setPrecoMin(e.target.value)} />}</Campo>
          <label className="linha-flex"><input type="checkbox" checked={gtinObrigatorio} onChange={(e) => setGtin(e.target.checked)} /> GTIN obrigatório</label>
        </div></Cartao>
        <div className="grade">
          <Cartao titulo="Palavras proibidas">
            <div className="etiquetas">{proibidas.map((t) => <span key={t}>{t}<button type="button" aria-label={`Tirar ${t}`} onClick={() => setProibidas(proibidas.filter((x) => x !== t))}>×</button></span>)}</div>
            <form className="linha-flex" onSubmit={(e) => { e.preventDefault(); adicionar() }}><input className="cresce" aria-label="Nova palavra" value={termo} onChange={(e) => setTermo(e.target.value)} /><Botao type="submit" disabled={!termo.trim()}>Adicionar</Botao></form>
          </Cartao>
          <Cartao titulo="Simulador"><Campo rotulo={`Falhas temporárias: ${n.falhaPct}%`}>{(id) => <input id={id} type="range" min={0} max={100} step={5} value={n.falhaPct} onChange={(e) => setN({ ...n, falhaPct: e.target.value })} />}</Campo></Cartao>
        </div>
        <Cartao titulo="Atributos pedidos"><div className="etiquetas alternar">{ATRIBUTOS.map((a) => { const pede = !dispensa.includes(a); return <button type="button" key={a} aria-pressed={pede} onClick={() => setDispensa(pede ? [...dispensa, a] : dispensa.filter((x) => x !== a))}>{a}</button> })}</div></Cartao>
      </div>
    </>
  )
}
