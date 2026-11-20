# izcool pass Design System — guia para agentes de IA

Complemento do manual visual. Este arquivo é para quem **gera tela ou código** (Claude Code, Codex,
Stitch, v0): regras em forma de ordem, contratos dos componentes e árvores de decisão. O manual
mostra; este arquivo manda.

- **Manual visual (artifact):** https://claude.ai/artifact/Mp38vFwVf8GSRCE1tevpZb
- **Manual visual (arquivo local, abre no navegador):** [izcool-pass-design-system.html](izcool-pass-design-system.html)
- **Vitrine:** o mesmo arquivo tem uma segunda página, trocada pelo seletor Manual / Vitrine no topo (ou
  pelo link direto `#vitrine`). São 18 telas do produto (8 do app do aluno, 6 painéis web e 4 do balcão)
  montadas só com os componentes deste guia. O botão **Anotações** mostra o nome de cada componente na
  tela, e o fim da página tem o índice de onde cada um aparece e em qual arquivo mora. Ao gerar uma tela
  nova, use a tela da Vitrine mais parecida como referência de composição.
- **Versão:** 2.0 · 26/09/2026

## 0. Ordem de precedência

1. [src/app/globals.css](../../src/app/globals.css), onde os tokens vivem de verdade.
2. A conta de contraste, travada em `tests/unit/ui/contrast-tokens.test.ts`: par de cores que
   reprova AA não entra.
3. Este arquivo e o manual visual ([izcool-pass-design-system.html](izcool-pass-design-system.html)).
4. As telas do Stitch em [docs/stitch/](../stitch/), só como referência de **layout** (D69).

O antigo `DESIGN.md` e o `docs/UI.md` foram removidos: o que diziam está no `globals.css` e aqui.

Se este arquivo discordar do `globals.css`, o `globals.css` vence, e este arquivo está desatualizado.

Desde 2026-09-26 não há mais "divergências conscientes", e
tudo que o manual trazia como proposta virou componente em `src/shared/ui/`. Não invente variação
de um componente que já existe; se faltar algo, estenda o componente.

---

## 1. Regras que nunca quebram

1. **Use token semântico, nunca hex.** `text-muted-foreground`, `bg-subtle`, `text-approved`. Nada de
   `#767678` no JSX, nada de `amber-*`, `slate-*`, `gray-*` ou `blue-*` cru do Tailwind fora das rampas.
2. **Azul: 500 preenche, `text-brand-600` escreve.** `#007AFF` sobre branco dá 4,02:1 e reprova para texto
   normal. Link e texto azul são sempre `text-brand-600`, que no claro aponta para o azul 700 (`#005AC0`)
   desde a página cinza; nunca escreva `text-blue-600` direto.
