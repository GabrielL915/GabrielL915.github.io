---
title: Node e Java por dentro
pubDate: 2026-12-29
description: Como o event loop do Node e as threads do Java lidam com a espera por I/O, e o que muda no Java antes e depois das virtual threads.
category: java
---

Eu só queria escrever sobre o event loop do Node, mas tava estudando Java na mesma época, então o Java veio junto. Nos dois casos, quero mostrar o que acontece quando chegam 3 requisições ao mesmo tempo e cada uma fica uns 100 ms esperando o banco.

## Node e o event loop

### Como a V8 executa o JavaScript

O Node executa JavaScript na V8. Ela começa interpretando o código e, quando uma função roda muitas vezes, compila essa função pra código de máquina. O JavaScript não declara tipos nas variáveis, então a V8 olha os tipos que foram usados até ali e assume que vão continuar os mesmos. Se uma operação só recebeu números, ela gera um código otimizado pra números. Quando chega outro tipo, a V8 descarta esse código e volta pra um menos otimizado, o que se chama desotimização, ou deopt.

### Uma thread só atendendo várias requisições

O JavaScript roda numa thread só. Mesmo assim, o Node atende várias requisições ao mesmo tempo, porque essa thread não fica parada esperando o banco, a rede ou o disco. Quem acompanha essas operações de I/O é a libuv, uma biblioteca em C. Pra conexões de rede, ela usa o I/O assíncrono do sistema operacional. Já leitura de arquivos, `dns.lookup` e algumas operações de criptografia vão pro thread pool da própria libuv, que tem 4 threads por padrão.

```mermaid
flowchart LR
  req(["Requisições HTTP"]) --> js["Thread do JavaScript<br/>V8 + event loop"]
  js -->|"rede: banco, APIs"| os["I/O assíncrono do SO<br/>epoll, kqueue, IOCP"]
  js -->|"arquivo, dns.lookup, crypto"| pool["Thread pool da libuv<br/>4 threads por padrão"]
  os -->|"terminou"| fila["Filas de callbacks"]
  pool -->|"terminou"| fila
  fila --> js
```

Quando uma conexão de rede responde ou o thread pool termina um trabalho, o callback dessa operação fica esperando a vez na thread do JavaScript.

### A ordem de execução

O Node sempre executa o código síncrono primeiro, até terminar. Enquanto esse código tá rodando, ele não para no meio pra executar um callback. Uma função `async` também roda de forma síncrona até chegar no primeiro `await`.

Quando o código síncrono termina, o Node executa as microtasks até esvaziar as filas, incluindo as microtasks que outras microtasks criarem. Primeiro vai a fila do `process.nextTick`, que o Node executa antes das outras. Depois vêm as microtasks das Promises, como `.then`, a continuação de um `await` e o `queueMicrotask`.

Só então o event loop pega uma macrotask, que pode ser um timer, um callback de I/O ou um `setImmediate`. "Macrotask" é o nome informal que a gente costuma usar pra essas tarefas. Assim que o callback dessa macrotask termina, o Node esvazia de novo todas as microtasks e pega a próxima macrotask. Ele percorre as fases das macrotasks sempre na ordem mostrada abaixo:

```mermaid
flowchart TD
  accTitle: Ordem de execução do código no Node
  accDescr: O código síncrono inicial roda até o fim. O Node esvazia process.nextTick e as microtasks das Promises, executa uma macrotask do event loop e volta às microtasks antes da próxima macrotask. As fases do event loop são timers, pending callbacks, poll, check e close callbacks.
  sync(["Código síncrono inicial<br/>roda até terminar"]) --> micro["Microtasks<br/>1. process.nextTick<br/>2. Promises e queueMicrotask"]
  micro ==> macro["Macrotask<br/>um callback do event loop"]
  macro ==>|"terminou o callback"| micro
  macro -.-> fases["Fases das macrotasks, em ordem<br/>1. timers: setTimeout, setInterval<br/>2. pending callbacks: erros de I/O<br/>3. poll: callbacks de I/O<br/>4. check: setImmediate<br/>5. close callbacks"]
```

Dá pra ver essa ordem salvando este código como `ordem.cjs` e rodando `node ordem.cjs`:

```javascript
console.log('1. início')

setTimeout(() => {
  console.log('5. setTimeout')
  Promise.resolve().then(() => console.log('6. Promise dentro do timer'))
}, 0)

Promise.resolve().then(() => {
  console.log('4. Promise')
})

process.nextTick(() => {
  console.log('3. nextTick')
})

console.log('2. fim do síncrono')
```

A saída é esta:

