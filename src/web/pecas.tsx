import { diferenca } from '../core/texto.ts'
import { faixa, type Avaliacao } from '../core/nota.ts'
import type { CampoMassa, ValorMassa } from '../core/massa.ts'
import { CRITERIOS, type Categoria, type Pesos, type Status } from '../core/tipos.ts'
import { dinheiro } from './kit/formato.ts'
import { Selo, type Tom } from './kit/ui.tsx'

/** Avisa o menu para recontar. */
export const recontar = () => dispatchEvent(new Event('recontar'))

/** Mantém número e unidade na mesma linha. */
export const unir = (nome: string) => nome.replace(/(\d) (kg|g|ml|l)\b/g, '$1\u00a0$2')

export const STATUS: Record<Status, { nome: string; tom: Tom }> = {
  ativo: { nome: 'Ativo', tom: 'bom' }, pausado: { nome: 'Pausado', tom: 'neutro' }, rascunho: { nome: 'Rascunho', tom: 'aviso' },
}
export const SeloStatus = (p: { status: Status }) => <Selo tom={STATUS[p.status].tom}>{STATUS[p.status].nome}</Selo>

/** Um segmento por critério, na largura do peso do canal. Cheio fica quieto; o que falta aparece. */
export function BarraNota({ av, alta }: { av: Avaliacao; alta?: boolean }) {
  const texto = av.criterios.map((c) => `${CRITERIOS.find((k) => k.id === c.id)!.nome} ${c.pontos} de ${c.peso}`).join(', ')
  return (
    <span className={`barra-nota ${alta ? 'alta' : ''}`} role="img" aria-label={texto} title={texto}>
      {av.criterios.filter((c) => c.peso > 0).map((c) => (
        <i key={c.id} style={{ flexGrow: c.peso }} className={c.pontos === c.peso ? 'cheio' : c.pontos === 0 ? 'zero' : 'parte'}>
          <b style={{ width: `${(c.pontos / c.peso) * 100}%` }} />
        </i>
      ))}
    </span>
  )
}
export const LegendaPesos = ({ pesos }: { pesos: Pesos }) => (
  <span className="legenda-pesos" title={CRITERIOS.map((c) => `${c.nome} ${pesos[c.id]}`).join(', ')}>
    {CRITERIOS.filter((c) => pesos[c.id] > 0).map((c) => <i key={c.id} style={{ flexGrow: pesos[c.id] }}>{c.nome[0]}</i>)}
  </span>
)
export const Nota = (p: { nota: number }) => <b className={`nota nota-${faixa(p.nota)}`}>{p.nota}</b>

export const Valor = ({ campo, valor }: { campo: CampoMassa; valor: ValorMassa }) =>
  <>{campo === 'preco' ? dinheiro(Number(valor)) : campo === 'status' ? STATUS[valor as Status].nome : valor}</>

export function Mudanca({ campo, antes, depois }: { campo: CampoMassa; antes: ValorMassa; depois: ValorMassa }) {
  if (campo === 'titulo') {
    return <span className="dif">{diferenca(String(antes), String(depois)).map((t, i) => {
      if (t.tipo === 'igual') return <span key={i}>{t.texto}</span>
      // O espaço fica fora do realce.
      const [, a, meio, b] = /^(\s*)(.*?)(\s*)$/s.exec(t.texto)!
      const Tag = t.tipo === 'sai' ? 'del' : 'ins'
      return <span key={i}>{a}{meio && <Tag>{meio}</Tag>}{b}</span>
    })}</span>
  }
  return <span className="dif linha"><del><Valor campo={campo} valor={antes} /></del><span aria-hidden="true">→</span><ins><Valor campo={campo} valor={depois} /></ins></span>
}

const TRACOS: Record<Categoria, string> = {
  Grãos: 'M9 4.5C5 5.5 3.5 10 5.5 13.5S12 18 14.5 15 15.5 3 9 4.5ZM12 5c-3 2.500 0 6-3.500 11.500M17 12c3 0 4.500 3 3.500 5.500S16 21.500 13.500 20',
  Moedores: 'M8 10h8l1.500 10.500h-11ZM9.500 10V6.500h5V10M12 6.500V4h6.500M18.500 4v2.500M9 15h6',
  Cafeteiras: 'M8 11 6.500 20.500h11L16 11M8 11h8M8 11 7 5.500h8.500L16 11M7 5.500 5 7M11 5.500V3.500h1.500v2M16 6.500h3.500V13',
  Filtros: 'M3.500 6h17L14 18.500h-4ZM8 6l3 12.500M16 6l-3 12.500M9 21h6',
  Chaleiras: 'M8 9h8.500l1.500 11H6.500ZM10 9V7h4.500v2M7.500 14C4 14 5 8 2.500 7.500M17 11c4-1 5 5 .7 6',
  Xícaras: 'M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5ZM17 10.500h1.500a2.500 2.500 0 0 1 0 5H17M3 21.500h15M8.500 6V3.500M12.500 6V3.500',
}
export const Icone = ({ categoria }: { categoria: Categoria | null }) => (
  <svg className="icone" viewBox="0 0 24 24" aria-hidden="true"><path d={categoria ? TRACOS[categoria] : 'M4 7.500 12 3.500l8 4v9l-8 4-8-4ZM4 7.500l8 4 8-4M12 11.500v9'} /></svg>
)
