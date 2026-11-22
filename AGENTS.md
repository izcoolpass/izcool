# izcool pass — diretrizes para agentes de IA (Claude Code, Codex e afins)

Lido automaticamente por ferramentas de IA ao abrir o projeto. Vale em **qualquer** sessão, mesmo que o
usuário esqueça de repetir. Regras de engenharia: [CLAUDE.md](CLAUDE.md). Ambientes: [docs/PILOTO.md](docs/PILOTO.md).

---

## 🔒 Regra de ouro: produção só com a frase-chave

Há **dois ambientes totalmente separados** — testes e produção (GitHub, Vercel e Supabase próprios).
**Por padrão, todo pedido se refere ao ambiente de testes.** Nunca assuma produção.

Qualquer ação que toque **produção** só pode ser executada se o usuário escrever, nesta mesma conversa,
exatamente:

```
AUTORIZO ENVIAR PARA IZCOOL PRODUCAO
```

- Tem de ser essa frase, **literal**. "Manda pra produção", "pode publicar", "tá liberado" **não contam**:
  pare e peça a frase exata, explicando por quê.
- A frase autoriza **só a ação em discussão**. Uma segunda ação em produção exige a frase de novo.
- Na dúvida se algo toca produção, trate como se tocasse e pergunte.

**Conta como tocar produção:** `git push`/merge no remote `producao` (nunca `origin`); SQL, migration ou
qualquer comando no Supabase de produção; variáveis ou deploy na Vercel de produção; dados reais fora dos
fluxos do produto; qualquer comando destrutivo em recurso de produção.

**Antes de agir, mesmo autorizado:** mostre o resumo do que vai mudar, confirme o alvo (`git remote -v`,
nome do projeto) e só então execute.

## 🚫 Nunca — mesmo com a frase-chave

- Rodar os seeds (`scripts/seed-test.mjs` e `scripts/seed-volume.mjs`, via `npm run db:seed` e `db:seed-volume`) contra qualquer banco que não seja local ou um projeto de teste da lista `ALLOWED_TEST_PROJECT_REFS`. Eles abortam sozinhos e não têm chave para produção; não tente contornar.
- Expor, imprimir ou versionar `SUPABASE_SECRET_KEY`, `DATABASE_URL`, chaveiros (`COOKIE_KEYS`, `PII_KEYS`)
  ou qualquer segredo. Eles vivem só nas variáveis de ambiente.
- Force-push ou reescrita de histórico publicado.
- Desligar ou enfraquecer RLS, grants ou checagens de autorização "para resolver mais rápido".
- Expor o schema `app` na Data API do Supabase (D63).
- Apagar os projetos Supabase ou Vercel.
- Commitar arquivos da raiz do repositório que o git ainda não rastreia sem lê-los antes (o dono guarda notas com credenciais, como `login.txt`, ali). Nunca `git add -A` nem `git add .`.

## 👤 Identidade de commit

Sempre `izcoolpass` / `izcoolpass@gmail.com`, configurada **localmente** (`git config`, sem
`--global`). A Vercel Hobby só publica commits cujo autor é o dono da conta. Se bloquear, avise — não contorne.

O push para produção (`git push producao main`) é digitado **pelo dono**, no terminal dele. O hook do Claude
bloqueia o push para o remote `producao`: o assistente prepara a publicação e mostra o resumo; o comando
digitado pelo dono é a autorização.

## Pode fazer normalmente (sem a frase)

- Programar, testar e enviar para o ambiente de **testes**.
- `npm run verify`, `npm run test:integration` contra banco **local** ou projeto de testes listado em
  `ALLOWED_TEST_PROJECT_REFS` (o guard em `tests/setup/integration-guard.ts` recusa o resto).
- Gerar migrations (`npm run db:generate`). **Aplicar** migration é sempre primeiro em testes.

## Dependências

- O projeto fica em `C:\dev\izcool-system`, fora do OneDrive; veja [CLAUDE.md](CLAUDE.md) ("This machine").
  `node_modules` e `.next` são pastas reais.
- Mexeu em dependência? Regenere o lockfile no formato do CI antes de commitar:
  `npx npm@11 install --package-lock-only` (o npm 12 recusa os pacotes wasm do Tailwind com
  `EALLOWREMOTE`; o `npm install` local sozinho apaga entradas que o `npm ci` do CI exige).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
