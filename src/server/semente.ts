import { digitoGtin } from '../core/gtin.ts'
import { ajustarFinal } from '../core/massa.ts'
import { cortarTitulo, tamanho } from '../core/texto.ts'
import { FOTOS, type Canal, type Categoria, type Status } from '../core/tipos.ts'
import type { Db } from './db.ts'

const CANAIS: (Canal & { falha: number })[] = [
  { nome: 'Mercadão', limiteTitulo: 60, tituloIdeal: 48, fotosMin: 1, fotosIdeal: 6, descricaoIdeal: 400, gtinObrigatorio: true, precoMin: 800, proibidas: ['frete grátis', 'promoção', 'melhor preço'], dispensa: ['Cor'], pesos: { titulo: 30, fotos: 25, atributos: 25, descricao: 10, gtin: 10 }, falha: 20 },
  { nome: 'Vitrine', limiteTitulo: 100, tituloIdeal: 60, fotosMin: 3, fotosIdeal: 8, descricaoIdeal: 500, gtinObrigatorio: false, precoMin: 500, proibidas: ['frete grátis', 'réplica'], dispensa: [], pesos: { titulo: 20, fotos: 35, atributos: 15, descricao: 20, gtin: 10 }, falha: 15 },
  { nome: 'Feira Livre', limiteTitulo: 80, tituloIdeal: 50, fotosMin: 2, fotosIdeal: 5, descricaoIdeal: 300, gtinObrigatorio: false, precoMin: 500, proibidas: ['original', 'número 1'], dispensa: ['Fogão', 'Voltagem', 'Moagem'], pesos: { titulo: 25, fotos: 20, atributos: 15, descricao: 30, gtin: 10 }, falha: 10 },
  { nome: 'Balcão', limiteTitulo: 120, tituloIdeal: 65, fotosMin: 1, fotosIdeal: 5, descricaoIdeal: 250, gtinObrigatorio: true, precoMin: 1000, proibidas: ['promoção', 'imperdível'], dispensa: [], pesos: { titulo: 20, fotos: 15, atributos: 35, descricao: 10, gtin: 20 }, falha: 5 },
]

