---
name: editar-post
description: Edita o texto de um post já publicado no blog e coloca a mudança no ar. Use quando o usuário pedir para corrigir, trocar, tirar ou acrescentar texto em um post publicado, ou digitar /editar-post.
---

# Editar um post publicado

O pedido chega em linguagem comum: "no post do LeetCode, troca X por Y", um link da página ou um trecho colado. Responda em português simples.

1. **Ache o trecho.** Rode `git fetch origin main` e procure em `origin/main`, que é o que está no ar: `git grep -n "trecho" origin/main -- src/content/posts src/data`. Se mais de um lugar bater, pergunte qual.
2. **Edite numa cópia limpa.** Crie um worktree temporário fora do repositório com `git worktree add --detach <pasta-temporária> origin/main` e edite só ali. A branch e as mudanças abertas do usuário ficam como estão.
3. **Mude só o que foi pedido.** Mantenha o tom do autor: frases curtas, humilde, sem clichê e sem travessão. Link de texto curto usa `&nbsp;` no lugar do espaço, porque o teste falha quando ele quebra em duas linhas. Se notar outro erro, avise em vez de corrigir.
4. **Mostre antes e depois** de cada trecho e pergunte se pode publicar. Só siga com um sim dado para esse texto.
5. **Publique.** Faça o commit só do arquivo editado, com mensagem `docs: ...`, e rode `git push origin HEAD:main`. Se o push for recusado, atualize com `git fetch` e `git rebase origin/main` e tente de novo. Nunca force.
6. **Acompanhe.** Ache a execução desse commit com `gh run list --workflow deploy.yml --commit <sha>` e espere com `gh run watch <id> --exit-status`. O deploy roda lint, build e testes antes de publicar, em uns 3 minutos. Se falhar, o site continua na versão anterior: leia `gh run view <id> --log-failed`, corrija e volte ao passo 4 se o texto mudar.
7. **Confirme e limpe.** Busque a página publicada, confira se o texto novo está lá e mande o link. Remova o worktree que você criou.

Para reescrever um post inteiro, sugira trabalhar num Claude Doc, onde o usuário edita e comenta, e use estes passos para levar o resultado ao site.
