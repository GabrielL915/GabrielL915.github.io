---
title: "Começando com Kubernetes"
pubDate: 2026-12-29
category: kubernetes
description: "As decisões que tomei pra começar o k8s-gitops-lab: a arquitetura, o encurtador de links, o cluster local, as imagens e o CI."
---

Estou montando um repositório no GitHub pra meus estudos em Kubernetes, o [k8s&#8209;gitops&#8209;lab](https://github.com/GabrielL915/k8s-gitops-lab). Nele tem um encurtador de links feito com React, Spring Boot e Postgres, e um cluster Kubernetes local pra rodar a aplicação. Meu objetivo é estudar Kubernetes, GitOps e observabilidade: como publicar a aplicação com Argo CD, fazer ela escalar e monitorar com Prometheus e Grafana.

Eu não tava esperando isso, mas decidi fazer build in public. Vou começar com esse post explicando as decisões que tomei pra criar o projeto.

## A arquitetura

Decidi fazer uma aplicação só, em vez de vários microsserviços. Localmente ela fica assim:

```mermaid
flowchart TD
  accTitle: Arquitetura da aplicação no fim da fase 1
  accDescr: O navegador acessa o Vite na porta 5173. O Vite serve o front React e encaminha as chamadas de /api e /r para a API em Spring Boot, que usa o Postgres. As imagens do front e da API ficavam publicadas no GHCR.
  browser(["Navegador"])
  vite["Vite, porta 5173"]
  front["Front React<br/>formulário e lista de links"]
  api["API Spring Boot<br/>Java 21, porta 8081"]
  db[("Postgres 18<br/>links e cliques")]
  browser ==>|"mesma origem"| vite
  vite -->|"demais caminhos"| front
  vite ==>|"/api e /r"| api
  api -->|"SQL"| db
```

No Kubernetes, o ingress faz o papel do Vite e encaminha `/api` e `/r` pra API. O nginx do front só entrega os arquivos estáticos. Como o front e os links curtos ficam no mesmo domínio, coloquei os links em `/r/{código}` pra um não bater com o caminho do outro.

Separei `staging` e `prod` em dois namespaces do mesmo cluster, cada um com seu próprio Postgres. A ideia é que o deploy em staging seja automático e que prod só mude por PR.

## Por que um encurtador de URL

Escolhi fazer um encurtador de URL simples de propósito, pra conseguir focar no Kubernetes. Mas encurtadores de URL de verdade não são tão simples assim. Num serviço desses, em geral a gente cria um link uma vez e muita gente pode abrir esse link depois, então tem muito mais leitura do que escrita, e cada redirecionamento precisa ser rápido.

O serviço também precisa gerar códigos curtos sem repetir, mesmo com várias instâncias criando links ao mesmo tempo. Pra não ir no banco a cada acesso, dá pra guardar os links no Redis ou deixar uma CDN responder, mas aí fica mais complicado contar os cliques e parar de redirecionar quando o link expirar. Se uma CDN responde sozinha, a API nem fica sabendo do clique. E nos dois casos o cache precisa descartar o link na hora certa, senão continua redirecionando depois que ele expirou. Tem ainda o problema de abuso, porque quem abre um link curto não vê pra onde ele leva e pode cair num site de phishing. E se quiser mostrar estatísticas por dia, por origem ou por país, precisa guardar os dados de cada clique.

Minha versão fica no básico: cria o link, com uma data de expiração opcional, lista os links e redireciona contando os cliques. Tudo fica direto no Postgres, sem cache. Pra cada link, a API sorteia um código de sete caracteres entre letras e números, e dois links podem acabar com o mesmo código. Por isso gravo com `insert ... on conflict (code) do nothing`. No Postgres, um erro de código duplicado invalida a transação inteira. Com `do nothing`, ele só não grava nada, e a API tenta outro código na mesma transação, até cinco vezes.

Esse é o caminho quando alguém abre um link curto:

```mermaid
flowchart TD
  accTitle: Abrindo um link curto
  accDescr: A API procura o link no Postgres. Se não existir, responde 404. Se tiver expirado, responde 410. Caso contrário, soma o clique e responde 302.
  start(["GET /r/código"]) --> find{"Link existe?"}
  find -->|"não"| nf["404 Not Found"]
  find -->|"sim"| exp{"Expirou?"}
  exp -->|"sim"| gone["410 Gone"]
  exp ==>|"não"| inc["Soma um clique no Postgres"]
  inc ==> ok["302 com Cache-Control: no-store"]
```

Uso `302` com `Cache-Control: no-store`, assim o navegador não guarda o destino e todo acesso passa pela API.

Quem soma o clique é o próprio Postgres, com `click_count = click_count + 1`. Se a API lesse o valor, somasse 1 na memória e salvasse, dois acessos ao mesmo tempo poderiam ler 10 e os dois salvarem 11, perdendo um clique. E usar `synchronized` no Java não resolveria isso, porque quando tem mais de uma réplica da API, cada uma tem seu próprio lock.

No começo, a lista de links usava número de página e mostrava os mais novos primeiro. Se alguém criasse um link entre a leitura de uma página e a da seguinte, os links desciam uma posição e a página seguinte repetia o último link que a pessoa já tinha visto. Troquei pra paginação por cursor. A API devolve até 20 links e o `id` do último, e a próxima página pega só os links com `id` menor que esse. Assim, criar um link novo não muda o que vem nas próximas páginas.

Deixei de fora o login e a proteção contra abuso. A API não verifica se o site de destino é phishing, nem limita quantos links alguém pode criar. De estatística, só guardo o total de cliques de cada link. Se sobrar tempo, posso usar Kafka pra mandar um evento a cada clique.

## O cluster local

Escolhi o [k3d](https://k3d.io) pro cluster porque ele roda k3s dentro de contêineres Docker, não custa nada e dá pra apagar e recriar fácil. Ele já vem com Traefik pra ingress e metrics-server pras métricas. Essa é a configuração em `cluster/k3d.yaml`:

```yaml
apiVersion: k3d.io/v1alpha5
kind: Simple
metadata:
  name: lab
servers: 1
agents: 2
image: rancher/k3s:v1.35.5-k3s1
ports:
  # http://localhost:8080 -> Traefik (ingress do cluster)
  - port: 127.0.0.1:8080:80
    nodeFilters:
      - loadbalancer
```

Se tiver que rodar no WSL2, precisa deixar um terminal do Ubuntu aberto, senão o Windows desliga o WSL em poucos segundos e o cluster cai junto.

## Imagens e publicação

Os contêineres não rodam como root, e tirei todas as capabilities do Linux, que são os privilégios extras de um processo. O sistema de arquivos também é somente leitura, e o contêiner só consegue gravar no `/tmp`. Rodo o teste de cada imagem com essas mesmas restrições. Esse é o comando que inicia a API:

```dockerfile
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75.0", "-XX:+ExitOnOutOfMemoryError", "-jar", "app.jar"]
```

O heap pode usar até 75% da memória do contêiner, e o resto fica pro que a JVM usa fora dele. Se der `OutOfMemoryError`, o processo encerra em vez de continuar rodando num estado ruim.

No GitHub Actions, a publicação da imagem segue este fluxo:

```mermaid
flowchart TD
  accTitle: Fluxo do CI para backend e frontend
  accDescr: Um pull request ou um push na main que altera um componente dispara os testes e as regras dele. Se tudo passar, o CI analisa o Dockerfile, constrói e testa a imagem. A imagem só é publicada no GHCR após um push na main.
  start(["PR ou push na main"]) -->|"altera o componente"| verify["Testes e regras do componente<br/>./mvnw verify ou pnpm verify"]
  verify ==>|"tudo passou"| build["Hadolint e build da imagem<br/>tag com o SHA do commit"]
  build --> test["Teste do contêiner<br/>não root e disco só de leitura"]
  test --> event{"Push na main?"}
  event ==>|"sim"| ghcr[("GHCR<br/>publica a imagem testada")]
  event -->|"não, é PR"| done(["Imagem não é publicada"])
```

A tag é o SHA completo do commit, sem `latest`, porque olhando a tag dá pra saber exatamente qual código tá rodando.

## O que vem depois

Agora a aplicação já tá no cluster local, em `staging` e `prod`. No próximo post vou mostrar a configuração dela no Kubernetes e o que acontece quando desligo o banco em staging.