type P = [sku: string, nome: string, marca: string, categoria: Categoria, preco: number, extras: string[], atributos: string[]]
const PRODUTOS: P[] = [
  ['GRA-250', 'Café em grãos Serra Alta 250 g', 'Tropilha', 'Grãos', 3990, ['torra média', 'notas de chocolate e castanha', 'pacote com válvula'], ['250 g', 'Média', 'Sul de Minas', 'Grão inteiro']],
  ['GRA-1000', 'Café em grãos Serra Alta 1 kg', 'Tropilha', 'Grãos', 12900, ['torra média', 'notas de chocolate e castanha', 'pacote com válvula'], ['1 kg', 'Média', 'Sul de Minas', 'Grão inteiro']],
  ['GRA-CAP', 'Café em grãos Chapada 500 g', 'Tropilha', 'Grãos', 7490, ['torra clara', 'acidez cítrica e corpo leve', 'lote pequeno'], ['500 g', 'Clara', 'Chapada', 'Grão inteiro']],
  ['MOE-MAN', 'Moedor manual cônico 30 g', 'Nanquim', 'Moedores', 18900, ['mós em cerâmica', 'ajuste de moagem com 18 cliques', 'corpo em aço inox'], ['Aço inox', 'Manual', '30 g', 'Preto']],
  ['MOE-ELE', 'Moedor elétrico de lâminas 70 g', 'Lumeira', 'Moedores', 15900, ['tampa transparente', 'botão de pulso', 'copo removível'], ['Aço inox', 'Elétrico', '70 g', 'Prata']],
  ['MOE-VIA', 'Moedor de viagem dobrável 20 g', 'Nanquim', 'Moedores', 13900, ['manivela removível', 'cabe na mochila', 'com bolsa de tecido'], ['Alumínio', 'Manual', '20 g', 'Verde']],
  ['CAF-IT3', 'Cafeteira italiana 3 xícaras', 'Lumeira', 'Cafeteiras', 7990, ['em alumínio polido', 'cabo que não esquenta', 'para fogão a gás'], ['Alumínio', '150 ml', 'Gás', 'Prata']],
  ['CAF-IT6', 'Cafeteira italiana 6 xícaras', 'Lumeira', 'Cafeteiras', 9990, ['em alumínio polido', 'cabo que não esquenta', 'para fogão a gás'], ['Alumínio', '300 ml', 'Gás', 'Prata']],
  ['CAF-IND', 'Cafeteira italiana inox 6 xícaras', 'Nanquim', 'Cafeteiras', 21900, ['serve em fogão por indução', 'base reforçada', 'acabamento fosco'], ['Aço inox', '300 ml', 'Indução', 'Preto']],
  ['CAF-PRE', 'Prensa francesa 600 ml', 'Lumeira', 'Cafeteiras', 11900, ['vidro borossilicato', 'êmbolo com filtro duplo', 'estrutura em inox'], ['Vidro', '600 ml', 'Não usa', 'Transparente']],
  ['FIL-V02', 'Filtro de papel cônico 02', 'Rio Pardo', 'Filtros', 2490, ['pacote com 100 folhas', 'papel sem cloro', 'para coador em V'], ['Papel', '02', '100']],
  ['FIL-103', 'Filtro de papel trapezoidal 103', 'Rio Pardo', 'Filtros', 1290, ['pacote com 40 folhas', 'costura dupla', 'para cafeteira elétrica'], ['Papel', '103', '40']],
  ['FIL-INX', 'Filtro reutilizável de inox', 'Nanquim', 'Filtros', 6990, ['malha dupla', 'dispensa papel', 'para coador cônico tamanho 02'], ['Aço inox', '02', '1']],
  ['CHA-GAN', 'Chaleira bico de ganso 1 l', 'Nanquim', 'Chaleiras', 16900, ['termômetro na tampa', 'fluxo preciso para coado', 'aço inox fosco'], ['Aço inox', '1 l', 'Não usa', 'Preto']],
  ['CHA-ELE', 'Chaleira elétrica com temperatura 800 ml', 'Lumeira', 'Chaleiras', 28900, ['ajuste de 40 a 100 graus', 'mantém quente por 1 hora', 'base giratória'], ['Aço inox', '800 ml', '127 V', 'Branco']],
  ['XIC-ESP', 'Xícaras de espresso 80 ml', 'Barro Fino', 'Xícaras', 8990, ['jogo com 6 unidades', 'cerâmica esmaltada', 'pires no conjunto'], ['Cerâmica', '80 ml', '6', 'Azul']],
  ['XIC-CAP', 'Xícaras de cappuccino 180 ml', 'Barro Fino', 'Xícaras', 10990, ['jogo com 4 unidades', 'cerâmica esmaltada', 'pires no conjunto'], ['Cerâmica', '180 ml', '4', 'Terracota']],
  ['XIC-VID', 'Copos de vidro duplo 250 ml', 'Lumeira', 'Xícaras', 9490, ['par com 2 unidades', 'não esquenta a mão', 'vidro borossilicato'], ['Vidro', '250 ml', '2', 'Transparente']],
]
const FICHA_SEMENTE: Record<Categoria, string[]> = {
  Grãos: ['Peso', 'Torra', 'Origem', 'Moagem'], Moedores: ['Material', 'Acionamento', 'Capacidade', 'Cor'],
  Cafeteiras: ['Material', 'Capacidade', 'Fogão', 'Cor'], Filtros: ['Material', 'Tamanho', 'Quantidade'],
  Chaleiras: ['Material', 'Capacidade', 'Voltagem', 'Cor'], Xícaras: ['Material', 'Capacidade', 'Quantidade', 'Cor'],
}
const USO: Record<Categoria, string> = {
  Grãos: 'Guarde o pacote fechado, longe da luz, e moa só o que for usar na hora. Para coado, comece com 10 g para cada 160 ml de água.',
  Moedores: 'Moa pouco antes do preparo e limpe com pincel seco depois de usar. Moagem grossa para prensa, média para coado e fina para cafeteira italiana.',
  Cafeteiras: 'Lave com água morna e esponja macia e seque antes de guardar. Não use sabão em pó nem palha de aço.',
  Filtros: 'Passe água quente antes de colocar o café: isso tira o gosto do material e aquece o coador.',
  Chaleiras: 'Encha até a marca interna e despeje em círculos lentos. Seque a peça depois do uso para evitar manchas.',
  Xícaras: 'Aqueça com água quente antes de servir. Pode ir à lava-louças na grade de cima.',
}
const FINAL = ['Vai embalado em caixa reforçada, com proteção nas laterais.', 'A garantia é de 90 dias contra defeito de fabricação.', 'Confira as medidas nas fotos antes de comprar; a cor pode variar um pouco conforme a luz e a tela.', 'Se chegar com avaria, responda pela conversa do pedido com uma foto da embalagem e do produto.']

