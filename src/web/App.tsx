import { useEffect } from 'react'
import { useDados } from './kit/api.ts'
import { useRota } from './kit/rota.ts'
import { Casca, Vazio } from './kit/ui.tsx'
import { TelaAnuncio } from './telas/Anuncio.tsx'
import { TelaCanais } from './telas/Canais.tsx'
import { TelaLote, TelaLotes } from './telas/Lotes.tsx'
import { TelaMassa } from './telas/Massa.tsx'
import { TelaMatriz } from './telas/Matriz.tsx'
import { TelaVincular } from './telas/Vincular.tsx'

export function App() {
  const { partes, caminho, busca } = useRota()
  const { dados, recarregar } = useDados<{ orfaos: number; lotes: number }>('/api/contas')
  useEffect(() => { const f = () => void recarregar(); addEventListener('recontar', f); return () => removeEventListener('recontar', f) }, [recarregar])
  useEffect(() => { scrollTo(0, 0) }, [caminho])
  const [tela, id] = partes
  return (
    <Casca nome="Gestor de Anúncios" rodape="Empório Quatro Grãos" itens={[
      { para: '/', rotulo: 'Matriz' }, { para: '/lotes', rotulo: 'Lotes', conta: dados?.lotes },
      { para: '/vincular', rotulo: 'Sem SKU', conta: dados?.orfaos }, { para: '/canais', rotulo: 'Canais' },
    ]}>
      {!tela ? <TelaMatriz />
        : tela === 'anuncio' && id ? <TelaAnuncio key={id} id={id} />
          : tela === 'massa' ? <TelaMassa key={busca.get('ids')} busca={busca} />
            : tela === 'lotes' ? (id ? <TelaLote key={id} id={id} /> : <TelaLotes />)
              : tela === 'vincular' ? <TelaVincular />
                : tela === 'canais' ? <TelaCanais />
                  : <Vazio><h1>Página não encontrada</h1><a href="#/">Voltar à matriz</a></Vazio>}
    </Casca>
  )
}
