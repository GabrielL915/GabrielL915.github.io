---
title: "Colocando o encurtador no Kubernetes"
pubDate: 2026-12-30
category: kubernetes
description: "As decisões que tomei pra colocar o encurtador de links no Kubernetes: o caminho dos pedidos, os dois ambientes, o Postgres, as verificações da API e o autoscaling."
---

No [primeiro&nbsp;post](/posts/comecando-com-kubernetes/), contei como comecei o [k8s&#8209;gitops&#8209;lab](https://github.com/GabrielL915/k8s-gitops-lab): o cluster local, as imagens e o CI. No fim dele, o encurtador já tava rodando no k3d, em `staging` e `prod`.

A fase 2 foi colocar o front, a API e o Postgres nesse cluster. Comecei pelo banco, depois coloquei a API e o front, e deixei o autoscaling por último. Aqui vou explicar como configurei tudo.

## Os objetos do Kubernetes

No Kubernetes, os contêineres rodam dentro de pods. Um pod pode ter vários contêineres, mas aqui cada um tem só o front, a API ou o Postgres. O Deployment cria os pods da API e do front usando a imagem e a quantidade que eu defino. Se um pod for apagado, ele cria outro.

Quando um pod é substituído, o novo recebe outro endereço. Por isso cada parte da aplicação tem um Service, com um nome fixo, que distribui os pedidos entre os pods. O Ingress recebe os pedidos do navegador e escolhe o Service pelo caminho da URL.

## O caminho de um pedido

O Ingress faz o que o Vite fazia no primeiro post. Ele manda `/api` e `/r` pro Service `backend` e o resto pro Service `frontend`. Quando alguém abre um link curto, o pedido segue este caminho:

```mermaid
flowchart TD
  accTitle: Caminho de um pedido no Kubernetes
  accDescr: O navegador envia o pedido ao Ingress. O Ingress encaminha /api e /r ao Service backend, que distribui os pedidos entre os pods da API prontos. A API consulta o Postgres. Os demais caminhos vão para o front.
  browser(["Navegador"])
  ingress["Ingress<br/>Traefik"]
  apiService["Service backend<br/>procura a etiqueta backend"]
  front["Front React<br/>demais caminhos"]
  api["Pods da API<br/>Spring Boot, porta 8080"]
  db[("Postgres 18<br/>links e cliques")]
  browser ==> ingress
  ingress ==>|"/api e /r"| apiService
  ingress -->|"/"| front
  apiService ==>|"pods prontos"| api
  api ==>|"SQL"| db
```

O Kubernetes identifica os pods por etiquetas, que têm um nome e um valor. O Deployment coloca a etiqueta `app.kubernetes.io/name: backend` nos pods da API. O Service `backend` procura essa etiqueta no campo `selector`, como mostra este trecho de `k8s/base/backend.yaml`:

```yaml
apiVersion: v1
kind: Service
metadata:
  name: backend
spec:
  selector:
    app.kubernetes.io/name: backend
  ports:
    - name: http
      port: 80
      targetPort: http
```

O Service também confere se o pod tá pronto pra receber pedidos. Essas verificações usam `/actuator`. Como o Ingress só manda `/api` e `/r` pra API, o `/actuator` não fica acessível de fora do cluster.

Quando troco a imagem da API, o Deployment cria o pod novo antes de tirar o antigo. O pod antigo espera cinco segundos antes de encerrar, pra dar tempo de o Ingress parar de mandar pedidos pra ele. Num teste, os pods foram trocados enquanto recebiam pedidos, e as 964 chamadas responderam 200.

## Staging e prod

Cada ambiente fica num namespace, que é uma divisão dentro do cluster. Assim, `staging` e `prod` podem ter um Service chamado `backend` cada um. Os dois namespaces também recusam pods que rodam como root ou pedem permissões extras.

Eu podia copiar os arquivos YAML pra cada ambiente, mas teria que fazer toda mudança comum duas vezes. Usei o Kustomize, que trabalha direto com YAML. O que é igual fica em `k8s/base`. O que muda em cada ambiente fica num overlay dentro de `k8s/overlays`:

```mermaid
flowchart TD
  accTitle: Dois ambientes a partir da mesma configuração
  accDescr: O Kustomize combina k8s/base com o overlay de cada ambiente. Staging recebe um endereço próprio e começa com um pod da API. Prod começa com dois pods da API e dois do front. Cada ambiente tem seu próprio Postgres.
  base["k8s/base<br/>front, API, Postgres, Ingress e autoscaling"]
  so["Overlay de staging<br/>muda o endereço"]
  po["Overlay de prod<br/>mais pods e mínimo durante manutenção"]
  staging["Namespace staging<br/>API com 1 a 3 pods"]
  prod["Namespace prod<br/>API com 2 a 3 pods"]
  sdb[("Postgres de staging<br/>volume e senha próprios")]
  pdb[("Postgres de prod<br/>volume e senha próprios")]
  base --> so
  base --> po
  so ==> staging
  po ==> prod
  staging --> sdb
  prod --> pdb
```

O overlay de `staging` muda o endereço pra `staging.shortlink.localhost`, e `prod` fica em `shortlink.localhost`. Em `prod`, o front tem dois pods e a API começa com dois. Em `staging`, a API começa com um. Cada ambiente define a tag das suas imagens pelo SHA completo do commit. Nessa fase, eu ainda precisava trocar essa tag manualmente.

Pra instalar `staging`, o primeiro comando sorteia a senha do banco e guarda ela só no cluster, fora do Git. O segundo aplica a configuração e o terceiro testa o ambiente:

```bash
k8s/create-secret.sh staging
kubectl apply --kustomize k8s/overlays/staging
k8s/smoke-test.sh staging
```

O `smoke-test.sh` espera tudo subir, cria um link e confere se ele redireciona. O CI não só confere o YAML: ele cria um cluster k3d pra cada ambiente e roda esse teste. Se você abrir `localhost:8080`, vai receber 404. Tá certo assim, porque o Ingress só responde nos endereços dos dois ambientes.

## O Postgres

Cada ambiente tem seu próprio Postgres e sua própria senha. A API conecta em `postgres:5432`, que é o banco do mesmo namespace. Nos testes, uma tabela criada em `staging` não apareceu em `prod`.

Quando um pod é apagado, os dados guardados no contêiner somem. Por isso o Postgres guarda os links e os cliques num volume de 1Gi. Em vez de um Deployment, uso um StatefulSet, que mantém o mesmo nome e conecta o mesmo volume ao pod novo. Nos testes, o pod do Postgres foi apagado e o pod novo voltou com os dados.

Usei um Postgres só por ambiente. Com dois, cada um teria seu próprio disco e os dados ficariam diferentes. O volume fica no disco de um dos contêineres que formam o cluster k3d, chamados de nós. Se esse nó cair, o Postgres espera ele voltar. Não tem backup, e apagar o namespace ou o cluster apaga os dados. Pra um laboratório local, isso basta.

## A aplicação funcionando

Cada endereço abre uma cópia separada do encurtador.

![Criação de um link curto no encurtador e redirecionamento para a página de destino](/images/colocando-o-encurtador-no-kubernetes/app-kubernetes.gif)

_Criando um link curto em `staging` e abrindo o link para chegar à página de destino._

## Quando o banco cai

Sem o Postgres, nenhuma rota da API funciona. A `readinessProbe` verifica a API e o banco a cada cinco segundos. Se der erro, o Service para de mandar pedidos pra aquele pod. A `livenessProbe` verifica se o contêiner precisa ser reiniciado, mas não olha o banco. Reiniciar a API não faria o Postgres voltar.

```mermaid
flowchart TD
  accTitle: Verificações da API com o banco desligado
  accDescr: Com o Postgres desligado, a readinessProbe falha e o Service deixa de enviar pedidos à API. A livenessProbe não verifica o banco, então o contêiner não reinicia. Quando o Postgres volta, a API volta a receber pedidos.
  down(["Postgres desligado"])
  ready["readinessProbe<br/>a cada 5 segundos, verifica o banco"]
  live["livenessProbe<br/>a cada 10 segundos, não verifica o banco"]
  stop["Service para de enviar pedidos"]
  keep["Contêiner da API continua rodando"]
  back{"Postgres voltou?"}
  up(["API recebe pedidos de novo"])
  down ==> ready
  down --> live
  ready ==>|"falha"| stop
  live -->|"continua passando"| keep
  stop --> back
  back ==>|"sim"| up
```

A `startupProbe` espera o Spring Boot iniciar antes de liberar as outras duas verificações. Ela tenta a cada dois segundos, até 60 vezes, então dá uns dois minutos. No teste, o banco ficou desligado por 60 segundos e a API não reiniciou. Quando o banco voltou, a API voltou a funcionar em 9 segundos.

## A API com mais carga

O HorizontalPodAutoscaler cria mais pods quando a média de CPU passa de 70% do que cada pod pede. Cada pod da API pede `250m` de CPU, ou seja, um quarto de uma CPU, e 512Mi de memória. Ele não pode usar mais que 512Mi de memória. Já a CPU não tem limite, então a API pode usar a que sobrar pra iniciar mais rápido.

Limitei a API a três pods por causa da memória da máquina local. Cada pod também abre até 10 conexões com o banco, e o Postgres aceita 100. No teste com 150 segundos de carga em `staging`, a API foi de um pra três pods. Todas as 2.629 chamadas responderam 200, mas a CPU continuou acima de 70% mesmo com três pods. Quando a carga acabou, a API voltou pra um pod.

![Terminal com o HPA criando pods da API sob carga](/images/colocando-o-encurtador-no-kubernetes/autoscaling-kubernetes.gif)

_A API de `staging` passando de 1 para 3 pods sob carga. O vídeo do terminal está acelerado em 5 vezes._

Os pods novos levam cerca de um minuto pra aparecer. Depois que a carga acaba, o Kubernetes espera uns cinco minutos pra tirar pods, assim a quantidade não fica subindo e descendo toda hora.

Em `prod`, coloquei também uma regra pra manter pelo menos um pod da API e um do front quando um nó é esvaziado pra manutenção. Num teste em `prod`, o Kubernetes recusou tirar o segundo pod da API. Essa regra não ajuda se o nó cair de repente. Ainda não testei essa queda nem a carga em `prod`.

## O que vem depois

Agora o encurtador tá no cluster local, com um Postgres pra cada ambiente, e a API cria mais pods quando recebe mais carga. No próximo post vou mostrar o Argo CD, que compara o cluster com o Git e corrige automaticamente qualquer diferença entre os dois. Também vou trocar o script da senha por Sealed Secrets e fazer o CI atualizar a imagem de `staging`.
