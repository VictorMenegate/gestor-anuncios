# Gestor de Anúncios

Anúncios de vários canais num lugar só, com nota de qualidade por canal e edição em massa que aguenta falha no meio.

![Matriz de produtos por canal, com a nota de cada anúncio e uma barra que mostra o critério incompleto](docs/inicio.png)

A loja, os produtos, as marcas e os canais são fictícios. Não há integração com nenhum marketplace: os canais são simuladores locais.

## O que faz

- **Matriz** produto por canal. Cada barra tem um segmento por critério, na largura do peso que o canal dá a ele. O que está completo fica cinza; o que falta aparece. Os filtros isolam um critério ou o que o canal recusaria.
- **Anúncio** com a nota recalculada enquanto se digita e a lista do que falta, do maior ganho para o menor.
- **Edição em massa** de preço, status e texto do título, com prévia do antes e depois. O que o canal recusaria já sai bloqueado, com o motivo.
- **Lotes** enviados item a item, com resultado parcial, nova tentativa só do que falhou, retomada e desfazer.
- **Anúncios sem SKU** com sugestões de vínculo e o porquê de cada uma.
- **Canais** com pesos, limites, palavras proibidas e taxa de falha do simulador. O efeito na nota média aparece antes de salvar.

![Prévia de uma troca no título, com dois anúncios bloqueados pelo limite do canal](docs/massa.png)

![Lote com itens aplicados, falhas e um conflito](docs/lote.png)

## Como rodar

Precisa de Node 22.18 ou mais novo e pnpm.

```sh
pnpm install
pnpm build
pnpm start      # http://localhost:3000
```

Para desenvolver, `pnpm dev` abre a interface em http://localhost:5173 com a API na porta 3000. O banco é um arquivo SQLite (`app.db`), criado com dados de exemplo na primeira vez.

### Demo no navegador

`pnpm build:demo` gera `dist-demo/`, uma página estática em que a mesma API roda dentro da página, sobre SQLite em WebAssembly. Recarregar volta aos dados de exemplo.

## Decisões técnicas

**O lote guarda valores finais, não a operação.** “Mais 10%” vira “de 80,00 para 88,00” na prévia, e é isso que fica gravado. Quando um canal não responde, não dá para saber se ele aplicou a mudança; reenviar 88,00 é seguro, reaplicar 10% não. Ao criar o lote, o servidor refaz o plano e só aceita se for igual ao que a pessoa viu.

**Três tipos de erro, três destinos.** Falha temporária pode ser repetida. Recusa do canal não, porque a resposta seria a mesma. Conflito é quando o campo mudou depois da prévia, e pede uma prévia nova. A comparação é só do campo do lote: corrigir a descrição de um anúncio não derruba um reajuste de preço em andamento.

**Um item por chamada.** A tela pede o próximo item até acabar, e o mesmo código serve ao servidor e à demo, que não tem processo de fundo. O item é marcado antes do envio, então duas abas não enviam o mesmo. Se a aba fecha, o lote fica parado até alguém clicar em Continuar; um item preso no envio volta à fila depois de 30 segundos.

**Validação e nota são separadas.** A validação diz o que o canal recusa; a nota, o que pode melhorar. Um problema antigo só bloqueia a edição do próprio campo, senão um GTIN errado impediria reajustar o preço. Ativar um anúncio confere tudo. Os pontos são inteiros arredondados para baixo: a nota é sempre a soma dos critérios, e o peso cheio só sai com o critério completo.

**Similaridade que se explica.** Cada palavra do SKU pesa conforme é rara no catálogo, com tolerância a um erro de digitação. Medidas são lidas à parte (“1 kg” é igual a “1000g”), porque é o que separa produtos irmãos. GTIN válido e igual decide sozinho. O vínculo em lote só pega casos com folga sobre o segundo colocado. Os cortes (70 pontos, folga de 10) foram escolhidos à mão sobre os dados de exemplo, sem medição em catálogo real.

### O que ele não resolve

- Só edição em massa passa pelo simulador de canal. A edição de um anúncio grava direto.
- Cada SKU tem no máximo um anúncio por canal, e não há variações.
- As fotos são uma lista de ângulos com desenhos, sem envio de imagem.
- Não há login nem importação de anúncios.
- Os GTINs de exemplo usam o prefixo 952, reservado pela GS1 para demonstração. A conferência é de formato e dígito, não de cadastro.

## Estrutura

```
src/core/     regras puras: GTIN, validação, nota, plano em massa, lote e similaridade
src/server/   esquema, dados de exemplo, simulador de canal e rotas (Hono + SQLite)
src/web/      telas em React; a nota ao vivo usa o mesmo core da API
src/demo/     adaptador de banco para o navegador
tests/        regras e API
```

## Testes

`pnpm check` roda tipos, testes e build. `CHROMIUM=/caminho/do/chromium pnpm captura` refaz as imagens de `docs/` e falha se houver erro no console ou rolagem lateral.

## Licença

MIT
