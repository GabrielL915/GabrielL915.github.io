---
title: Como eu uso IA para implementar sem destruir a base de código
pubDate: 2026-12-22
category: ia
description: Meu fluxo com Claude Code, pstack e as skills do Matt Pocock, com regras no build, verificação formal, testes de propriedade na UI e revisão que roda o projeto.
---

Todo mundo já viu o que acontece quando você sai pedindo feature para a IA sem freio. Na primeira semana parece mágica. Na segunda, o projeto está cheio de código duplicado, comentário óbvio e bug que ninguém sabe de onde veio.

Com o tempo montei um fluxo para aproveitar a velocidade da IA sem perder qualidade. Uso ele no RascunhoEx, no meu [laboratório de Kubernetes](https://github.com/GabrielL915/k8s-gitops-lab) e neste blog.

A ideia central é não confiar na boa vontade do modelo. Cada etapa tem uma checagem que falha quando a IA erra:

```mermaid
flowchart LR
  accTitle: As cinco etapas do fluxo
  accDescr: O desenho leva ao código, que passa pela verificação das regras críticas, pelos testes e pela revisão. Um erro que se repete na revisão vira regra de build ou teste, e volta para a etapa de código.
  desenho[1. Desenho] --> codigo[2. Código]
  codigo --> regras[3. Regras críticas]
  regras --> testes[4. Testes]
  testes --> revisao[5. Revisão]
  revisao -->|erro repetido vira regra| codigo
```

## 1. Antes de codar, pensar direito

O erro mais fácil de cometer com IA é ir direto para a implementação. Se o problema está mal definido, o modelo só gera código errado mais rápido.

Nessa etapa eu uso as [skills do Matt Pocock](https://github.com/mattpocock/skills):

- **Grilling.** Antes de abrir um arquivo de código, a IA me entrevista e questiona cada decisão até o desenho parar de pé. O spec do RascunhoEx nasceu numa sessão dessas.
- **Domain modeling.** Defino o vocabulário do projeto antes de programar. Aqui no blog, o `GLOSSARY.md` diz o que é um _Post_, uma _Tradução_ e um _Projeto_, e até que nomes evitar. Quando eu e a IA chamamos as coisas pelo mesmo nome, metade da confusão some.
- **Módulos profundos.** Um módulo profundo tem interface simples e resolve a complexidade por dentro. É o contrário de picotar tudo em dezenas de arquivos que só repassam chamada.

## 2. O que importa vira erro de build

Com o desenho claro, quem escreve o código é o Claude Code guiado pelo [pstack](https://github.com/cursor/plugins/tree/main/pstack), um pacote de skills de engenharia. Uso principalmente o `poteto-mode`.

Mexo pouco nele, porque já vem bem resolvido. O `no-comments` corta comentário que explica o óbvio. O `technical-writing` cuida da documentação e das descrições de PR. O _babysit_ acompanha o PR depois de aberto. Só adapto uma ou outra regra que prefiro fazer do meu jeito.

O que me ajuda bastante é separar o que vale para qualquer projeto do que muda com a stack. Princípios de arquitetura, validação nas fronteiras e modelagem de domínio eu levo para todo lado. As boas práticas de linguagem eu troco. Para TypeScript o pstack já traz o `typescript-best-practices`, e para Java com Spring eu crio a minha versão.

Só que skill é texto, e a IA pode ignorar texto. Por isso, o que realmente importa **vira erro de build**. No laboratório de Kubernetes, uma regra do ArchUnit chamada `layersPointInward` cobra a direção das camadas no backend. No frontend, quem cobra é o lint. Se a IA escorregar, o CI quebra na hora, sem depender de alguém notar na revisão.

## 3. Regras de negócio que rodam de verdade

Essa é a parte que mais mudou o meu jeito de trabalhar.

Pouca gente transforma regra de negócio em skill, e faz muita diferença. O agente passa a consultar a regra a cada mudança, e eu paro de repetir o básico. Mas uma skill de texto só descreve como o sistema deveria se comportar. Ela não impede ninguém, humano ou IA, de criar uma condição de corrida.

Para as regras mais críticas, eu uso a verificação formal do pstack. Ela funciona assim:

1. Escolhe a promessa mais crítica do repositório, aquela em que um furo machuca quem usa e os testes dificilmente chegam.
2. Descreve essa promessa num modelo. Por padrão, o modelo é escrito em TLA+ e quem roda é o TLC, que testa todas as ordens possíveis de eventos dentro dos limites do modelo.
3. Quebra o modelo de propósito, para provar que a checagem consegue falhar. Uma checagem que nunca falhou não prova nada.
4. Salva tudo como uma skill local do projeto, com os arquivos e funções que ela cobre e o commit em que foi sincronizada.

O commit serve para o próximo agente. Se o código coberto mudou desde então, ele sabe que precisa verificar de novo:

```mermaid
flowchart TD
  accTitle: O ciclo de uma skill de verificação
  accDescr: Quando o código coberto muda, o agente atualiza o modelo e roda o TLC. Se todas as regras valem, ele registra o novo commit. Se alguma quebra, ele recebe o caminho mais curto até a falha, corrige o modelo ou o código e verifica de novo.
  mudou[O código coberto mudou] --> modelo[Atualiza o modelo]
  modelo --> tlc[Roda o TLC]
  tlc --> vale{Todas as regras valem?}
  vale -->|sim| commit[Registra o novo commit]
  vale -->|não| caminho[Mostra o caminho até a falha]
  caminho --> corrige[Corrige o modelo ou o código]
  corrige --> modelo
```

No RascunhoEx, um editor de diagramas, o autosave tem uma skill dessas, a `verify-autosave`. Ela checa dez regras. Estas são quatro delas:

- `AtMostOneSave`: nunca existem dois saves em voo ao mesmo tempo.
- `IdleMeansFullySaved`: se o estado voltou para `idle`, o rascunho local bate com o que foi gravado.
- `RetryOnlyIfRetryable`: o retry automático só dispara em erro recuperável de rede ou de servidor.
- `ConflictStays`: depois de um conflito entre abas, nada dispara outro save por cima.

O TLC percorre os 255 estados do modelo em cerca de um segundo, então dá para rodar a cada mudança. A skill também traz uma tabela com a quebra que derruba cada regra. Para `AtMostOneSave`, por exemplo, basta deixar uma edição feita durante o save armar outro timer.

O modelo tem limites, e a skill lista cada um. Ele cobre uma aba só, não conhece os tempos reais do debounce e do retry, e não executa o TypeScript. Os tempos ficam com os testes unitários.

### O bug que apareceu no rename

O log do TLC é difícil de ler, então eu rodo o `statechart` por cima. Ele traduz os estados para as palavras do domínio. Quando tudo passa, desenha o diagrama de estados em Mermaid. Quando uma regra quebra, mostra o caminho mais curto até o bug.

Foi assim que achei um bug real no rename da lista do RascunhoEx. A tela disparava um `PUT` por rename, sem esperar o anterior terminar. O servidor não guardava versão, então valia o último pedido gravado. Se você renomeava para "A" e logo depois para "B", o "A" podia ser gravado por último:

```mermaid
sequenceDiagram
  accTitle: Dois renames gravados fora de ordem
  accDescr: A tela envia o rename para A e depois para B. O servidor grava B primeiro e A por último. A resposta de A chega antes da resposta de B, então a lista mostra B enquanto o banco tem A.
  participant T as Tela
  participant S as Servidor
  T->>S: renomeia para "A"
  T->>S: renomeia para "B"
  Note over S: grava "B"
  Note over S: grava "A"
  S-->>T: ok de "A"
  S-->>T: ok de "B"
  Note over T,S: a lista mostra "B", o banco tem "A"
```

A lista mostrava "B", o banco guardava "A" e nenhum aviso aparecia. Você só descobria ao recarregar a página.

Agora cada diagrama tem no máximo um `PUT` em voo. Um rename novo atualiza a lista na hora e fica na fila até o `PUT` atual terminar. A fila guarda só o título mais recente: se você digita "A", "B" e "C" em sequência, saem o "A" e o "C". Se o último pedido falha, a lista volta para o último título que o servidor confirmou e mostra um aviso.

## 4. Poucos unitários, vários E2E e testes de propriedade na UI

Nem tudo precisa de verificação formal. No resto do sistema, eu divido os testes em três camadas:

- **Poucos testes unitários**, só onde faz sentido isolar lógica pura.
- **Vários E2E com Playwright**, que usam o sistema de ponta a ponta. É onde mora boa parte da cobertura.
- **Testes de propriedade na UI**, com Playwright e `fast-check`. Para mim, é o melhor combo para pegar comportamento estranho de front-end.

No front, a gente costuma testar na própria tela, num tamanho fixo, e achar que está tudo certo. Um teste de propriedade faz diferente. Você escreve uma regra que sempre vale, e ele sorteia combinações tentando quebrar essa regra.

Aqui no blog, um deles abre páginas em larguras sorteadas entre 320px e 1920px. A regra é que nenhum texto sai da margem nem cobre outro:

```ts
test('text stays inside the margins and never overlaps, at any screen size', async ({ visitor, paths }) => {
  const screen = fc.record({
    path: fc.constantFrom(...paths),
    width: fc.integer({ min: 320, max: 1920 }),
    height: fc.integer({ min: 480, max: 1200 }),
    hasTouch: fc.boolean(),
    draw: fc.noShrink(draws),
  })
  // ...
})
```

Outro sorteia sequências de trocar o tema, recarregar, voltar e navegar. A regra é que o tema escolhido não se perde e o texto continua legível.

Quando o teste acha uma combinação que quebra, como um menu escapando da tela em 320px, eu salvo como caso fixo. A partir daí ela roda sempre.

## 5. Revisão que roda a aplicação

Depois que o Claude Code abre o PR, outra IA revisa. Ultimamente tenho gostado de usar o **Grok Bot**, também com o pstack.

O diferencial é que ele tem um computador próprio. Em vez de só ler o diff e dar palpite de estilo, **ele roda o projeto e executa os testes durante a revisão**.

No laboratório de Kubernetes, isso já pegou bugs bem reais:

- A API aceitava com `201` uma URL com porta inválida, `https://example.com:99999/path`.
- Um link podia nascer respondendo `410`. A expiração passava na criação, mas o arredondamento para microssegundos já deixava ela vencida.
- Dois submits rápidos no formulário criavam dois links. O bot reproduziu o problema num teste com Vitest.

Quando um problema se repete, aplico um dos princípios de que mais gosto no pstack, o `encode-lessons-in-structure`. A lição vira regra de build ou teste automático, e ninguém precisa lembrar dela. É a seta que volta no primeiro diagrama.

## Quando não usar isso tudo

Os modelos atuais já se viram muito bem sozinhos. Num projeto pequeno, numa ferramenta só minha ou num script descartável, não levanto glossário, regra de arquitetura nem TLA+. Peço, confiro o resultado e sigo.

Vou ligando as camadas conforme um bug em produção fica mais caro e mais gente depende do projeto. Regra de negócio crítica, concorrência e sistema em que a IA mexe todo dia são os casos em que o investimento se paga.

Se for começar por uma coisa só, pegue o erro que a IA mais repete no seu projeto e transforme em erro de build. Ainda estou refinando o resto do processo, mas foi isso que tirou o meu medo do que vai para a `main`.
