# Roteiro de aceite — piloto (v3)

Os 16 critérios do PRD §15, testados **à mão, ponta a ponta, em produção**, depois de montar tudo pelo
[PILOTO.md](PILOTO.md). Cada item diz o que fazer e o que tem de aparecer. Os testes automatizados
provam a regra no banco; este roteiro prova que a pessoa consegue usar.

**Antes de começar:** um Android com Chrome, um iPhone com Safari, um computador, e acesso às caixas
de e-mail usadas nos convites. Anote no fim de cada item: ✅ passou · ❌ falhou (com print).

Reescrito em 2026-11-15. Diferenças para o PRD, já decididas: nenhum link de acesso aparece para quem
opera, tudo vai por e-mail (D71); o bloqueio por consultas sem resultado é na 6ª em 15 minutos (D66);
a ativação por código só vincula depois de o aluno confirmar o e-mail (D80).

---

## 1. Super admin cria escola

1. Entre como super admin → **Escolas → Nova escola**, com o e-mail real da coordenação.

**Esperado:** a escola aparece em `/admin/escolas` como "Independente"; o convite mostra "enviado".
**Com rede:** não há tela para criar rede ainda (PILOTO.md §9). Se o piloto não usa rede, anote
"não se aplica" para essa metade.
**Automatizado:** `tests/integration/tenancy.test.ts`, `tests/integration/rls-isolation.test.ts`.

## 2. Coordenação recebe o convite e cai no painel certo

1. Abra o e-mail do convite, clique no link, depois em **Continuar**.
2. Crie a senha (10 caracteres ou mais) e aceite os termos.

**Esperado:** cai em `/escola`. Em nenhum momento o link apareceu na tela do super admin.
**Automatizado:** `tests/integration/identity.test.ts`.

## 3. Escola cadastra aluno → aluno ativa → envia foto

1. Coordenação: **Alunos → Novo aluno**.
2. **Códigos de ativação**: gere e imprima a folha.
3. No celular do aluno: `/ativar`, com código, CPF e nascimento; informe o e-mail; abra o link que
   chegar; crie a senha e aceite os termos.
4. Aluno: **Minha foto** → envie, confira a prévia, **Enviar para aprovação**.
5. Ao abrir a carteirinha pela primeira vez, instale o app no celular (Android: **Instalar**; iPhone:
   **Compartilhar** → **Adicionar à Tela de Início**).

**Esperado:** a carteirinha mostra que a foto aguarda aprovação. Um e-mail digitado errado no passo 3
não captura a carteirinha (ela só é ligada quando o dono da caixa abre o link).
**Automatizado:** `tests/integration/identity.test.ts`, `tests/integration/member-photos.test.ts`.

## 4. Foto pendente vê o catálogo, mas não valida

1. Com a foto ainda não aprovada, o aluno abre **Benefícios**.
2. No balcão da loja, o atendente digita o CPF dele.

**Esperado:** o catálogo aparece; o balcão fica vermelho, com o motivo de foto pendente.
**Automatizado:** `tests/unit/counter/domain.test.ts` e os testes de integração do balcão.

## 5. Recusar com motivo → aluno reenvia → aprovar libera

1. Coordenação: **Fotos**, recuse com um motivo.
2. Aluno: **Minha foto** mostra o motivo; envie outra.
3. Coordenação: aprove.

**Esperado:** o motivo aparece para o aluno; a foto nova entra na fila; aprovada, o balcão aceita.
**Automatizado:** `tests/integration/member-photos.test.ts`.

## 6. Loja completa o perfil, cria oferta e cadastra atendente

1. Coordenação: **Lojas parceiras → Convidar** (nome, e-mail, categoria).
2. Responsável pela loja: abre o e-mail, cria a senha, preenche **Perfil da loja** (telefone ou WhatsApp) e **Endereços** (rua, número, bairro, cidade, UF e horários; o horário da segunda pode ser repetido nos outros dias).
3. **Ofertas → Nova:** 20%, de segunda a sexta, 11h–15h, 1 uso por dia.
4. **Atendentes:** cadastre um atendente com PIN de 4 números.

