# Prompts para o Stitch (Google)

Dois prompts prontos para colar no [Stitch](https://stitch.withgoogle.com) e gerar as telas do
izcool pass com a identidade que já está no código (ver [DESIGN-SYSTEM-IA.md](../design-system/DESIGN-SYSTEM-IA.md) e `src/app/globals.css`).
Montados a partir das telas que existem hoje no app, em 2026-09-24.

> **A fonte da verdade de estilo é o `src/app/globals.css` (tokens) e o manual em
> [docs/design-system/](../design-system/).** As telas daqui são só referência de layout (D69). Os prompts
> abaixo foram escritos antes e divergem dele em dois pontos: o fundo do modo escuro é **#000000**
> (não #1D1D1F — este passou a ser a cor do cartão), e a borda do escuro é **#38383A** (não
> #494A4C). Ao gerar tela nova, corrija esses dois valores no prompt.

- **Prompt 1:** app do aluno, mobile.
- **Prompt 2:** painéis web (admin, rede, escola, loja parceira e balcão).

Cole cada um inteiro, sem o título da seção. Se um token mudar no `globals.css`, atualize os dois
prompts: eles repetem a mesma seção de identidade visual de propósito, para as telas saírem
consistentes entre si.

---

## Prompt 1 — App do aluno (mobile)

Crie as telas mobile (390 × 844, iPhone) do app do aluno do **izcool pass**, uma carteirinha estudantil digital white-label. A escola cadastra o aluno, e ele usa a carteirinha para ganhar descontos na rede de lojas parceiras da escola. No balcão, o atendente confere a foto e aplica o desconto. Todo o texto da interface fica em português do Brasil.

### Identidade visual: "Apple Modern + Minimal Clean"

- **Fonte:** Inter em tudo. Títulos de página com 24–30px semibold e tracking apertado. Corpo com 16px. Texto de apoio com 14px. Legendas com 12px.
- **Regra 60-30-10:** 60% é fundo branco (#FFFFFF), 30% são superfícies neutras (#F5F5F7) e 10% é o azul de marca.
- **Azul de marca:** #007AFF preenche os botões primários, sempre com rótulo branco em negrito. #0070EB é a cor de links e de texto azul. #005AC0 é o estado pressionado. Fundo azul suave: #F0F6FF.
- **Neutros:**
  - Texto principal: #1D1D1F
  - Texto de apoio: #767678. Nunca use #AAAAAA em texto, ele só serve para placeholder e desabilitado.
  - Borda: #D7D7D9
  - Superfície elevada e zebra: #EAEAEC
- **Status:**
  - Aprovado: texto #007429 sobre fundo #E1FFE3.
  - Negado ou erro: texto #DB1714 sobre fundo #FFF2F0. Borda de campo inválido em #FF3B30.
  - Aviso: texto #8B4F00 sobre fundo #FFF3E9, com ponto de atenção em #FF9500.
- **Grade de 4px.** Espaçamentos de 4/8/12/16/20/24/32/48. Margem lateral de 16px.
- **Raios:** 8px em controles, 12px em cartões, 16px em modais e cartões de destaque, pílula (999px) em chips e selos.
- **Sombras suaves:**
  - Cartão: 0 1px 3px rgba(29,29,31,.08)
  - Hover: 0 4px 12px rgba(29,29,31,.10)
  - Modal: 0 12px 32px rgba(29,29,31,.14)
  - O cartão se distingue pela elevação, não só pela borda.
- **Ícones:** estilo Lucide, com traço fino de 1.5–2px e 20px.
- **Acessibilidade:**
  - Alvo de toque mínimo de 44px.
  - Contraste AA em todo texto.
  - Status sempre em cor + ícone + texto, nunca só em cor.
  - Campos com 44–48px de altura, rótulo acima e texto de ajuda abaixo em cinza.
- **Botões:**
  - Primário: azul cheio.
  - Secundário: fundo #EAEAEC.
  - Outline: com borda.
  - Ghost: sem fundo.
  - Desabilitado: cinza chapado (#EAEAEC com texto #767678), nunca um azul esmaecido.
  - Carregando: spinner dentro do botão.
- **Alertas:** caixa com fundo suave da cor do status, ícone à esquerda, título em negrito e texto curto abaixo.
- **Estados vazios:** ícone + título + frase explicando o porquê + botão com o próximo passo. Nunca escreva "Nenhum dado disponível".
- **Gere também a versão em modo escuro:**
  - Fundo #1D1D1F.
  - Superfície elevada #333335.
  - Texto #F5F5F7.
  - Azul de texto e de destaque sobe para #6CA9FF.
  - Os status sobem para os tons claros (verde #34C759, vermelho #FF7969, laranja #FF9500).
  - A carteirinha NÃO inverte: ela é sempre um cartão branco.

### Estrutura fixa das telas logadas

- **Barra superior:** nome da escola à esquerda, em 14px medium. À direita, um avatar circular com as iniciais do aluno (fundo #F0F6FF, texto azul escuro), que leva ao Perfil.
- **Barra de navegação inferior fixa**, com fundo branco translúcido com blur, borda superior fina e respeito à safe area. São 4 abas com ícone + rótulo de 11px: **Carteirinha** (ícone de selo com check), **Benefícios** (presente), **Histórico** (relógio com seta) e **Família** (carteira). A aba ativa fica em azul #0070EB. O dependente e o funcionário da escola veem só as 3 primeiras abas.
- O conteúdo fica numa coluna de no máximo 448px, com espaço embaixo para a barra inferior.

### Telas a gerar

**1. Login**
- **Topo:** faixa ilustrada de cerca de 290px de altura, com gradiente diagonal azul (#007AFF → #005AC0 → #00214F) e linhas finas brancas em diagonal a 15% de opacidade. No centro, uma carteirinha ilustrada levemente inclinada, com um cartão translúcido atrás e uma pílula branca "✓ Desconto aprovado" sobreposta.
- **Logo:** abaixo da faixa, o quadrado azul arredondado com "U" branco ao lado da palavra "izcool pass" em azul, extra-bold.
- **Título e subtítulo:** título "Boas-vindas ao izcool pass" e subtítulo "Acesse sua conta para continuar.".
- **Campos:**
  - "E-mail ou CPF", com ícone de envelope.
  - "Senha", com ícone de cadeado e um botão de olho para mostrar/ocultar. Os dois campos têm 48px de altura e raio de 12px.
- **Linha de opções:** checkbox "Lembrar acesso", marcado, à esquerda, e o link "Esqueci minha senha" à direita.
- **Botões e links:**
  - Botão cheio azul de 48px com o texto "Entrar no izcool pass".
  - Abaixo dele: "Recebeu um código da escola? Ativar com código".
- **Rodapé:** "Ao entrar, você concorda com os termos de uso.", em 12px.

**2. Ativar com código** (primeiro acesso de quem recebeu um papel da escola)
- **Campos:**
  - "Código de ativação", com a dica "Está no papel que a escola entregou."
  - CPF.
  - Data de nascimento.
  - Seu e-mail.
  - Crie uma senha, com a dica "Mínimo de 8 caracteres."
  - Confirmar senha.
- **Aceite:** checkbox de aceite dos Termos de Uso e da Política de Privacidade.
- **Botão primário.**

**3. Aceitar convite** (link recebido por WhatsApp ou e-mail)
- **Dados travados:** Nome completo, CPF e E-mail aparecem como campos somente leitura, com ícone de cadeado.
- **Campos:** Nova senha e Confirmar senha.
- **Aceite e ação:** checkbox de aceite dos termos e botão primário.

**4. Esqueci minha senha / Redefinir senha**
- **Esqueci minha senha:** um campo de e-mail, o botão "Enviar link" e a mensagem de confirmação neutra.
- **Redefinir senha:** os campos Nova senha e Confirmar senha.

**5. Carteirinha** (tela principal)
A carteirinha white-label é um cartão branco com raio de 16px e sombra, e a marca em destaque é a da ESCOLA.
- **Cabeçalho:** logo pequeno da escola + nome da escola em 20px extra-bold, na cor da escola (exemplo: #C8102E).
- **Foto:** retrato 4:5, com cerca de 176px de largura e cantos de 12px.
- **Identificação:**
  - Nome completo em 18px bold.
  - "Aluno(a) · Nome da Escola" em 12px cinza.
  - Código do membro em fonte monoespaçada, 24px extra-bold, na cor da escola (exemplo: "KNN-4821"), porque ele é ditado em voz alta no balcão.
  - "CPF: ***.456.789-**".
  - "Válida até 12/2026".
- **Selo de status em pílula:** Ativa (verde), Aguardando foto (laranja), Foto reprovada (vermelho), Suspensa (laranja), Vencida (vermelho) e Cancelada (vermelho).
- **Rodapé do cartão:** "by izcool pass", discreto, em 11px.
- **Estados da foto abaixo do cartão, gere uma variação de cada:**
  - (a) **Sem foto:** alerta laranja "Falta sua foto para usar os descontos." com o guia em lista ("Rosto centralizado, olhando para a câmera · Sem óculos escuros, boné ou filtro · Fundo claro e boa iluminação · Só você na foto") e o botão cheio "Enviar minha foto".
  - (b) **Em análise:** alerta laranja "Foto em análise pela escola." com "Normalmente sai no mesmo dia útil." e um link expansível "Enviou a foto errada?".
  - (c) **Reprovada:** alerta vermelho "Sua foto foi reprovada pela escola." com o motivo, o guia e o botão "Enviar nova foto".
  - (d) **Aprovada:** só o link discreto "Quer trocar sua foto?".
- **Carteirinha ainda não emitida:** o estado vazio com alerta laranja "Sua carteirinha ainda não foi emitida.".

**6. Benefícios** (catálogo)
- **Topo:** título "Benefícios" e subtítulo "Descontos da rede de parceiros da sua escola.".
- **Busca:** campo com ícone de lupa e o placeholder "Buscar loja, categoria ou desconto".
- **Categorias:** chips horizontais roláveis ("Todas", "Alimentação", "Livrarias", "Saúde", "Lazer"). O chip ativo tem borda azul e fundo azul claro.
- **Seção "⚡ Em destaque":** carrossel horizontal de cartões de 240px com fundo laranja claro (#FFF3E9) e borda laranja suave. Cada cartão traz o selo "Só esta semana", o desconto grande ("20% OFF"), o título da oferta e o nome da loja.
- **Lista de lojas:** cartões com logo quadrado de 56px (ou a inicial sobre fundo cinza), nome da loja em semibold, categoria em 12px cinza e os descontos em azul ("15% OFF · Frete grátis").
- **Aviso de foto:** variação com o alerta laranja "Sua foto ainda não foi aprovada." e o link "Ver carteirinha".
- **Estado vazio:** "Nada encontrado para 'pizza'.".

**7. Detalhe do benefício** (loja parceira)
- **Voltar:** link "← Benefícios".
- **Cabeçalho da loja:** capa em 16:7, com logo, nome da loja em 20px bold, categoria e descrição curta.
- **Como usar:** caixa com fundo azul claro e o texto "No caixa, diga seu CPF ou o código **KNN-4821**. O atendente confere sua foto e aplica o desconto.".
- **Seção "Descontos":** cartões de oferta com o desconto em azul 18px bold, o título, um selo (neutro "Desconto", ou laranja "Só hoje"), a descrição, "Quando: seg a sex, 11h–15h", "Limite: 1 por dia" e as regras em 12px, separadas por uma linha fina.
- **Seção "Onde usar":** cartões de unidade com o endereço em azul e ícone de pin (abre o mapa) e o horário de funcionamento com ícone de relógio.
- **Contato:** botões outline de 44px lado a lado ("Ligar", "WhatsApp", "@instagram", "Site").

**8. Histórico** (economia)
- **Topo:** cartão cheio azul #007AFF com raio de 16px e texto branco. Traz "Você já economizou", o valor enorme ("R$ 347,80", 36px extra-bold, com números tabulares) e a linha "em 23 usos · 8 lojas · desde mar/2026".
- **Lista agrupada por mês:** cabeçalho do grupo em 12px maiúsculo cinza ("SETEMBRO 2026"), seguido de um cartão com linhas separadas por divisórias. Cada linha tem o logo de 40px, o nome da loja, "Almoço executivo · 12/09, 12:40" e, à direita, o valor economizado em semibold. Há variações com o rótulo cinza "estimado" e com o valor riscado mais o selo "cancelado".
- **Nota de rodapé:** 12px explicando os valores estimados.
- **Estado vazio:** ícone de recibo, "Nenhum uso ainda", "Seu primeiro desconto aparece aqui, com quanto você economizou." e o botão "Ver descontos".

**9. Família** (dependentes; só o titular vê)
- **Topo:** título "Dependentes" e subtítulo "Até 4 pessoas da família podem usar seus benefícios.".
- **Contador:** "2 de 3 slots grátis usados · 0 de 1 slot pago usado".
- **Adicionar:** botão "Adicionar dependente", que abre um formulário inline com Nome completo, CPF (placeholder 000.000.000-00), Data de nascimento e Parentesco (select: Cônjuge, Filho(a), Enteado(a), Pai, Mãe, Irmão(ã), Outro), além dos botões "Enviar para aprovação" e "Cancelar" (ghost).
- **Cartões de dependente:** nome, código em mono de 12px e selo de status (Aprovado verde / Pendente laranja / Reprovado vermelho). Embaixo, uma grade de 2 colunas com "Parentesco" e "Slot" (Grátis/Pago).
- **Confirmação:** alerta verde "Pedido enviado. A escola precisa aprovar antes do dependente poder usar os benefícios.".
- **Estados:** vazio com o ícone de pessoas, e o alerta de "matrícula não ativa".

**10. Notificações**
- **Topo:** título "Notificações" e subtítulo "Promoções, avisos da escola e resultado de moderação.".
- **Lista:** cada item tem um ponto azul quando não lido, o título em 14px medium, o texto e a data em cinza, e o botão pequeno "Marcar como lida". Os itens lidos ficam sem o ponto.
- **Estado vazio:** "Nenhuma notificação".

**11. Meu perfil**
- **Topo:** título "Meu perfil" e subtítulo "Nome e CPF só mudam com aprovação da escola.".
- **Seção "Identidade":** Nome completo e CPF exibidos como travados, com cadeado. Tem o link "Solicitar alteração de nome ou CPF", que abre um mini-formulário com o select Campo, o campo Novo valor e o botão "Enviar pedido".
- **Link:** "Trocar a foto da carteirinha".
- **Seção "Contato":** e-mail com a dica "O e-mail de acesso não muda por aqui." e telefone com o placeholder (00) 00000-0000.
- **Seção "Notificações":** checkboxes "Promoções dos parceiros", "Avisos da escola" e "Resultado de moderação de foto", seguidos do botão "Salvar alterações".
- **Seção "Senha":** Senha atual, Nova senha (com a dica "Mínimo de 8 caracteres.") e Confirmar nova senha, seguidos do botão "Salvar nova senha".
- **Fim da tela:** botão ghost vermelho "Sair da conta".

Mantenha o visual limpo, arejado e consistente entre as telas, com muito respiro, hierarquia clara e nenhum elemento decorativo além do que foi descrito.

---

## Prompt 2 — Painéis web (admin, rede, escola, loja parceira e balcão)

Crie as telas web (desktop, 1440 × 900) dos painéis de trabalho do **izcool pass**, uma carteirinha estudantil digital white-label. Escolas cadastram alunos e funcionários, lojas parceiras oferecem descontos, e o atendente da loja valida o desconto no balcão pelo CPF ou pelo código da carteirinha. Essas telas precisam ter exatamente a mesma identidade do app mobile do aluno, já desenhado, para o produto parecer um só. Todo o texto da interface fica em português do Brasil.

### Identidade visual: "Apple Modern + Minimal Clean" (igual ao mobile)

- **Fonte:** Inter em tudo. Títulos de página com 24–30px semibold e tracking apertado. Títulos de seção com 14px semibold. Corpo com 14–16px. Legendas com 12px. Números com algarismos tabulares.
- **Regra 60-30-10:** 60% é fundo branco (#FFFFFF), 30% são superfícies neutras (#F5F5F7) e 10% é o azul de marca.
- **Azul de marca:** #007AFF preenche os botões primários, sempre com rótulo branco em negrito. #0070EB é a cor de links e de texto azul. #005AC0 é o estado pressionado. Fundo azul suave: #F0F6FF.
- **Neutros:**
  - Texto principal: #1D1D1F
  - Texto de apoio: #767678. Nunca use #AAAAAA em texto, ele só serve para placeholder e desabilitado.
  - Borda: #D7D7D9
  - Superfície elevada e zebra de tabela: #EAEAEC
- **Status:**
  - Aprovado/ativo: texto #007429 sobre fundo #E1FFE3.
  - Negado/erro: texto #DB1714 sobre fundo #FFF2F0. Borda de campo inválido em #FF3B30.
  - Aviso/pendente: texto #8B4F00 sobre fundo #FFF3E9, com ponto de atenção em #FF9500.
  - Neutro: texto #5F5F61 sobre fundo #EAEAEC.
- **Grade de 4px.** Espaçamentos de 4/8/12/16/20/24/32/48.
- **Raios:** 8px em controles, 12px em cartões, 16px em modais e cartões de destaque, pílula (999px) em chips e selos.
- **Sombras suaves:**
  - Cartão: 0 1px 3px rgba(29,29,31,.08)
  - Hover e tooltip: 0 4px 12px rgba(29,29,31,.10)
  - Modal: 0 12px 32px rgba(29,29,31,.14)
  - O cartão se distingue pela elevação, não só pela borda.
- **Ícones:** estilo Lucide, com traço fino e 16–20px.
- **Acessibilidade:**
  - Contraste AA em todo texto.
  - Foco visível com anel azul.
  - Status sempre em cor + ícone + texto, nunca só em cor.
  - Alvo de 44px em telas de toque.
- **Campos:** 44px de altura, raio de 8px, rótulo acima (14px medium) e dica abaixo em cinza. Em erro, a borda fica vermelha e a mensagem vermelha aparece abaixo. Campos somente leitura levam ícone de cadeado.
- **Botões:**
  - Primário: azul cheio.
  - Secundário: fundo #EAEAEC.
  - Outline: com borda.
  - Ghost: sem fundo.
  - Perigo: vermelho cheio.
  - Aprovar: verde cheio #007429.
  - Desabilitado: cinza chapado, nunca um azul esmaecido.
  - Carregando: spinner dentro do botão.
  - Nas linhas de tabela, os botões pequenos têm 36px.
- **Alertas:** caixa com fundo suave da cor do status, ícone à esquerda, título em negrito e texto curto.
- **Estados vazios:** cartão com ícone + título + frase explicando o porquê + botão com o próximo passo. Nunca escreva "Nenhum dado disponível".
- **Gere também a versão em modo escuro:**
  - Fundo #1D1D1F.
  - Superfície elevada #333335.
  - Texto #F5F5F7.
  - Borda #494A4C.
  - Azul de texto e de destaque sobe para #6CA9FF.
  - Os status sobem para os tons claros (verde #34C759, vermelho #FF7969, laranja #FF9500).
  - Os selos invertem: fundo escuro do tom, texto claro.

### Estrutura padrão dos painéis (admin, rede, escola e dono da loja)

- **Barra lateral fixa à esquerda,** com 256px de largura, fundo #F5F5F7 a 30% e borda direita fina.
  - **Topo:** o logo, que é o quadrado azul arredondado com "U" branco ao lado de "izcool pass" em azul, extra-bold.
  - **Itens de menu:** ícone de 16px + rótulo de 14px e raio de 8px. O item ativo tem fundo #F0F6FF, texto azul escuro e medium. Itens futuros aparecem esmaecidos, com a etiqueta "EM BREVE".
  - **Rodapé da barra:** menu do usuário com avatar de iniciais (fundo #F0F6FF), nome, papel e "Sair".
- **Área de conteúdo** com no máximo 1024px de largura, centralizada, e padding de 40px em cima e de 32px nas laterais.
- **Cabeçalho de página:** título de 24px semibold + descrição de 14px cinza em uma linha. As ações principais (botão primário, e secundário quando houver) ficam alinhadas à direita.
- **Cartões de indicador (StatsCard),** em grade de 3 ou 4 colunas: rótulo de 12–14px cinza, número grande de 28–30px extra-bold tabular e dica de 12px abaixo (exemplo: "aprovadas nos últimos 30 dias").
- **Tabelas:** dentro de um cartão com cabeçalho de 12px cinza semibold e linhas de 52px separadas por divisórias finas. Números alinhados à direita. Selos de status em pílula. Ações em botões pequenos ghost/outline na última coluna. Paginação no rodapé com "Anterior / Próxima" e o número da página.
- **Busca:** campo com ícone de lupa. Filtros em select ou em chips.
- **Responsivo (mostre 1 exemplo em 390px):**
  - A barra lateral vira uma faixa horizontal rolável no topo.
  - Toda tabela vira uma pilha de cartões, com rótulo junto de cada valor e o mesmo botão de ação da linha.

### Telas a gerar

#### Super admin (plataforma)
- **1. Visão geral** — "A plataforma inteira, nos últimos 30 dias."
  - Indicadores: MRR, Membros ativos, Lojas ativas, Validações, Economia gerada, Fotos na fila.
  - Seção "Pede atenção": lista de alertas.
  - Tabela "Escolas" com as colunas Escola, Alunos, Ativação (%), Lojas, Validações, Economia e Fotos na fila.
- **2. Escolas** — "Cada escola é um tenant isolado. Criar uma já cria o primeiro coordenador."
  - Tabela com as colunas Escola, Cidade, Código, Rede/Independente, Limite e Status.
  - Botão "Cadastrar escola".
  - Estado vazio: "Nenhuma escola cadastrada".
- **3. Nova escola** — "A escola e o primeiro coordenador nascem juntos, numa operação só."
  - Seção "Dados da escola": Nome (placeholder "KNN Idiomas Sorocaba Centro"), Identificador (com a dica "Aparece na URL."), Prefixo do código, Cidade e WhatsApp da secretaria.
  - Seção "Primeiro coordenador": Nome e E-mail.
  - Botões: primário + "Cancelar".
- **4. Parceiros** — "Diretório global de lojas. Só loja ativa valida no balcão e aparece no catálogo do aluno."
  - Tabela com as colunas Loja, Categoria, Responsável, Escolas, Situação, Última mudança e Ações (ativar/pausar, com o campo "Motivo — fica no histórico").
- **5. Financeiro** — "Receita, inadimplência e pacotes de dependentes."
  - Indicadores: MRR, ARR, ARPU, Inadimplência.
  - Cartão "Receita de pacotes de dependentes".
  - Tabela "Escolas inadimplentes" com as colunas Escola, Plano, Dias em atraso e Status.
- **6. Segurança** — "Acessos negados, erros, excesso de tentativas e a trilha de quem mudou o quê."
  - Abas: Eventos / Trilha de auditoria.
  - Barra de filtros: Período, Categoria, Gravidade, Buscar e o botão "Limpar".
  - Indicadores: "Críticos sem tratamento", "IPs mais ativos" e "Endereços inexistentes mais pedidos".
  - Lista de eventos expansível: Tipo, Código do incidente, Primeira vez/Última vez, Quem, Mensagem e Navegador, com o botão "Marcar como tratado".
- **7. Retenção (LGPD)** — "Apagamento de dado pessoal fora do prazo."
  - Tabela com as colunas Pessoa, Escola, Situação, Inativo desde e O que sai, com o botão de perigo "Apagar".
  - Cartão "Pedido do titular" com o campo "Código da carteirinha" (placeholder KNN-7F4K2).

#### Rede de escolas
- **8. Minhas unidades** — "Consolidado das escolas da rede."
  - Indicadores somados.
  - Tabela por unidade com Alunos, Ativação, Validações e Economia.

#### Escola (coordenação)
- **9. Painel da escola** — "O argumento de matrícula: quanto seus alunos já economizaram."
  - Cartão de destaque azul cheio (#007AFF, texto branco, raio de 16px) com o total economizado em número enorme.
  - Indicadores: Taxa de ativação, MAU, Validações (30d).
  - Tabela "Top parceiros" com as colunas Parceiro, Categoria e Validações (30d).
  - Lista "Parceiros com zero uso em 30 dias".
- **10. Alunos**
  - Busca com placeholder "Nome, código ou CPF completo".
  - Botões: "Novo aluno", "Importar CSV" e "Códigos de ativação".
  - Tabela com as colunas Aluno (miniatura da foto + nome), Código (mono), CPF (mascarado), Status (selo) e Acesso ("Tem acesso" em verde, ou os botões "Convidar" / "Copiar link").
  - Estados vazios: "Nenhum aluno cadastrado" (com os botões Cadastrar e Importar CSV) e "Nenhum aluno encontrado".
- **11. Novo aluno** — "O código da carteirinha é gerado automaticamente."
  - Campos em grade de 2 colunas:
    - Nome completo
    - CPF (dica "Serve para validar o desconto no balcão.")
    - Data de nascimento
    - E-mail (dica "Opcional agora, obrigatório para convidar.")
    - Matrícula
    - Curso
    - Turma
    - Carteirinha válida até
- **12. Importar alunos** — "Reimportar o mesmo arquivo atualiza, nunca duplica: o CPF é a chave." É um assistente em etapas:
  1. Área de soltar arquivo CSV, com borda tracejada.
  2. "Qual coluna é cada campo?", com selects por coluna e a prévia "Primeiras linhas, como vão ser lidas".
  3. Resumo em indicadores (Novos, Atualizados, Sem mudança, Reativados, Com erro) e tabela de erros com as colunas Linha, Campo e Problema.
  4. Botão de confirmar.
  - Abaixo, a tabela "Últimas importações".
- **13. Códigos de ativação** — folha para imprimir, com uma grade de recortes (guias tracejadas) contendo nome do aluno, código e instrução curta.
- **14. Funcionários** — mesma estrutura de Alunos, com "Novo funcionário" (Cargo e Setor no lugar de Curso e Turma) e o subtítulo "Mesma carteirinha do aluno nos parceiros — sem dependentes."
- **15. Fila de fotos** — "Aprove ou reprove antes de liberar o benefício — sem foto aprovada, o balcão recusa o desconto."
  - Grade de cartões de revisão: foto grande 4:5, nome, selo "Dependente" quando for o caso, select "Motivo (se reprovar)" e o campo "Complemento" (com a dica "Opcional. O aluno lê este texto.").
  - Botões: verde "Aprovar" e outline vermelho "Reprovar".
  - Seção "Reprovadas recentemente".
  - Estado vazio: "Nenhuma foto esperando.".
- **16. Parceiros da escola** — "Lojas que dão desconto aos seus alunos, e quanto cada uma está sendo usada."
  - Cartão "Convidar loja": Nome da loja, E-mail do responsável e Categoria.
  - Tabela com as colunas Loja, Parceria (selos Ativa / Convite pendente / Encerrada / Sem uso em 30 dias), Ofertas, Últimos 30 dias e Ações ("Link de acesso", "Encerrar").
- **17. Solicitações** — "Fila de dependentes e de mudanças de dados pedidas pelos alunos."
  - Tabela "Novos dependentes" com as colunas Dependente, Titular, Parentesco, Slot (Grátis/Pago) e Ações ("Aprovar" verde, "Recusar" com o campo "Motivo da recusa").
  - Tabela "Mudanças de dados solicitadas" com as colunas Aluno, Campo, De → Para e Ações.
- **18. Configurações**
  - Seção "Carteirinha": seletor "Cor da escola" (dica "Pinta o nome da escola e o código do aluno."), upload de logo e, ao lado, a "Prévia da carteirinha" ao vivo. A carteirinha é um cartão branco com o logo e o nome da escola na cor escolhida, foto 4:5, nome, código em mono grande na cor da escola, o selo "Ativa" e "by izcool pass" no rodapé.
  - Opções de "Captura de valor".
  - Seção "Contato": WhatsApp da coordenação.

#### Loja parceira (dono)
- **19. Painel** — "Como sua loja está performando na rede."
  - Indicadores: Validações (30d), Clientes únicos, Novos vs recorrentes, Desconto concedido, Escolas parceiras.
  - Tabela "Benefício mais usado".
- **20. Meu perfil da loja**, em 2 colunas: formulário à esquerda e "Prévia no catálogo" à direita. A prévia mostra o cartão da loja como o aluno vê no app: logo de 56px, nome, categoria e descontos em azul.
  - Seção "Loja": Nome da loja, Categoria e Descrição.
  - Seção "Empresa": Razão social e CNPJ (travado depois de salvo).
  - Seção "Contato": Telefone, WhatsApp, Instagram e Site.
  - Seção "Economia do aluno": Ticket médio (R$).
  - Seção "Endereços e horários": cartões de unidade com o selo "Principal", endereço, CEP e grade de dias da semana com horários.
- **21. Benefícios** — "Descontos que sua loja oferece à rede."
  - Tabela com as colunas Benefício, Tipo, Regra de uso, Quando, Status (chave ativo/pausado) e Ações.
  - Botão "Novo benefício".
- **22. Novo benefício** — formulário em seções:
  - Escola.
  - Título do benefício (placeholder "Ex.: 20% OFF no almoço") e Regras de uso.
  - "Oferta": tipo de oferta, tipo de desconto e "Para quem vale" (aluno/funcionário).
  - "Limite de uso": regra, quantidade, intervalo em horas, estoque e "Escopo da cota" (individual/família).
  - "Vigência": começa/termina e horário inicial/final.
  - "Publicação", com rádio em cartões.
- **23. Equipe** — "Atendentes com acesso à validação no balcão."
  - Tabela com as colunas Atendente, Acesso, Atividade, Status e Ações ("Trocar PIN", "Desativar").
  - Formulário "Novo atendente": nome, "PIN de 4 dígitos" e "Confirmar PIN".
- **24. Histórico da loja** — "Tudo o que passou pelo balcão da loja. CPF sempre mascarado."
  - Indicadores: Validações aprovadas, Clientes únicos, Desconto concedido, Registros no período.
  - Tabela com as colunas Data, Cliente (***.456.789-**), Benefício, Compra, Desconto (com o rótulo "estimado" quando for o caso), Atendente e Resultado (Aprovado verde / Cancelado neutro / Negado vermelho).

#### Balcão (atendente da loja; tablet ou computador do caixa)
Este é um shell próprio, sem barra lateral. O fundo é #F5F5F7 e ele NÃO muda no modo escuro, porque é um aparelho compartilhado. A barra superior é escura (#1D1D1F) com 64px de altura: nome da loja em negrito, os links "Validar" e "Registros", e à direita o nome do atendente + "Encerrar turno".

- **25. Quem está no caixa?** — cartão central com o campo "PIN do atendente" em 4 dígitos grandes.
- **26. Validar**
  - Cartão central com o título "Validar" e a instrução "Digite o CPF ou o código do membro.".
  - Campo grande "CPF ou código", com o placeholder "000.000.000-00 ou KNN-7F4K2" e a dica "O cliente pode ditar o código, que é mais curto: KNN-7F4K2.".
  - Botão azul de 64px de altura, largura total e texto de 18px semibold.
- **27. Resultado aprovado**
  - A tela inteira fica verde (#34C759), com um cartão branco central de raio 16px.
  - Foto grande 4:5 à esquerda (208px), com nome, "Aluno(a) · Nome da Escola" e o selo "Ativa".
  - À direita: escolha do benefício em cartões de rádio (o selecionado tem borda verde e fundo verde translúcido) e o campo "Valor da compra" (R$ 0,00) com o desconto calculado ao lado.
  - Checkbox de confirmação da foto conferida.
  - Botão verde de 64px "Conceder desconto" e o botão secundário "Cancelar".
  - Estado seguinte: "✓ Uso registrado", em verde 30px extra-bold, com o botão "Próximo cliente".
- **28. Resultado negado**
  - A tela inteira fica vermelha (#FF3B30), com o cartão branco central.
  - Traz a foto esmaecida, o motivo em destaque, "Não conceder o desconto." em vermelho, "Dúvidas? A escola resolve." e o botão "Voltar".
- **29. Registros** — últimas 24h.
  - Tabela com as colunas Hora, Cliente, Benefício, Valor, Status e Ação ("Cancelar").
  - Modal "Cancelar esta validação?" com o campo "Motivo (opcional)".

Mantenha o visual limpo, arejado e idêntico em linguagem ao app mobile do aluno: mesmas cores, raios, sombras, selos, alertas e estados vazios, com muito respiro, hierarquia clara, densidade confortável nas tabelas e nenhum elemento decorativo além do descrito.