/** Onde o SKU ainda não tem anúncio (SKU e número do canal). */
const VAGAS = new Set(['GRA-1000:1', 'GRA-1000:4', 'GRA-CAP:3', 'MOE-ELE:2', 'MOE-VIA:1', 'CAF-IT3:4', 'CAF-IT6:2', 'CAF-PRE:4', 'FIL-V02:2', 'FIL-INX:4', 'CHA-ELE:3', 'XIC-CAP:1', 'XIC-VID:3'])

/** 952 é o prefixo da GS1 para demonstração: o dígito fecha e o código não é de ninguém. */
const gtin = (n: number) => { const corpo = `9520000${String(n).padStart(5, '0')}`; return corpo + digitoGtin(corpo) }

/** Sorteio com semente fixa: a loja de exemplo é sempre a mesma. */
function sorteio(semente: number) {
  let s = semente
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 }
}

const montarTitulo = (p: P, ideal: number, limite: number) => {
  let t = `${p[1]} ${p[2]}`
  for (const e of p[5]) if (tamanho(t) < ideal) t += ` ${e}`
  return cortarTitulo(t, limite)
}

/** Dados fictícios. Só entra com o banco vazio. */
export function semear(db: Db, agora = new Date()) {
  if (db.get('SELECT 1 FROM canal LIMIT 1')) return
  const ha = (horas: number) => new Date(agora.getTime() - horas * 3_600_000).toISOString()
  const azar = sorteio(20)
  db.tx(() => {
    CANAIS.forEach(({ falha, nome, ...regras }, i) => db.run('INSERT INTO canal (id, nome, regras, falha_pct) VALUES (?, ?, ?, ?)', i + 1, nome, JSON.stringify(regras), falha))
    const inserir = (canal: number, produto: number | null, a: { titulo: string; descricao: string; preco: number; status: Status; gtin: string | null; fotos: readonly string[]; atributos: Record<string, string> }) => {
      const n = db.get<{ n: number }>('SELECT count(*) AS n FROM anuncio')!.n + 1
      const codigo = `${['MER', 'VIT', 'FEI', 'BAL'][canal - 1]}-${10400 + n * 37}`
      return db.run('INSERT INTO anuncio (canal_id, produto_id, codigo, titulo, descricao, preco, status, gtin, fotos, atributos, atualizado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
        canal, produto, codigo, a.titulo, a.descricao, a.preco, a.status, a.gtin, JSON.stringify(a.fotos), JSON.stringify(a.atributos), ha(24 + Math.floor(azar() * 900))).id
    }
    PRODUTOS.forEach((p, i) => {
      const [sku, nome, marca, categoria, preco, extras, valores] = p
      const atributos: Record<string, string> = { Marca: marca }
      FICHA_SEMENTE[categoria].forEach((k, j) => { atributos[k] = valores[j]! })
      const produto = db.run('INSERT INTO produto (sku, nome, marca, categoria, gtin, preco, atributos) VALUES (?,?,?,?,?,?,?)', sku, nome, marca, categoria, gtin(i + 1), preco, JSON.stringify(atributos)).id
      const frases = [`${nome}, ${extras.join(', ')}.`, USO[categoria], ...FINAL]
      CANAIS.forEach((canal, c) => {
        if (VAGAS.has(`${sku}:${c + 1}`)) return
        const situacao = azar()
        // Cada linha tem um nível de capricho; o Mercadão é o canal mais cuidado, a Feira Livre o menos.
        const capricho = Math.min(1, 0.22 + azar() * 0.62 + [0.22, 0.1, -0.05, 0.12][c]!)
        const perde = () => azar() > capricho
        let titulo = montarTitulo(p, canal.tituloIdeal, canal.limiteTitulo)
        if (perde()) titulo = perde() ? `${nome.toUpperCase()}` : nome
        const nFotos = Math.max(canal.fotosMin, Math.round(canal.fotosIdeal * Math.min(1, capricho + 0.12)))
        const nFrases = Math.max(1, Math.round(frases.length * (capricho + 0.1)))
        const usa = Object.fromEntries(Object.entries(atributos).filter(([k]) => k === 'Marca' || !perde() || azar() < 0.5))
        const semGtin = !canal.gtinObrigatorio && perde()
        const status: Status = situacao > 0.95 ? 'rascunho' : situacao > 0.86 ? 'pausado' : 'ativo'
        inserir(c + 1, produto, {
          titulo, descricao: frases.slice(0, nFrases).join(' '), preco: ajustarFinal(Math.round(preco * [1.08, 1.12, 1, 1.04][c]!), 90),
          status, gtin: semGtin ? null : gtin(i + 1), fotos: FOTOS.slice(0, nFotos), atributos: usa,
        })
      })
    })
    defeitos(db)
    orfaos(inserir)
    lotes(db, ha)
  })
}