**Esperado:** o **Painel** da loja mostra os cinco primeiros passos e marca cada um assim que é feito. A oferta aparece em **Benefícios** do aluno, com dias, horário e limite. PIN fraco
(`1234`, `0000`) é recusado.
**Automatizado:** `tests/integration/partner-network.test.ts`, `tests/integration/offers.test.ts`.

## 7. PIN → CPF → tela verde com foto grande em menos de 2 s → confirma com valor

1. Loja: **Balcão** (`/parceiro/balcao`). O atendente digita o PIN.
2. Digita o CPF do aluno **dentro do horário da oferta** e cronometra do toque até a tela verde.
3. Confere o rosto com a foto, digita o valor da compra e confirma.

**Esperado:** tela verde, com "Pode conceder o desconto" e a **foto do aluno visível e grande**, em
menos de 2 segundos num 4G comum; sem CPF na tela; a confirmação mostra a economia.

## 8. O mesmo funciona com o código da carteirinha

Repita o item 7 com outro aluno, usando o código (ex.: `KNN-7F4K2`), com e sem hífen.

**Esperado:** o mesmo resultado.

## 9. Aparece no histórico da loja e no do aluno, com a economia

**Esperado:** o uso do item 7 aparece em `/parceiro/historico` (sem CPF inteiro) e em
`/carteirinha/historico` do aluno, com o mesmo valor, somado ao "Você já economizou".

## 10. Mesmo aluno, mesmo dia → limite atingido, com a data de liberação

Consulte de novo o aluno do item 7.

**Esperado:** vermelho, limite atingido, dizendo quando libera.

## 11. Fora do horário · aluno suspenso

1. Consulte um aluno depois das 15h (ou num sábado).
2. A coordenação suspende um aluno; consulte esse aluno.

**Esperado:** fora do horário; matrícula suspensa (com a opção de cortesia única, se couber).

## 12. Atendente A não cancela o registro de B; cancela o próprio em 24 h

1. Atendente B valida um aluno. Troque o turno para o atendente A.
2. A abre **Registros** (`/parceiro/balcao/registros`).
3. B volta, abre **Registros** e cancela o próprio, com motivo.

**Esperado:** A não vê o registro de B; B cancela, e o limite do dia volta.

## 13. CPFs inexistentes seguidos → atendente bloqueado

Digite CPFs válidos que não são de ninguém, um atrás do outro.

**Esperado:** na **6ª** consulta sem resultado em 15 minutos o balcão recusa novas consultas. O evento
fica gravado; a tela de eventos de segurança do super admin vem depois do piloto (ROADMAP.md).

## 14. Importação de 50 alunos; reimportar não duplica

1. Coordenação: **Alunos → Importar**, baixe o modelo, preencha 50 alunos, salve como CSV.
2. Importe: confira o resumo e confirme. Importe **o mesmo arquivo** de novo.

**Esperado:** a primeira mostra 50 novos; a segunda, 0 novos e 50 sem mudança.
**Automatizado:** `tests/integration/member-import.test.ts`.

## 15. Escola A não enxerga nenhum dado da escola B

**Automatizado:** `tests/integration/rls-isolation.test.ts`, `tests/integration/db-defense.test.ts`.
Com duas escolas, confira à mão: a coordenação da A não encontra, na busca, o CPF de um aluno da B.

## 16. Instala na tela de início; Lighthouse ≥ 90

1. **Android (Chrome):** menu ⋮ → **Instalar app**. **iPhone (Safari):** Compartilhar → **Adicionar à
   Tela de Início**.
2. Abra pelo ícone. Sem internet, aparece "Você está sem internet" com a carteirinha salva (sem foto
   e sem CPF).
3. **Lighthouse** (Chrome → DevTools → Lighthouse, *Mobile*) em `/login` e em `/carteirinha`.

**Esperado:** ícone com a marca; Lighthouse ≥ 90 em Performance, Acessibilidade e Boas práticas.

---

## Registro

| Data | Quem testou | Itens ✅ | Itens ❌ | Observações |
| --- | --- | --- | --- | --- |
| | | | | |
