# Stack

Regra: cada tecnologia tem de ter uma razão real no produto. Se não encaixar, fica de fora e escreve-se aqui porquê.

| Tecnologia | Para que serve aqui | Vagas que pedem (de 48) |
|---|---|---|
| **Python** | Linguagem do backend, do agente e do MCP | 28 |
| **FastAPI** | API que a app web chama: conversa, lembretes, painel da família | 4 |
| **LangChain** | O "cérebro": percebe o pedido, decide que ferramenta usar, responde | 7 |
| **MCP** | As "mãos": lembretes, contactos, agenda, ler fotos — expostas como ferramentas | 13 |
| **LLMs (OpenAI/Anthropic)** | Conversa, leitura de fotos, voz (transcrição e fala) | 19 |
| **PostgreSQL** | Utilizadores, lembretes, tomas, contactos | 9 |
| **React** | App web: ecrã do idoso + painel da família | 6 |
| **Docker** | Empacotar API, MCP e base de dados | 12 |
| **CI/CD (GitHub Actions)** | Testes + deploy automático a cada alteração | 9 |
| **AWS** | Tem de estar ligado 24/7: um lembrete às 9h não pode depender do Mac | 11 |
| **Telefonia (Twilio) + voz em tempo real** | O Piu liga para marcar consultas e fala ao telefone | — (diferenciador) |

Chamadas custam por minuto e um número português tem custo mensal: aprovar antes de ativar. Em testes, só para números nossos.

## Fora (por agora)

- **Kubernetes:** para um serviço deste tamanho é exagero. AWS com contentores (ECS Fargate ou App Runner) chega.
- **Rive:** não serve para personagem 3D. Ver [PERSONAGEM.md](PERSONAGEM.md).

## Arquitetura simples

```
Telemóvel (app web React)
   │  voz / foto / toques
   ▼
API (FastAPI) ──► Agente (LangChain) ──► Servidor MCP ──► Postgres
   │                                        (lembretes, contactos, agenda)
   └── agendador de lembretes ──► notificação no telemóvel
                               └─► aviso à família se não confirmar
```

## Voz

O reconhecimento de voz no browser do iPhone é fraco. A app grava o áudio e envia para a API, que transcreve e devolve a resposta já em áudio.

## Custos

AWS e APIs de IA custam dinheiro. Nada é ligado na cloud sem aprovar o custo mensal estimado.