```text
1. início
2. fim do síncrono
3. nextTick
4. Promise
5. setTimeout
6. Promise dentro do timer
```

Mesmo que o `setTimeout` tenha sido registrado primeiro e com zero milissegundos, ele roda depois do `nextTick` e da primeira Promise. E a Promise criada dentro do timer roda logo depois dele, antes de qualquer outra macrotask. Usei um arquivo CommonJS porque, no começo de um módulo ESM, a ordem entre `process.nextTick` e as Promises muda, e as Promises podem rodar primeiro.

### O que acontece no `await`

```javascript
app.get('/pedidos/:id', async (req, res) => {
  // A função pausa aqui e a thread fica livre para outras requisições.
  const pedido = await banco.buscarPedido(req.params.id)
  // Esta linha só roda quando o banco responde, como microtask.
  res.json(pedido)
})
```

```mermaid
sequenceDiagram
  participant R as Requisições
  participant J as Thread do JavaScript
  participant L as libuv / SO
  participant B as Banco
  R->>J: Requisição 1
  J->>L: Dispara a consulta e pausa no await
  Note over J: Thread livre para outras requisições
  R->>J: Requisição 2
  J->>L: Dispara a consulta e pausa no await
  L->>B: Executa as consultas
  B-->>L: Resultados
  L-->>J: Continuações vão para a fila de microtasks
  J->>J: Event loop retoma cada função depois do await
```

Quando a função chega no `await`, ela dispara a consulta e pausa, e a thread pode começar a atender outra requisição. Quando o banco responde, o resto da função vai pra fila de microtasks e roda quando chegar a vez dela. Com as 3 requisições do exemplo, a mesma thread começa as três consultas uma atrás da outra, sem esperar os 100 ms do banco entre elas.

### Quando o trabalho é de CPU

O problema aparece quando o código usa muita CPU, como ao processar uma imagem ou rodar um laço enorme. Enquanto a thread tá fazendo essa conta, ela não atende nenhuma outra requisição, e colocar o código numa função `async` não muda isso. Nesse caso, posso mandar o trabalho pra outra thread com `worker_threads`, ou subir vários processos com `cluster`, cada um com seu event loop.

## Java

Beleza, terminamos com o Node. Agora vem o Java.

### Do bytecode ao código de máquina

Antes de rodar o programa, o `javac` compila o Java pra bytecode. A JVM começa interpretando esse bytecode, igual a V8 faz no começo com o JavaScript.

```mermaid
flowchart LR
  src["Pedido.java<br/>código fonte"] -->|"javac"| cls["Pedido.class<br/>bytecode"]
  cls -->|"carrega e verifica"| jvm["JVM"]
  subgraph exec["Execução dentro da JVM"]
    interp["Interpretador<br/>executa o bytecode"] -->|"método fica quente"| jit["JIT<br/>C1 compila rápido, C2 otimiza"]
    jit --> nat["Código de máquina"]
  end
  jvm --> interp
```

Enquanto o programa roda, o HotSpot, que é a JVM padrão, conta quantas vezes cada método e cada laço são executados. Quando um trecho passa de um limite, vale a pena compilar ele pra código de máquina. O JIT faz isso com o programa ainda rodando.

Primeiro entra o C1, que compila rápido. Se o trecho continuar sendo muito usado, o C2 compila de novo usando o que a JVM observou durante a execução. Por exemplo, ele pode copiar o corpo de um método pequeno pro lugar da chamada e economizar a chamada. Isso se chama inlining.

No Java, o `javac` confere os tipos antes de gerar o bytecode, e a V8 descobre os tipos enquanto executa o JavaScript. Como a JVM só precisa entender o formato `.class`, ela também roda outras linguagens que compilam pra esse formato, como Kotlin.

### Antes das virtual threads

O Spring MVC geralmente vem com o Tomcat, que por padrão atende até 200 requisições ao mesmo tempo. Quando chega uma requisição, o Tomcat pega uma thread livre do pool e entrega a requisição pra ela. Essa thread passa pelos filtros, pelo controller e pelo repository, e só volta pro pool depois da resposta.

```java
@GetMapping("/pedidos/{id}")
public Pedido buscar(@PathVariable Long id) {
    // A thread desta requisição fica parada aqui até o banco responder.
    Pedido pedido = repository.findById(id).orElseThrow();
    // A thread continua nesta linha, e o código é lido de cima para baixo.
    return pedido;
}
```

