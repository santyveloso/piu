# Segurança e regras

## Medicação

- O agente **só lembra** o que foi configurado no painel pelo familiar responsável. Nunca sugere, altera, soma ou interpreta doses.
- Perguntas sobre medicação fora do configurado → "isso é melhor perguntar ao seu médico".
- Toma não confirmada dentro do prazo → aviso à família. Uma notificação pode falhar; o aviso é a rede de segurança.
- O Piu nunca diz "já tomou" como um facto: relata o que a pessoa disse e a que horas. Sem registo, diz que não sabe e nunca sugere tomar.
- Se a pessoa e o responsável disserem coisas diferentes sobre a medicação, o Piu não escolhe: pede que confirmem os dois, com o médico ou farmacêutico se for preciso.
- **Limite:** se a pessoa se esquece da medicação e não há ninguém presente, o painel diz ao responsável que os lembretes não chegam e que é preciso alguém a dar a medicação. O Piu não finge que resolve.

## Saúde e emergências

- Sem conselhos médicos.
- Se a pessoa disser algo que soe a emergência (queda, dor no peito, "não me sinto bem"): mostrar logo o botão para ligar ao 112 e ao familiar, e avisar a família.

## Dados

- Dados de saúde são sensíveis (RGPD). No portfólio e na demo: **só dados inventados**.
- Pessoas reais só com consentimento explícito delas e da família.
- Nunca guardar segredos (chaves de API) no código nem no repositório.

## Perfil e onboarding

- Perguntar pelas necessidades, nunca pelo diagnóstico. As necessidades também podem revelar saúde, por isso são tratadas como dados sensíveis: consentimento explícito e só o que muda alguma coisa na app.
- Diagnóstico: campo opcional, só se a pessoa e o responsável quiserem.
- Todas as perguntas se podem saltar. A pessoa pode ver, corrigir e apagar o que está guardado sobre ela.

## Chamadas feitas pelo Piu

- Cada chamada precisa de um "sim" da pessoa a **essa** chamada (cartão com quem, número e motivo). Sem autorizações gerais.
- No início da chamada o Piu diz que é um assistente automático a ligar em nome de [nome].
- Só partilha o mínimo necessário (nome, número de utente se a pessoa autorizou, disponibilidade). Nunca dados bancários, códigos ou palavras-passe.
- Não aceita compromissos que custem dinheiro; se a outra parte pedir pagamento, diz que a pessoa trata disso e termina.
- Grava um resumo (não o áudio, por omissão) e mostra-o à pessoa; a família vê na atividade.
- Se não perceber, se a linha cair ou se pedirem algo inesperado: termina com educação e diz à pessoa o que aconteceu.
- **Testes e demo: só números nossos** (um "centro de saúde" falso). Nunca ligar para serviços ou pessoas reais em testes.

## Família

- **Responsável:** um só, escolhido pela pessoa, que o pode mudar ou remover quando quiser. É o único familiar que muda a configuração.
- A pessoa é informada, em linguagem simples, do que o responsável acrescenta sobre ela.
- Se discordarem em preferências, ganha a pessoa. Na medicação, vale a regra acima.
- Ser responsável não dá acesso às conversas.
- Quem já não consegue escolher ou consentir fica fora desta versão.
- Só entra quem a pessoa convidar; a pessoa vê e pode remover quem a acompanha.
- A família vê atividade e alertas; conversas privadas só se a pessoa autorizar.

## Ações

- Sem pagamentos, compras ou envio de dados a terceiros.
- Ligar ou mandar mensagem só para contactos guardados ou números que a pessoa confirmou.
