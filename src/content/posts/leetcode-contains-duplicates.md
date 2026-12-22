---
title: LeetCode — Contains Duplicate
pubDate: 2025-12-26
category: leetcode
description: Como descobrir se um array tem valores repetidos e sair de O(n²) para O(n) usando Set.
---

Este é o meu primeiro post sobre LeetCode, e pretendo trazer vários outros por aqui.

O problema de hoje parece simples à primeira vista, mas é um ótimo exemplo de como uma solução que funciona para arrays pequenos pode quebrar feio quando a entrada cresce.

## Descrição do problema

O desafio [Contains Duplicate](https://leetcode.com/problems/contains-duplicate/) pede o seguinte:

Dado um array de inteiros `nums`, retorne `true` se algum valor aparecer pelo menos duas vezes. Caso todos os elementos sejam distintos, retorne `false`.

### Exemplos

```text
Input: nums = [1, 2, 3, 1]
Output: true
// O número 1 aparece duas vezes (índices 0 e 3)
```

```text
Input: nums = [1, 2, 3, 4]
Output: false
// Todos os elementos são únicos
```

```text
Input: nums = [1, 1, 1, 3, 3, 4, 3, 2, 4, 2]
Output: true
```

### Constraints

- `1 <= nums.length <= 10⁵`
- `-10⁹ <= nums[i] <= 10⁹`

## Primeira tentativa: `filter` + `indexOf`

A primeira coisa que passou pela minha cabeça foi usar `filter` junto com `indexOf` para detectar duplicatas:

```ts
function containsDuplicate(nums: number[]): boolean {
  const duplicates = nums.filter((item, index) => nums.indexOf(item) !== index)
  return duplicates.length > 0
}
```

A lógica funciona, mas no LeetCode essa solução falhou com **Time Limit Exceeded**.

Olhando para o gráfico de **Big O**, dá para entender o motivo:

![Big-O Complexity Chart](/Big_o.png)

Essa solução é **O(n²)** — que cresce rápido demais conforme o array aumenta.

### Por que ela é O(n²)?

- O `filter` percorre o array inteiro: **O(n)**.
- Dentro dele, o `indexOf` também pode percorrer o array inteiro: **O(n)**.

Como o `indexOf` roda para cada elemento, o custo total fica em **O(n²)**.

É aqui que as constraints fazem diferença: `nums.length` pode chegar a **10⁵**. No pior caso, `n²` bate na casa de **10¹⁰ operações**, o que estoura fácil o limite de tempo do LeetCode.

## Solução que passou: usando `Set`

Para resolver isso, troquei a abordagem por um `Set`, que é uma estrutura que não guarda valores repetidos:

```ts
function containsDuplicate(nums: number[]): boolean {
  return new Set(nums).size !== nums.length
}
```

### Por que o `Set` é tão mais rápido?

Por baixo dos panos, o `Set` usa uma tabela hash. Na prática, isso significa que inserir um valor e checar se ele já existe leva tempo constante na média (**O(1)**), em vez de sair varrendo o array todo como o `indexOf` fazia.

Se o tamanho final do `Set` for menor que o do array original, é porque algum número repetido foi descartado.

### Um detalhe extra: parando mais cedo

A versão de uma linha é bem limpa, mas `new Set(nums)` sempre percorre o array inteiro — mesmo se a duplicata já aparecer logo nos dois primeiros itens.

Se quiser parar assim que encontrar a primeira repetição (_early return_), dá para escrever assim:

```ts
function containsDuplicate(nums: number[]): boolean {
  const seen = new Set<number>()

  for (const num of nums) {
    if (seen.has(num))
      return true
    seen.add(num)
  }

  return false
}
```

No pior caso (quando não há duplicatas) as duas versões fazem o mesmo trabalho, mas no dia a dia essa segunda economiza tempo quando o valor repetido aparece cedo.

### Complexidade

- **Tempo: O(n)** — percorremos o array no máximo uma vez, com buscas em **O(1)** no `Set`. Para `10⁵` elementos, isso dá no máximo `10⁵` operações.
- **Espaço: O(n)** — no pior caso, guardamos todos os elementos no `Set`. É a troca clássica em algoritmos: gastar um pouco mais de memória para ganhar muito em velocidade.

## O que fica de lição

Sempre que um problema pedir para saber se um valor já apareceu antes, ou quando você se pegar colocando uma busca (`indexOf`, `includes`) dentro de um loop, vale parar e pensar em `Set` ou `Map`. Quase sempre é o caminho mais direto para sair de **O(n²)** para **O(n)**.