/** Problemas herdados, de antes das regras atuais. */
function defeitos(db: Db) {
  const alvo = (sku: string, canal: number) => db.get<{ id: number; titulo: string }>('SELECT a.id, a.titulo FROM anuncio a JOIN produto p ON p.id = a.produto_id WHERE p.sku = ? AND a.canal_id = ?', sku, canal)
  const muda = (sku: string, canal: number, campo: 'titulo' | 'gtin' | 'descricao', valor: string) => {
    const a = alvo(sku, canal)
    if (a) db.run(`UPDATE anuncio SET ${campo} = ? WHERE id = ?`, valor, a.id)
  }
  muda('CAF-IT6', 1, 'titulo', 'Cafeteira italiana 6 xícaras Lumeira promoção em alumínio')
  muda('MOE-MAN', 1, 'gtin', '9520000000043')
  muda('XIC-ESP', 3, 'titulo', 'Xícaras de espresso 80 ml Barro Fino original com pires')
  muda('CHA-GAN', 4, 'gtin', gtin(15))
  muda('GRA-250', 2, 'descricao', 'Café torrado toda semana. Dúvidas? Chame em (11) 90000-0021.')
}

function orfaos(inserir: (canal: number, produto: null, a: { titulo: string; descricao: string; preco: number; status: Status; gtin: string | null; fotos: string[]; atributos: Record<string, string> }) => number) {
  const novo = (canal: number, titulo: string, preco: number, codigo: string | null = null, status: Status = 'ativo') =>
    inserir(canal, null, { titulo, preco, gtin: codigo, status, descricao: titulo, fotos: ['Frente', 'Detalhe', 'Medidas'], atributos: {} })
  novo(1, 'CAFE GRAOS SERRA ALTA TROPILHA 1000G', 13490)
  novo(2, 'Moeodr elétrico lâminas Lumeira 70g inox', 16990)
  novo(3, 'Produto importado cozinha ref. 0218', 28990, gtin(15))
  novo(4, 'Cafeteira Italiana Lumeira alumínio', 8990)
  novo(3, 'Copo vidro duplo Lumeira 250ml par', 9290)
  novo(2, 'Filtro papel conico 02 Rio Pardo c/ 100', 2690)
  novo(4, 'Moedor dobrável viagem Nanquim 20 g verde', 14490)
  novo(1, 'Xícaras Barro Fino com pires', 9990)
  novo(3, 'Balança digital de precisão 3 kg', 8990)
}