3. **`#AAAAAA` (neutral-400) nunca é texto legível.** Só placeholder e desabilitado.
4. **Sobre `bg-subtle` (#F5F5F7), texto de apoio é `text-subtle-foreground`**, não `text-muted-foreground`
   (4,17:1 reprova).
5. **Status sempre em cor + ícone + texto.** Nunca só a cor.
6. **Alvo de toque de 44px** em aparelho de toque, via `pointer-coarse:`, não por largura de tela.
7. **A carteirinha não inverte no modo escuro** (envolva em `.surface-light`). O balcão acompanha o tema desde 2026-09-26; só a tela cheia verde/vermelha e a barra escura são iguais nos dois.
8. **Cor da escola (`--school-accent`) nunca é cor de ação.** Só cabeçalho da carteirinha e código do aluno.
9. **Toda tela vazia tem título, motivo e próximo passo.** "Nenhum dado disponível" é proibido.
10. **Grade de 4px, escala fechada:** 4 / 8 / 12 / 16 / 20 / 24 / 32 / 48. Nada de `p-[13px]`.
11. **Toda rota tem um `<h1>`** (pode ser `sr-only`). Toda tabela tem `<th scope="col">`.
12. **Interface em português do Brasil.** Código e comentários seguem o padrão do repositório.
13. **Rótulo branco só sobre degrau fixo da rampa:** `bg-blue-500/600/700`, `bg-red-600/700`,
    `bg-green-700/800`. Nunca `text-white` com `bg-brand-600`, `bg-brand-700`, `bg-approved`, `bg-denied`
    ou `bg-warning`: são tokens de texto e clareiam no escuro (o hover do primário caía para ~2,4:1).
    `tests/contrast-tokens.test.ts` lê os `.tsx` e reprova a mistura.
14. **`dark:` segue o tema do aparelho.** O `globals.css` redefine o `@custom-variant dark`, porque o do
    HeroUI nunca disparava. Prefira token (que já troca sozinho) a par `claro dark:escuro`.
15. **z-index só por token:** `z-(--z-sticky)` 30 · `z-(--z-popover)` 50 · `z-(--z-scrim)` 60 ·
    `z-(--z-modal)` 70 · `z-(--z-toast)` 100. Nada de `z-[999]`.

---

## 2. Tokens

### Camadas (60-30-10)

| Token (Tailwind) | Claro | Escuro | Uso |
| --- | --- | --- | --- |
| `bg-background` | `#F0F0F2` | `#000000` | A página. Nada de texto de marca/erro claro direto aqui sem passar no teste |
| `bg-card` | `#FFFFFF` | `#1D1D1F` | Cartão, tabela, campo. Fio de 1px nos dois temas; sombra só no claro |
| `bg-subtle` | `#F5F5F7` | `#1D1D1F` | Barra lateral, cabeçalho de tabela, botão secundário, tela vazia |
| `text-subtle-foreground` | `#5F5F61` | `#AAAAAA` | Texto de apoio sobre `bg-subtle` |
| `bg-muted` | `#EAEAEC` | `#333335` | Trilho de progresso, chip neutro, skeleton, botão desabilitado |
| `text-muted-foreground` | `#5F5F61` | `#AAAAAA` | Texto de apoio, na página e no cartão |
| `border-border` | `#D7D7D9` | `#38383A` | Divisor e fio |
| `bg-glass` + `backdrop-blur-glass` | branco 85% | `#1D1D1F` 85% | Barra flutuante (inferior do aluno, cabeçalho que gruda) |
| `text-foreground` | `#1D1D1F` | `#F5F5F7` | Texto principal |

### Marca e status

| Papel | Token | Claro | Escuro |
| --- | --- | --- | --- |
| Preenchimento de ação (rótulo branco semibold) | `bg-blue-500` | `#007AFF` | `#007AFF` |
| Hover / pressionado do preenchimento | `hover:bg-blue-600` / `active:bg-blue-700` | `#0070EB` / `#005AC0` | iguais (degrau fixo) |
| Texto / link azul | `text-brand-600` | `#005AC0` | `#6CA9FF` |
| Fundo azul suave | `bg-brand-50` | `#F0F6FF` | `#00214F` |
| Aprovado (texto / fundo) | `text-approved` / `bg-approved-bg` | `#007429` / `#E1FFE3` | `#34C759` / `#002C0A` |
| Negado (texto / fundo) | `text-denied` / `bg-denied-bg` | `#B60005` / `#FFF2F0` | `#FF7969` / `#4A0001` |
| Aviso (texto / fundo / ponto) | `text-warning` / `bg-warning-bg` / `bg-warning-dot` | `#8B4F00` / `#FFF3E9` / `#FF9500` | `#FF9500` / `#371B00` |
| Tela cheia do balcão | `bg-approved-fill` / `bg-denied-fill` | `#34C759` / `#FF3B30` | não muda |
| Institucional | `--color-institution` | `#C8102E` | — |

### Tipografia (Inter, via `next/font`)

| Classe | Valor | Uso |
| --- | --- | --- |
| `text-headline-lg` | 30/36 · 600 · −0.03em | Título de página a partir de `sm` |
| `text-headline-md` | 24/30 · 600 · −0.02em | Título de página no celular; número de StatCard |
| `text-headline-sm` | 20/26 · 600 | Nome na carteirinha |
| `text-title-md` | 17/22 · 600 | Todo título de seção (`<h2>`) |
| `text-body-lg` | 16/22 | Corpo |
| `text-body-md` | 14/20 | Apoio |
| `text-label-md` | 14/18 · 600 | Rótulo, botão |
| `text-label-sm` | 12/16 · 500 | Selo, rodapé |
| `text-code-lg` | 22/28 · 700 · +0.06em | Código da carteirinha, sempre com `tabular-nums` |

Classe de texto nova também entra em `src/lib/utils.ts`, senão o `tailwind-merge` a lê como cor e
apaga o tamanho em silêncio.

### Forma, elevação, movimento

- **Raio:** `rounded-lg` 8px (controle) · `rounded-xl` 12px (cartão, alerta, toast, foto) · `rounded-2xl` 16px (carteirinha, modal, destaque) · `rounded-full` (selo, chip).
- **Sombra:** `shadow-sm` cartão · `shadow-md` hover, menu, toast · `shadow-lg` modal · `shadow-credential` carteirinha (com fio `neutral-200/60`).
- **Scrim de modal:** `rgb(29 29 31 / .45)`; escuro `rgb(0 0 0 / .6)`.
- **Movimento:** `duration-120` hover, pressionado e saída · `duration-200` toast, menu, tooltip, switch · `duration-300` modal/sheet. Entrada `ease-enter` (`cubic-bezier(.2,0,0,1)`), saída `ease-exit` (`cubic-bezier(.4,0,1,1)`). Com `motion-reduce:` o deslocamento vira fade ou some. O resultado verde/vermelho do balcão aparece sem animação.
- **Camadas:** conteúdo 0 · `--z-sticky` 30 · `--z-popover` 50 · `--z-scrim` 60 · `--z-modal` 70 · `--z-toast` 100.

### Layout

- Barra lateral 256px · conteúdo até 1024px · padding 40 topo / 32 lados.
- Celular: margem lateral 16px · coluna do aluno até 448px · carteirinha até 420px.
- Larguras de conferência: 360 · 390 · 768 · 1440, em claro e escuro.

---

## 3. Componentes (contratos)

Todos em `src/components/ui/`. Importe daqui; não recrie.

### Button (`button.tsx`)

```tsx
<Button variant="primary|secondary|outline|ghost|danger|approved" size="sm|md|lg|counter|icon"
        block loading asChild>
```

- `primary`: uma por tela. `ghost`: texto azul, é o "Cancelar". `approved`: conceder desconto, aprovar foto. `danger`: sempre com confirmação ou desfazer.
- `sm` 36px (44px no toque) em linha de tabela · `md` 44px em cabeçalho e cartão · `lg` 48px fecha formulário · `counter` 64px, largura total, só no balcão · `icon` 44×44 com `aria-label`.
- Desabilitado é cinza (`bg-muted`), nunca o azul esmaecido. `loading` troca o ícone por spinner e marca `aria-busy`.
- Tipo padrão é `button`. Use `type="submit"` de forma explícita.
- Rótulo com verbo e objeto: "Salvar alterações", "Enviar para aprovação". Nunca "OK" ou "Confirmar".

### Campos (`field.tsx`, `textarea.tsx`, `search-field.tsx`, `native-select.tsx`, `select.tsx`)

- 44px (48px com raio 12 só no login), fio de 1px, raio 8, foco azul de 1,5px sem halo (`ring inset`).
- Rótulo acima (14px medium), ajuda abaixo em `text-muted-foreground`, erro abaixo em `text-denied` com ícone, ligado por `aria-describedby`, borda `#FF3B30` via `aria-invalid`.
- Somente leitura leva cadeado. Marque o **opcional**, não o obrigatório.
- Máscaras: CPF `000.000.000-00` (exibido `***.456.789-**`), telefone `(00) 00000-0000`, CEP `00000-000`, valor `R$ 0,00` com `inputmode="decimal"`, código `KNN-7F4K2` em maiúsculas.

### Checkbox, Radio, RadioCard, Switch (`choice.tsx`, HeroUI v3)

- Use sempre o wrapper. O `<Checkbox>` cru do HeroUI v3 renderiza `<div>` sem input e **o valor some do FormData**.
- RadioCard para escolha com descrição; no balcão a borda selecionada é verde.
- Switch aplica na hora. Se precisa de "Salvar", use checkbox.

### Badge / StatusBadge (`badge.tsx`)

- `tone="neutral|success|warning|danger|info"`. Pílula de 24px, `label-sm`, ícone de 12px.
- Status do banco passa por `STATUS_LABEL`. Status novo entra lá, senão a chave em inglês aparece na tela.

### Alert (`alert.tsx`)

- `tone="info|success|warning|danger"`, `title`, `children`, `action`.
- Fica no fluxo, perto do que explica, até a condição mudar. `danger` usa `role="alert"`.
- Título com o fato; texto com o que fazer; no máximo uma ação.

### SystemBanner (`system-banner.tsx`)

Condição da conta ou do sistema, em largura total, acima do conteúdo, em todas as telas.

```tsx
<SystemBanner tone="danger|warning|info|inverse" icon={Clock} dismissKey="manut-2026-09-28"
              action={{ label: "Ver detalhes", href: "/status" }}>
  <b>Manutenção programada</b> no domingo, 28/09, das 2h às 4h. O balcão continua validando.
</SystemBanner>
```

| Tom | Quando | Fecha? |
| --- | --- | --- |
| `danger` | Conta suspensa, pagamento vencido | Não (o tipo não aceita `dismissKey`); some quando resolvido |
| `warning` | Manutenção programada, teste acabando, limite perto do fim | Com `dismissKey`; volta na próxima sessão (`sessionStorage`) |
| `info` | Anúncio de funcionalidade, mudança de termos | Com `dismissKey`; não volta (`localStorage`) |
| `inverse` (ink) | Offline, somente leitura | Não; some sozinho |

- Um por vez: `mostSevere(banners)` escolhe pela gravidade (danger > warning > inverse > info).
- Altura mínima 44px, ícone 16px, uma frase de 14px começando pelo fato em `<b>`, ação como link sublinhado
  (`{ label, href }` ou `{ label, onClick }`).
- No balcão não há banner.

### Toast (`sonner`, já montado em `src/app/layout.tsx`)

- `position="top-center"` (embaixo a barra do aluno cobre), `richColors`, `theme="system"`.
- Confirma o resultado de uma ação que a pessoa acabou de fazer. Mensagem no particípio, sem "!".
- Largura 356px, raio 12, `shadow-md`, no máximo 3 visíveis, pausa no hover e no foco.

| Tipo | Chamada | Duração |
| --- | --- | --- |
| Sucesso | `toast.success("Aluno cadastrado", { description })` | 4s |
| Info | `toast.info("Link copiado")` | 4s |
| Aviso | `toast.warning("Importação com 3 erros")` | 6s |
| Erro | `toast.error("Não deu para salvar", { action: { label: "Tentar de novo" } })` | 8s + fechar |
| Desfazer | `toast("Validação cancelada", { action: { label: "Desfazer" } })` | 6s |
| Carregando | `toast.promise(p, { loading, success, error })` | até resolver |

Toast **não** é para erro de campo, para informação que precisa ser relida, nem para o resultado da
validação no balcão.

### Modal (`modal.tsx`) e Sheet (`sheet.tsx`), ambos HeroUI

```tsx
<Modal open={o} onOpenChange={setO} title="Cancelar esta validação?" description="…" dismissable={false}>
  <ModalFooter>…</ModalFooter>
</Modal>

<Sheet open={o} onOpenChange={setO} title="Trocar a foto da carteirinha" description="…">
  <SheetFooter>
    <Button size="lg" block>Tirar foto</Button>
    <Button variant="ghost" block>Cancelar</Button>
  </SheetFooter>
</Sheet>
```

- Só quando a pessoa precisa decidir antes de seguir. Título em pergunta ("Cancelar esta validação?"),
  botão de confirmação repete o verbo ("Cancelar validação"), destrutivo à direita, foco inicial no botão seguro.
  Em confirmação destrutiva, `dismissable={false}`.
- Modal: 480px, raio 16, `shadow-lg`. Foco preso, Esc fecha, foco volta a quem abriu.
- Modal de formulário: até 3 campos. Mais que isso vira página.
- `Sheet` é o modal do app do aluno (mesma API): raio 16 só no topo, puxador, até 448px, ações empilhadas em
  largura total com a principal em cima. No painel web continua o `Modal`.

### ActionMenu (`action-menu.tsx`, HeroUI Dropdown) e Tooltip (`tooltip.tsx`)

```tsx
<ActionMenu label="Ações de Júlia Lemos" title="Júlia Lemos" groups={[
  [{ id: "edit", label: "Editar dados", icon: <Pencil />, onAction: editar },
   { id: "copy", label: "Copiar link de acesso", icon: <Copy />, onAction: copiar }],
  [{ id: "dismiss", label: "Desligar aluna", icon: <Trash2 />, tone: "danger", onAction: confirmar }],
]} />
```

- A ação principal da linha continua como botão visível; o menu guarda o resto.
- Grupos separados por divisor; a destrutiva vai por último, sozinha, e ainda pede confirmação ou desfazer.
- Tooltip: fundo ink, 12px, só em elemento focável, nunca guarda informação que só existe ali.

### Breadcrumbs e BackLink (`breadcrumbs.tsx`, nativos)

```tsx
<BackLink href="/beneficios">Benefícios</BackLink>
<Breadcrumbs items={[{ label: "Alunos", href: "/escola/alunos" }, { label: "Importar CSV", href: "…" }, { label: "Resumo" }]} />
```

- `BackLink` é o padrão, com o nome do destino (nunca "Voltar"). Migalhas só com mais de dois níveis; a
  última é a página atual, sem link.

### ConsentBanner (`consent-banner.tsx`)

```tsx
<ConsentBanner policyHref="/privacidade" offsetClassName="bottom-24" onChoice={(c) => …} />
```

- Só monte quando o app tiver cookie não essencial (medição, marketing). Recusar e aceitar têm o mesmo peso.
- Grava `izcool_consent=essential|all` por 1 ano; o servidor lê o mesmo cookie. No app do aluno use
  `bottom-24` para ficar acima da barra inferior.

### Navegação

- **Painéis:** barra lateral de 256px em `bg-subtle`; item 36px, ícone 16; ativo `bg-brand-50` + semibold + `aria-current="page"`; futuro esmaecido com "EM BREVE". Abaixo de `lg` vira faixa horizontal rolável.
- **Aluno:** barra inferior de vidro, 4 abas (Carteirinha, Benefícios, Histórico, Família) com ícone 20 e rótulo 11px; dependente e funcionário veem 3.
- **Balcão:** barra `#1D1D1F` de 64px, fixa nos dois temas; foco com anel branco.
- **Tabs** (`tabs.tsx`) trocam a visão de um mesmo conteúdo. **Voltar** é link "← Página" no topo. **Pagination** com `aria-current="page"`.

### Table (`table.tsx`)

- Dentro de `Card`, cabeçalho 12px semibold em `bg-subtle` + `text-subtle-foreground`, linhas de ~52px, números à direita e tabulares, CPF mascarado, ação na última coluna.
- **Abaixo de `sm` vira pilha de cartões** (`wrapperClassName="hidden sm:block"` + lista com `<dl>`), com o mesmo componente de ação da linha. Modelo: `src/components/school/member-list.tsx`. Nunca tabela rolando de lado no celular.

### StatCard, StatGrid, Meter, HighlightCard (`stat.tsx`)

- StatCard é `<dl>`: rótulo, número 28–30px tabular, dica com período ou base. Grade de 3–4 colunas.
- Tendência com seta e sinal, não só cor.
- HighlightCard: um por tela, só para o número que é o argumento. Fundo azul **600 → 700**, nunca `#007AFF`.

### EmptyState, Skeleton

- EmptyState: `bg-subtle`, ícone num disco, título `title-md`, motivo, ação.
- Espera até 300ms: nada. 300ms–1s: `loading` no botão. 1–10s: skeleton (`loading.tsx`). Mais de 10s: barra de progresso com contagem.

### Upload e etapas

- Área de soltar com borda tracejada (uma das quatro bordas tracejadas permitidas: guia de corte, área de soltar, roadmap em config, confirmação pós-moderação).
- Etapas: concluída verde com check, atual azul com `aria-current="step"`, futura com contorno.
- Foto da carteirinha: 4:5, guia de enquadramento visível antes de escolher o arquivo.

### Notificações

- Central: ponto azul de 8px e título em 500 na não lida; lida perde os dois. Contador vermelho no sino, "9+" acima de 9. Cada item leva ao assunto.
- Toast é momento; notificação é registro.

### Carteirinha (`src/components/member/member-card.tsx`)

- `.surface-light`, CR80 em pé como piso (cresce, não corta), até 420px.
- Faixa no topo na cor da escola com logo + nome; foto 4:5 (176px), raio 12; nome 18px bold; "Aluno(a) · Escola" 12px; código `code-lg` na cor da escola; CPF mascarado; validade; selo de status; "by izcool pass" 11px no rodapé.
- Status: Ativa (success), Aguardando foto (warning), Foto reprovada (danger), Suspensa (warning), Vencida (danger), Cancelada (danger).

### Balcão (`src/app/(counter)/`)

- Fundo `#F5F5F7` e barra `#1D1D1F` fixos (`.surface-light`). Barra: loja, abas Validar/Registros
  (`CounterNav`), atendente com avatar e "Encerrar turno". Botões `counter` de 64px.
- **Quem está no caixa?** (`pin-gate.tsx`): atendentes da loja em `RadioCard layout="tile"` com
  `Avatar`, e o `PinPad` (4 quadrados + teclado na tela sobre um `input` real). O servidor confere que o
  PIN é do atendente escolhido (`pin_de_outro`).
- **Validar** (`counter-flow.tsx`): cartão com `Input fieldSize="counter"`, botão "Consultar e validar
  carteirinha", `OnlineStatus`, o passo a passo "Como validar no balcão" e o resumo real do turno
  (validações e desconto de hoje do atendente).
- **Aprovado** (`result-screen.tsx`): tela `#34C759`, faixa "Credencial válida" com a visita, foto
  208px, código, nascimento e validade (nunca CPF, D39), `RadioCard tone="approved"` com o desconto no
  `aside`, valor da compra com "Desconto aplicado / Total a cobrar", checkbox de diligência (§5.3),
  botão verde "Conceder desconto e registrar uso".
- **Negado**: tela `#FF3B30`, título do motivo, "Não conceder o desconto.", cartão da pessoa com selo
  (`credentialTag`), `Alert tone="neutral"` "Dúvidas? A escola resolve." com o guia do atendente,
  `Button variant="inverse"` "Voltar para nova validação" com `Esc`, e "Conferir o código ou CPF
  digitado", que volta com o identificador no campo.
- **Cortesia única** (migration `20260926120000`): só quando o veredito traz `courtesy_available` —
  recusa por `aluno_suspenso` ou `carteirinha_vencida`, credencial que nunca usou a dela e o resto do
  benefício valendo. Dois passos: "Liberar desconto excepcional (última vez)" abre a confirmação com a
  foto grande e o "Conferi a foto" obrigatório; confirmar chama `confirm_courtesy`, grava
  `validations.courtesy`, o audit_log `counter.courtesy` e uma notificação para cada `school_admin`,
  que aparece no topo do painel da escola. Nenhum outro motivo de recusa tem saída.

---

## 4. Qual feedback usar

```
O problema é de um campo?                    → mensagem embaixo do campo
Uma ação acabou de terminar?                 → toast
Algo nesta tela pede atenção até mudar?      → Alert
Algo na conta/sistema, em todas as telas?    → banner
A pessoa precisa decidir antes de seguir?    → Modal (celular: bottom sheet)
Aconteceu enquanto ela não olhava?           → notificação
Resultado de validação no caixa?             → tela cheia do balcão
Lista vazia?                                 → EmptyState
```

---

## 5. Escrita

- "Você", frases curtas, voz ativa, sem "!" e sem jargão técnico.
- Botão diz o que acontece. Toast no particípio. Erro diz o que houve e o que fazer.

| Evite | Prefira |
| --- | --- |
| Nenhum dado disponível | Nenhum uso ainda. Seu primeiro desconto aparece aqui. |
| Erro 500. Tente novamente. | Não deu para salvar. Suas alterações continuam no formulário. |
| Sucesso! | Aluno cadastrado |
| Tem certeza? / Confirmar | Cancelar esta validação? / Cancelar validação |
| Registro inválido | CPF com 10 dígitos. Confira o número. |

Formatos: `R$ 1.234,56` · `26/09/2026` · em listas `12/09, 12:40` · `set/2026` · cabeçalho de grupo
`SETEMBRO 2026` · `14:32` · faixa `11h–15h` · `88,4%` · `8.120` · CPF `***.456.789-**` · código `KNN-4821`.

---

## 6. Checklist antes de entregar uma tela

- [ ] Só tokens semânticos; nenhum hex, nenhuma cor crua do Tailwind.
- [ ] Contraste AA, inclusive no escuro e sobre `bg-subtle`.
- [ ] Status em cor + ícone + texto.
- [ ] Alvo de 44px no toque; foco visível em tudo.
- [ ] Um `<h1>`; `<th scope="col">`; erro ligado por `aria-describedby`.
- [ ] Tabela vira cartão abaixo de `sm`.
- [ ] Vazio, carregando e erro desenhados, não só o caminho feliz.
- [ ] Conferida em 360 / 390 / 768 / 1440, claro e escuro; modal por teclado.
- [ ] `npm run verify` passa (inclui `tests/contrast-tokens.test.ts`).

---

## 7. Corrigido em 2026-09-26 (para não voltar)

- **Rótulo branco sobre token de texto no escuro.** O hover do primário (`hover:bg-brand-600`) caía para
  `#6CA9FF` (~2,4:1); o pressionado, para `#BED9FF`; os botões de perigo e de aprovar (`bg-denied`,
  `bg-approved`) para ~2,6:1 e ~2,2:1. Agora usam degraus fixos (regra 13), e o teste de contraste lê os
  componentes.
- **`dark:` não disparava.** O `@custom-variant dark` do HeroUI compilava para um seletor que nunca
  casava; o cartão ficava sem o fio de `#38383A` no escuro. O `globals.css` redefine a variante (regra 14).

---

## 8. Prompt base para gerar tela nova (Stitch, v0 ou afins)

> Tela do izcool pass, carteirinha estudantil white-label, em português do Brasil. Identidade "Apple Modern
> + Minimal Clean": Inter; 60% branco, 30% neutros (#F5F5F7, #EAEAEC), 10% azul. Botão primário
> #007AFF com rótulo branco em negrito, hover #0070EB e pressionado #005AC0 nos dois temas; link e texto
> azul #0070EB. Texto #1D1D1F,
> apoio #767678 (sobre #F5F5F7 use #5F5F61), borda #D7D7D9. Status: aprovado #007429 sobre #E1FFE3;
> negado #DB1714 sobre #FFF2F0 com borda #FF3B30; aviso #8B4F00 sobre #FFF3E9 com ponto #FF9500.
> Grade de 4px; raio 8 em controle, 12 em cartão, 16 em modal e destaque, pílula em selo. Sombras
> suaves (0 1px 3px 8% no cartão). Ícones Lucide de traço fino. Alvo de toque de 44px, contraste AA,
> status sempre em cor + ícone + texto. Estado vazio com ícone, título, motivo e botão. Modo escuro:
> fundo #000000, cartão #1D1D1F com fio #38383A e sem sombra, texto #F5F5F7, apoio #AAAAAA, azul de
> texto #6CA9FF, status nos tons 400; carteirinha e balcão não invertem.