```mermaid
sequenceDiagram
  participant R as Requisições
  participant A as Thread de plataforma A
  participant C as Thread de plataforma B
  participant B as Banco
  R->>A: Requisição 1
  A->>B: Consulta JDBC (bloqueante)
  Note over A: A fica bloqueada, ocupando uma thread do SO<br/>e cerca de 1 MB de pilha
  R->>C: Requisição 2
  C->>B: Consulta JDBC (bloqueante)
  Note over C: B também bloqueia na sua própria thread
  B-->>A: Resultado
  A->>R: Resposta 1
  B-->>C: Resultado
  C->>R: Resposta 2
```

Essas são threads de plataforma. O sistema operacional agenda cada uma delas, e cada uma costuma ter uma pilha de cerca de 1 MB. Enquanto espera o banco, a thread não usa CPU, mas continua ocupada. No Node, o `await` pausa só a função, e a mesma thread pode atender outra requisição.

Se todas as 200 threads do Tomcat estiverem esperando um banco lento, as próximas requisições ficam numa fila.

### `CompletableFuture`

Uma saída era mudar a forma de esperar o resultado. A interface `Future`, que existe desde o Java 5, representa um resultado que ainda vai chegar. Mas, pra pegar esse resultado, eu precisava chamar `get()`, que bloqueia a thread até ele ficar pronto. O `CompletableFuture`, lançado no Java 8, permite registrar o que fazer quando o resultado chegar, parecido com uma Promise no JavaScript.

Por exemplo, dá pra buscar o valor de um pedido e o frete ao mesmo tempo. Este arquivo `Futuros.java` roda com `java Futuros.java`:

```java
import java.util.concurrent.CompletableFuture;

public class Futuros {
    static int consultar(int resultado) {
        try {
            Thread.sleep(100); // simula uma consulta ao banco
            return resultado;
        } catch (InterruptedException e) {
            throw new RuntimeException(e);
        }
    }

    public static void main(String[] args) {
        long inicio = System.nanoTime();

        var pedido = CompletableFuture.supplyAsync(() -> consultar(150));
        var frete = CompletableFuture.supplyAsync(() -> consultar(20));

        var total = pedido
            .thenCombine(frete, Integer::sum)
            .exceptionally(erro -> 0);

        System.out.println("Total: " + total.join());
        long tempo = (System.nanoTime() - inicio) / 1_000_000;
        System.out.println("Tempo: " + tempo + " ms");
    }
}
```

Numa execução, a saída foi esta:

```text
Total: 170
Tempo: 103 ms
```

Cada `supplyAsync` manda sua tarefa pra outra thread e volta na hora. Como nenhuma das duas chamadas espera a outra, as consultas de 100 ms acontecem ao mesmo tempo. Por padrão, essas tarefas usam o `ForkJoinPool.commonPool()`, mas dá pra passar outro executor como segundo argumento.

No exemplo, o `thenCombine` espera os dois resultados e junta eles numa função. Se eu precisasse combinar mais de duas tarefas, usaria `CompletableFuture.allOf`, que é parecido com `Promise.all`. O `allOf` termina sem devolver os valores, então depois eu pego o resultado de cada `CompletableFuture`.

Outros métodos deixam encadear mais etapas:

- `thenApply` transforma o resultado, igual a um `then` que devolve um valor. Por exemplo, pegar o total de um pedido.
- `thenCompose` chama outra operação assíncrona que depende desse resultado, igual a um `then` que devolve outra Promise. Por exemplo, buscar o pedido e depois buscar o cliente dele.
- `thenAccept` usa o resultado sem devolver nada, como imprimir no console.
- `exceptionally` recupera de um erro e define outro valor, parecido com o `catch`. No exemplo, se alguma consulta falhar, o total fica zero. Numa aplicação real, devolver zero assim esconderia uma falha no banco.

Se a etapa for registrada depois que o `CompletableFuture` já terminou, ela pode rodar na própria thread que registrou. Pra forçar que uma etapa rode de forma assíncrona, existem as versões com `Async` no nome, como `thenApplyAsync`.

Na última parte, o `main` chama `join()`, que bloqueia até o resultado ficar pronto. No fim do programa isso faz sentido, porque preciso do valor pra imprimir. Se eu chamasse `pedido.join()` antes de iniciar a consulta do frete, as duas consultas rodariam uma depois da outra, levando uns 200 ms. O `join()` funciona como o `get()`, mas lança exceções não verificadas.

Mesmo em paralelo, uma consulta JDBC continua bloqueando a thread de plataforma que executa ela. O `CompletableFuture` só passa a espera da thread da requisição pra outra thread.

No Spring, dá pra fazer algo parecido anotando um método com `@Async`, e o Spring executa esse método num executor dele:

