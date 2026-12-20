# Plano

Atualizado a 17 dez 2026 com a visão nova ([docs/VISAO.md](docs/VISAO.md)): app mais completa — conversa por voz e texto, tarefas (incluindo chamadas), família e acompanhamento.

Estado: já existe uma primeira versão de frontend, API, MCP, Docker e CI (feita de uma vez). O frontend vai ser redesenhado.

## Fase A — Frontend redesenhado
- Conceitos visuais em `design/concepts/` → escolher um.
- Implementar no React: Conversa (voz + texto, cartões de tarefa), Hoje, Pessoas.
- **Paciência a ouvir (ecrã)** — ver sempre de quem é a vez: "estou a ouvir", "estou a pensar", "estou a falar".
- **Onboarding da pessoa** — o Piu pergunta pelo que a pessoa precisa, nunca pelo diagnóstico. Tudo se pode saltar e mudar depois.
  - Primeiro dia, cerca de 2 minutos: como quer ser tratada; falar mais devagar ou mais alto; letra maior; voz ou escrita; a quem ligar se precisar de ajuda; se quer convidar alguém de confiança (o convite em si chega na Fase D).
  - Primeira semana, uma ou duas perguntas por dia, no meio da conversa (Fase B, precisa do agente): a que horas acorda e se deita; se vive só e tem animais; o que lhe custa mais; do que gosta de falar; se quer as boas-noites.
  - As respostas mudam a voz, o tamanho da letra, as frases e os lembretes.
- **Feito quando:** parece uma app a sério, polida, e uma pessoa mais velha percebe tudo sem explicação; e as respostas do primeiro dia mudam mesmo a letra e a voz.

## Fase B — Tarefas no chat
- Cartões de tarefa com estados (a preparar → ok? → a fazer → feito / falhou).
- Agente (LangChain) cria tarefas a partir da conversa; MCP expõe as ferramentas.
- Features vindas da [pesquisa](docs/PESQUISA-PROBLEMAS.md):
  - **"Isto é burla?"** — mensagem, print ou carta → sinais de burla em linguagem simples e botão para ligar ao familiar pelo número guardado. Só dois resultados: "parece burla" ou "não tenho a certeza, confirme". Nunca diz que é seguro. A família só é avisada se a pessoa quiser.
  - **"Já tomei?"** — relata, não garante: "disse-me às 9h04 que tomou". Sem registo, diz que não sabe e nunca sugere tomar: "veja a caixa ou ligue à Ana".
  - **Antes e depois da consulta** — junta as perguntas numa lista que se pode mostrar ao médico; logo à saída, a pessoa dita o que o médico disse e o Piu guarda tal como foi dito. Medicação nova só vira lembrete se for configurada no painel da família.
  - **Cartas → prazos** — tira as datas da carta e oferece um lembrete, depois de a pessoa confirmar a data.
  - **Paciência a ouvir (voz)** — esperar mais nas pausas, aceitar frases incompletas, lembrar o contexto. Testar com fala lenta e sotaques portugueses.
  - **Boa noite do Piu** — conversa curta e opcional ao fim do dia, com o que há amanhã.
  - **Perguntas repetidas** — "quando é a consulta?" respondido com a agenda real, sempre com a mesma calma.
  - **Escrever uma carta ou mensagem** — a pessoa dita, o Piu redige e lê. Só rascunho; quem envia é a pessoa.
- **Feito quando:** "marca-me uma consulta" gera um cartão que pede ok e mostra o resultado (ainda simulado); as oito features acima funcionam com dados inventados; e o Piu faz as perguntas da primeira semana sem repetir as já respondidas.

## Fase C — Chamadas
- Telefonia (Twilio) + voz em tempo real; o Piu liga, fala e resume.
- Só para números nossos (centro de saúde falso) até haver aprovação.
- **Feito quando:** o Piu liga para o número de teste, marca a "consulta" e ela aparece na agenda.

## Fase D — Família
- Convites por link/QR, lista de quem acompanha, atividade, alertas, "perguntar ao Piu".
- **Familiar responsável** — um só, escolhido pela pessoa, que completa a informação no painel. Regras em [SEGURANCA.md](docs/SEGURANCA.md).
  - Medicação e horários, médico, centro de saúde e contactos úteis.
  - Esquecimentos, audição, visão, mobilidade.
  - Quem está presente e em que dias, quem tem a chave.
  - Diagnóstico: campo opcional, só se ambos quiserem. O Piu adapta-se pelas necessidades, não por este campo.
  - A pessoa vê e confirma o que foi acrescentado: "A Ana disse-me que ouve pior do lado esquerdo. Está certo?"
- Features vindas da [pesquisa](docs/PESQUISA-PROBLEMAS.md):
  - **Bom dia com sinal de vida** — um toque chega. Sem interação até à hora combinada, o Piu pergunta primeiro à pessoa; sem resposta, avisa a família com calma, pela ordem que a pessoa escolheu. Combinado antes com ela; não substitui teleassistência nem o 112.
  - **Uma memória por dia** — uma pergunta sobre a vida da pessoa, guardada num livro. A família só vê o que a pessoa autorizar.
  - **Recados da família** — foto ou áudio que o Piu entrega no bom dia ou no boa noite.
  - **"Preciso de boleia"** — o pedido vai para a família; o primeiro que aceitar fica com ele. Pergunta também "quer que alguém entre consigo?".
  - **Resumo semanal** — automático, ao domingo, só com a atividade que a família já pode ver. Mostra também quem ficou com cada tarefa.
  - **"Se me acontecer alguma coisa"** — quem tem a chave, quem fica com o animal, a quem ligar. Só a pessoa decide quem vê.
  - **Água e refeições** — lembrete opcional, configurado com os lembretes que já existem. Não avalia nutrição.
- **Feito quando:** um familiar convidado vê a atividade e recebe o alerta de medicação não confirmada; as sete features acima funcionam entre duas contas de teste; e a pessoa vê, corrige e apaga o que o responsável acrescentou.

## Fase E — Pôr online
- Docker, GitHub Actions, AWS (custo aprovado antes), dados inventados.
- **Feito quando:** link público funciona e um push atualiza a app sozinho.

## Fase F — Apresentar
- README com vídeo, diagrama e decisões; pitch para entrevistas.

## Decisões em aberto
- Pessoas que já não conseguem escolher um responsável ou dar consentimento: fora desta versão, levanta questões legais de representação.
- Nome final da personagem.
- Animação do Piu.
- Fornecedor de telefonia e custo.
- Testar com uma pessoa real (com consentimento).