/** Dois lotes já rodados. O estado atual dos anúncios combina com o que cada lote diz ter feito. */
function lotes(db: Db, ha: (h: number) => string) {
  type Linha = { id: number; preco: number; titulo: string }
  const l1 = db.run('INSERT INTO lote (nome, criado_em) VALUES (?, ?)', 'Título: “grão” por “grãos”', ha(75)).id
  for (const a of db.all<Linha>("SELECT id, preco, titulo FROM anuncio WHERE titulo LIKE 'Café em grãos%' AND produto_id IS NOT NULL ORDER BY id LIMIT 4")) {
    const antes = a.titulo.replace('grãos', 'grão')
    db.run("INSERT INTO lote_item (lote_id, anuncio_id, campo, antes, depois, estado, tentativas, enviado_em) VALUES (?, ?, 'titulo', ?, ?, 'ok', 1, ?)", l1, a.id, antes, a.titulo, ha(75))
    db.run('INSERT INTO historico (anuncio_id, em, texto, lote_id) VALUES (?, ?, ?, ?)', a.id, ha(75), `Título: ${antes} → ${a.titulo}`, l1)
  }
  const l2 = db.run('INSERT INTO lote (nome, criado_em) VALUES (?, ?)', 'Preço: +5%', ha(3)).id
  const alvos = db.all<Linha>("SELECT a.id, a.preco, a.titulo FROM anuncio a JOIN produto p ON p.id = a.produto_id WHERE p.categoria IN ('Cafeteiras', 'Moedores') AND a.status = 'ativo' ORDER BY a.id LIMIT 14")
  const reais = (c: number) => `R$ ${(c / 100).toFixed(2).replace('.', ',')}`
  alvos.forEach((a, i) => {
    const depois = ajustarFinal(Math.round(a.preco * 1.05), 90)
    const [estado, mensagem, tentativas] = i === 3 || i === 8 || i === 11 ? ['falhou', i === 8 ? 'Limite de envios atingido' : 'Canal não respondeu', 2] : i === 6 ? ['conflito', 'Preço mudou depois da prévia', 1] : ['ok', null, 1]
    db.run("INSERT INTO lote_item (lote_id, anuncio_id, campo, antes, depois, estado, mensagem, tentativas, enviado_em) VALUES (?, ?, 'preco', ?, ?, ?, ?, ?, ?)",
      l2, a.id, String(a.preco), String(depois), estado as string, mensagem as string | null, tentativas as number, ha(3))
    if (estado === 'ok') {
      db.run('UPDATE anuncio SET preco = ?, atualizado_em = ? WHERE id = ?', depois, ha(3), a.id)
      db.run('INSERT INTO historico (anuncio_id, em, texto, lote_id) VALUES (?, ?, ?, ?)', a.id, ha(3), `Preço: ${reais(a.preco)} → ${reais(depois)}`, l2)
    } else if (estado === 'conflito') {
      db.run('UPDATE anuncio SET preco = ?, atualizado_em = ? WHERE id = ?', a.preco - 500, ha(3), a.id)
      db.run('INSERT INTO historico (anuncio_id, em, texto) VALUES (?, ?, ?)', a.id, ha(3), `Preço: ${reais(a.preco)} → ${reais(a.preco - 500)}`)
    }
  })
}
