---
title: Como eu faço a IA respeitar as regras do meu projeto
pubDate: 2026-12-22
category: ia
description: Meu fluxo com Claude Code, pstack e as skills do Matt Pocock, com regras no build, verificação formal, testes de propriedade na UI e revisão que roda o projeto.
---

Num editor de diagramas que eu mantenho, dava para renomear um item para "A", logo depois para "B", e o banco guardar "A". A tela mostrava "B" e nenhum aviso aparecia. Você só descobria ao recarregar a página.

Foi um bug bem simples, que daria para ver rodando a aplicação. Mas eu estava testando outros jeitos de checar o que a IA escreve, e foi uma dessas checagens que encontrou o erro.

Com a IA escrevendo boa parte do código, tem cada vez mais coisa para revisar, e eu tento não depender só da minha leitura. Eu defino as regras do projeto, a IA trabalha em cima delas, e é o que normalmente eu tenho feito, em cinco etapas:

```mermaid
flowchart LR
  accTitle: As cinco etapas do fluxo
  accDescr: O desenho leva ao código, que passa pela verificação das regras críticas, pelos testes e pela revisão. Um erro que se repete na revisão vira regra de build ou teste, e volta para a etapa de código.
  desenho[1. Desenho] --> codigo[2. Código]
  codigo --> regras[3. Regras críticas]
  regras --> testes[4. Testes]
  testes --> revisao[5. Revisão]
  revisao ==>|erro repetido vira regra| codigo
```

## 1. Antes de codar, pensar direito

O erro mais fácil de cometer com IA é ir direto para a implementação. Se o problema está mal definido, o modelo só gera código errado mais rápido.