```java
@Async
public CompletableFuture<Void> enviarEmailConfirmacao(Pedido pedido) {
    emailService.enviar(pedido.getEmail());
    return CompletableFuture.completedFuture(null);
}
```

### Spring WebFlux

Pra nenhuma thread precisar ficar esperando o banco, o Spring também tem o WebFlux, desde o Spring 5. Ele é a pilha reativa do Spring e, no Spring Boot, usa o Netty como servidor padrão. O Netty tem poucos event loops, normalmente um por núcleo de CPU, e cada um cuida de várias conexões. É a arquitetura do Java que mais se parece com o Node.

O WebFlux usa o Project Reactor pra representar resultados assíncronos. Um `Mono<T>` emite zero ou um valor, e um `Flux<T>` pode emitir vários valores ao longo do tempo. Ambos também avisam quando terminam ou quando dá erro.

Com repositórios do Spring Data R2DBC, o endpoint do pedido pode buscar o pedido e depois o cliente:

```java
@GetMapping("/pedidos/{id}")
public Mono<Resumo> buscar(@PathVariable Long id) {
    return pedidos.findById(id)
        .flatMap(pedido -> clientes.findById(pedido.clienteId())
            .map(cliente -> new Resumo(pedido.id(), cliente.nome())));
}
```

Aqui, `pedidos` e `clientes` estendem `ReactiveCrudRepository`. O `flatMap` recebe o pedido e devolve outro `Mono`, que é a consulta do cliente. Ele faz o papel do `thenCompose`. Já o `map` transforma um valor sem fazer outra operação assíncrona, como o `thenApply`. Se o endpoint fosse uma lista de pedidos, daria pra devolver um `Flux<Pedido>` usando `pedidos.findAll()`.

Chamar esse método só monta a sequência de operações. Nada consulta o banco até alguém fazer subscribe no `Mono`. Quando o controller devolve o `Mono`, quem faz isso é o próprio WebFlux.

```mermaid
flowchart TD
  accTitle: Caminho de uma requisição no WebFlux
  accDescr: O Netty recebe a requisição e o controller monta um Mono. O WebFlux assina o Mono, e o R2DBC envia a consulta do pedido. Enquanto o banco responde, o event loop fica livre. Depois vêm os dados do cliente pelo flatMap, o map monta o resumo e o WebFlux envia a resposta.
  req(["Netty recebe a requisição"]) --> ctrl["Controller monta e devolve o Mono<br/>nenhuma consulta roda ainda"]
  ctrl --> sub["WebFlux faz subscribe<br/>R2DBC envia a consulta do pedido"]
  sub --> free["Banco responde"]
  sub -.->|"enquanto isso"| other["Event loop atende<br/>outras conexões"]
  free --> flat["flatMap busca o cliente<br/>com outra consulta R2DBC"]
  flat --> mapn["map monta o resumo"]
  mapn --> out(["WebFlux envia a resposta HTTP"])
```

Quando o Netty recebe a requisição, o WebFlux chama o controller. O controller devolve o `Mono`, e o WebFlux assina ele. Aí o R2DBC envia a primeira consulta e libera a thread do event loop, que pode atender outras conexões durante os 100 ms do banco.

Quando o pedido chega, o Reactor continua a cadeia e o `flatMap` dispara a segunda consulta. Com os dados do cliente, o `map` cria o resumo, e o WebFlux escreve a resposta pro cliente. A resposta pode continuar numa thread diferente da que começou a requisição, porque nenhuma thread ficou reservada pra ela.

Pra isso funcionar, tudo que a cadeia chama precisa ser não bloqueante. Se dentro do `flatMap` eu usar JDBC ou chamar `block()` num `Mono`, a thread do event loop fica parada esperando. Como são poucas threads, isso atrasa todas as outras conexões daquele event loop, igual ao que acontece quando a thread do Node bloqueia. Se não tiver como evitar uma chamada bloqueante, dá pra mandar ela pra outro scheduler com `publishOn` ou `subscribeOn` usando `Schedulers.boundedElastic()`.

O custo do WebFlux é aprender Reactor e escrever o código como uma cadeia de operadores. Fica mais difícil depurar, porque o stack trace pode não mostrar o caminho todo desde a requisição, e o repositório, o service e o controller precisam usar `Mono` e `Flux`. Mesmo com virtual threads, o WebFlux continua útil pra streaming, como enviar eventos pro navegador com Server-Sent Events. O Reactor também tem backpressure, que permite controlar a velocidade em que o consumidor recebe os dados pra não acumular mais do que ele consegue processar.

### Com virtual threads