Nessa etapa eu respondo três perguntas, com a ajuda das [skills do Matt Pocock](https://github.com/mattpocock/skills):

- **O que eu vou construir?** No grilling, antes de abrir um arquivo de código, a IA me entrevista e questiona cada decisão até o desenho parar de pé. O spec do meu editor de diagramas nasceu numa sessão dessas.
- **Que nome cada coisa tem?** No domain modeling, defino o vocabulário do projeto antes de programar. Aqui no blog, o `GLOSSARY.md` diz o que é um _Post_, uma _Tradução_ e um _Projeto_, e até que nomes evitar. Quando eu e a IA chamamos as coisas pelo mesmo nome, metade da confusão some.
- **Onde fica a complexidade?** Em módulos profundos, que têm interface simples e resolvem a complexidade por dentro. O termo vem do livro [A Philosophy of Software Design](https://web.stanford.edu/~ouster/cgi-bin/book.php), de John Ousterhout. É o contrário de picotar tudo em dezenas de arquivos que só repassam chamada.

## 2. O que importa vira erro de build

Com o desenho claro, quem escreve o código é o Claude Code, guiado por skills. Só que skill é texto, e a IA pode ignorar texto. Por isso, o que realmente importa **vira erro de build**.

A base é o [pstack](https://github.com/cursor/plugins/tree/main/pstack), um pacote de skills de engenharia, e a que mais uso é o `poteto-mode`. Mexo pouco nele. Os princípios de arquitetura e de modelagem eu levo para todo projeto, e as boas práticas de linguagem eu troco conforme a stack. Para TypeScript, o pstack já traz o `typescript-best-practices`. Para Java com Spring, eu crio a minha versão.

No projeto sobre Kubernetes que estou fazendo no momento, cada lado tem a sua cobrança:

- **Backend:** a regra `layersPointInward` cobra a direção das camadas. Ela roda no [ArchUnit](https://www.archunit.org/), uma biblioteca que testa a arquitetura de projetos Java.
- **Frontend:** quem cobra é o lint.

Se a IA escorregar, o CI, que roda as checagens a cada mudança enviada, quebra na hora, sem depender de alguém notar na revisão.

## 3. Regras de negócio que rodam de verdade

Essa é a parte que mais mudou o meu jeito de trabalhar.

Também costumo transformar regra de negócio em skill, e isso tem me ajudado bastante. O agente passa a consultar a regra a cada mudança, e eu paro de repetir o básico. Mas uma skill de texto só descreve como o sistema deveria se comportar. Mesmo com ela, tanto eu quanto a IA ainda podemos errar.

Quem define a regra sou eu. Quando peço para a IA inventar as regras, ela costuma trazer as óbvias, que passam sempre e não verificam nada.

Com user stories acontece o mesmo. A IA ajuda a lembrar de algumas, mas muitas das que ela cria sozinha são genéricas e serviriam para qualquer sistema. Funciona melhor quando eu defino o que importa e peço para ela trabalhar em cima disso.

Para as regras mais críticas, eu uso a verificação formal do pstack. Ela funciona assim:

1. Eu escolho a promessa mais crítica do repositório, aquela em que um furo machuca quem usa e os testes dificilmente chegam.
2. A IA descreve essa promessa num modelo. Por padrão, o modelo é escrito em [TLA+](https://lamport.azurewebsites.net/tla/tla.html), uma linguagem para descrever como um sistema se comporta. Quem roda é o [TLC](https://lamport.azurewebsites.net/tla/tools.html), que testa todas as ordens possíveis de eventos dentro dos limites do modelo.
3. Ela quebra o modelo de propósito, para provar que a checagem consegue falhar. Uma checagem que nunca falhou não prova nada.
4. No fim, salva tudo como uma skill local do projeto, com os arquivos e funções que ela cobre e o commit em que foi sincronizada.

O commit salvo junto com a skill serve para o próximo agente. Se o código coberto mudou desde então, ele sabe que precisa verificar de novo:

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
  corrige ==> modelo
```

No meu editor de diagramas, o autosave tem uma skill dessas, a `verify-autosave`. Ela checa dez regras. Estas são quatro delas:

- `AtMostOneSave`: nunca existem dois saves em voo ao mesmo tempo.
- `IdleMeansFullySaved`: se o estado voltou para `idle`, o rascunho local bate com o que foi gravado.
- `RetryOnlyIfRetryable`: o retry automático só dispara em erro recuperável de rede ou de servidor.
- `ConflictStays`: depois de um conflito entre abas, nada dispara outro save por cima.

O TLC percorre os 255 estados do modelo em cerca de um segundo, então dá para rodar a cada mudança. A skill também traz uma tabela com a quebra que derruba cada regra. Para `AtMostOneSave`, por exemplo, basta deixar uma edição feita durante o save armar outro timer.

O modelo tem limites, e a skill lista cada um. Ele cobre uma aba só, não conhece os tempos reais do debounce e do retry, e não executa o TypeScript. Os tempos ficam com os testes unitários.

### O bug que apareceu no rename

O log do TLC é difícil de ler, então eu rodo o `statechart` por cima. Ele traduz os estados para as palavras do domínio. Quando tudo passa, desenha o diagrama de estados em Mermaid. Quando uma regra quebra, mostra o caminho mais curto até o bug.

Foi assim que achei o bug do começo do post. A tela disparava um `PUT` por rename, sem esperar o anterior terminar. O servidor não guardava versão, então valia o último pedido gravado:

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

Agora cada diagrama tem no máximo um `PUT` em voo. Um rename novo atualiza a lista na hora e fica na fila até o `PUT` atual terminar. A fila guarda só o título mais recente: se você digita "A", "B" e "C" em sequência, saem o "A" e o "C". Se o último pedido falha, a lista volta para o último título que o servidor confirmou e mostra um aviso.

## 4. Testes que tentam quebrar a tela

Nem tudo precisa de verificação formal. No resto do sistema, boa parte da cobertura vem de testes E2E com [Playwright](https://playwright.dev/), que usam o sistema de ponta a ponta. Teste unitário eu escrevo pouco, só onde faz sentido isolar lógica pura.

No front, a gente costuma testar na própria tela, num tamanho fixo, e achar que está tudo certo. Para pegar o que escapa daí, eu uso **testes de propriedade**, com Playwright e `fast-check`. Eu escrevo uma regra que sempre vale, e o teste sorteia combinações tentando quebrar essa regra. A documentação do `fast-check` tem uma [boa&nbsp;introdução](https://fast-check.dev/docs/introduction/what-is-property-based-testing/).

Aqui no blog, dois deles são:

- **Layout:** abre páginas em larguras sorteadas entre 320px e 1920px. Nenhum texto pode sair da margem nem cobrir outro.
- **Tema:** sorteia sequências de trocar o tema, recarregar, voltar e navegar. O tema escolhido não pode se perder, e o texto tem que continuar legível.

No de layout, o sorteio da tela fica assim:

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

Quando o teste acha uma combinação que quebra, como um menu escapando da tela em 320px, eu salvo como caso fixo. A partir daí ela roda sempre.

## 5. Revisão que roda a aplicação

Depois que o Claude Code abre o PR, outra IA revisa. Ultimamente tenho gostado de usar o **Grok Bot**, também com o pstack. Ele tem um computador próprio, então não fica só lendo o diff e dando palpite de estilo: **ele roda o projeto e executa os testes durante a revisão**.

No projeto sobre Kubernetes, isso já pegou bugs bem reais:

- **URL inválida aceita:** a API respondia `201` para `https://example.com:99999/path`, uma porta que não existe.
- **Link que já nascia vencido:** a expiração passava na criação, mas o arredondamento para microssegundos deixava ela no passado, e o link respondia `410`.
- **Link duplicado:** dois submits rápidos no formulário criavam dois links. O bot reproduziu o problema num teste com Vitest.

Quando um problema se repete, a lição vira regra de build ou teste automático, e ninguém precisa lembrar dela. É a seta que volta no primeiro diagrama. No pstack, esse princípio se chama `encode-lessons-in-structure`, e é um dos de que mais gosto.

## Quando vale a pena

Nem todo projeto precisa disso tudo. Num projeto pequeno, numa ferramenta só minha ou num script descartável, não levanto glossário, regra de arquitetura nem TLA+. Os modelos atuais já se viram muito bem sozinhos: peço, confiro o resultado e sigo.

Vou ligando as camadas conforme um bug em produção fica mais caro e mais gente depende do projeto. O investimento se paga em regra de negócio crítica, em concorrência e em sistema em que a IA mexe todo dia.

## Por onde começar

No fundo, o que eu fiz em cada etapa foi dizer para a IA o que ela **não pode fazer**. Na minha opinião, isso é mais importante do que dizer o que ela tem que fazer.

Se for começar por uma coisa só, pegue o erro que a IA mais repete no seu projeto e transforme em erro de build. Ainda estou refinando o resto do processo, mas foi isso que tirou o meu medo do que vai para a `main`.

## Quem fez as skills

- **Matt Pocock** criou as [skills](https://github.com/mattpocock/skills) que uso na etapa de desenho. Perfis: [GitHub](https://github.com/mattpocock), [X](https://x.com/mattpocockuk) e [AI&nbsp;Hero](https://www.aihero.dev/).
- **Lauren Tan**, que assina como poteto, criou o [pstack](https://github.com/cursor/plugins/tree/main/pstack). Perfis: [GitHub](https://github.com/poteto) e [X](https://x.com/poteto).