As virtual threads viraram recurso definitivo no Java 21. Quem decide quando cada uma roda é a JVM, e várias delas dividem poucas threads de plataforma, chamadas carriers. Normalmente tem uma carrier pra cada núcleo de CPU.

Com virtual threads, o Tomcat atende a requisição assim:

- O Tomcat cria uma virtual thread pra requisição, e a JVM monta ela numa carrier livre.
- Quando a virtual thread faz a consulta JDBC, a JVM suspende ela e guarda a pilha no heap. Isso é o unmount.
- A carrier fica livre e executa outra virtual thread enquanto o banco responde.
- Quando a resposta chega, a primeira virtual thread volta pra fila das que podem rodar. A JVM monta ela numa carrier, que pode ser outra, e ela continua da linha seguinte.

```mermaid
sequenceDiagram
  participant V1 as Virtual thread 1
  participant C as Carrier (thread do SO)
  participant V2 as Virtual thread 2
  participant B as Banco
  V1->>C: mount: V1 roda sobre a carrier
  V1->>B: Consulta JDBC (bloqueante)
  Note over V1: unmount: a JVM guarda a pilha de V1<br/>no heap e libera a carrier
  C->>V2: mount: a carrier passa a executar V2
  B-->>V1: Resultado
  Note over V1: V1 volta para a fila de prontas
  V1->>C: mount: V1 continua na linha seguinte
```

No Node, a gente marca essa pausa com `await`. No Java, a JVM faz a pausa por conta própria, então o código continua de cima pra baixo:

```java
Thread.startVirtualThread(() -> {
    Pedido pedido = repository.findById(1L).orElseThrow();
    System.out.println(pedido);
});
```

A pilha da virtual thread cresce e diminui conforme a necessidade, por isso dá pra criar milhões delas. Dá pra comparar os dois modelos salvando este código como `Threads.java` e rodando `java Threads.java` no Java 21 ou mais novo:

```java
import java.util.concurrent.*;

public class Threads {
    static long executar(ExecutorService executor) throws Exception {
        long inicio = System.nanoTime();
        try (executor) {
            for (int i = 0; i < 3; i++) {
                executor.submit(() -> {
                    try {
                        Thread.sleep(100); // simula a espera pelo banco
                    } catch (InterruptedException e) {
                        Thread.currentThread().interrupt();
                    }
                });
            }
        } // espera as três tarefas terminarem
        return (System.nanoTime() - inicio) / 1_000_000;
    }

    public static void main(String[] args) throws Exception {
        long fixas = executar(Executors.newFixedThreadPool(2));
        long virtuais = executar(Executors.newVirtualThreadPerTaskExecutor());
        System.out.println("2 threads de plataforma: " + fixas + " ms");
        System.out.println("3 virtual threads: " + virtuais + " ms");
    }
}
```

Numa execução, a saída foi esta:

```text
2 threads de plataforma: 202 ms
3 virtual threads: 105 ms
```

Com duas threads de plataforma, a terceira das 3 tarefas espera uma das primeiras terminar, porque cada thread fica presa durante o `Thread.sleep`. Já cada virtual thread libera a carrier durante a espera, então as três esperam ao mesmo tempo.

Essa é a parte que eu mais gosto: escrevo o código sem `async`/`await`, e mesmo assim o servidor atende muita requisição esperando I/O. No Spring Boot 3.2 ou mais novo, com Java 21 ou mais novo, basta ativar:

```properties
spring.threads.virtual.enabled=true
```

Se o trabalho usar muita CPU, as virtual threads não deixam o programa mais rápido, porque o limite continua sendo o número de núcleos.

No Java 21, se a virtual thread bloqueasse dentro de um `synchronized`, ela continuava presa à carrier. Isso se chama pinning. O Java 24 corrigiu isso pro `synchronized`.

Como são baratas, a recomendação é criar uma virtual thread pra cada tarefa, sem reaproveitar num pool. Mas o banco continua com um limite de conexões. Antes, o pool do Tomcat já limitava quantas requisições chegavam juntas ao banco. Agora, esse limite fica por conta do pool de conexões.

## Para ler mais

- [The Node.js Event Loop](https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick)
- [The Java Virtual Machine Specification](https://docs.oracle.com/javase/specs/jvms/se21/html/jvms-1.html)
- [Virtual Threads (Oracle)](https://docs.oracle.com/en/java/javase/21/core/virtual-threads.html)
- [JEP 444: Virtual Threads](https://openjdk.org/jeps/444)
- [Task Execution and Scheduling (Spring Boot)](https://docs.spring.io/spring-boot/reference/features/task-execution-and-scheduling.html)
