# Stack

Regra: cada tecnologia tem de ter uma razão real no produto. Se não encaixar, fica de fora e escreve-se aqui porquê.

| Tecnologia | Para que serve aqui |
|---|---|
| **Python** | Linguagem do backend, do agente e do MCP |
| **FastAPI** | API que a app web chama: conversa, lembretes, painel da família |
| **LangChain** | O "cérebro": percebe o pedido, decide que ferramenta usar, responde |
| **MCP** | As "mãos": lembretes, contactos, agenda, ler fotos — expostas como ferramentas |
| **LLMs (OpenAI/Anthropic)** | Conversa, leitura de fotos, voz (transcrição e fala) |
| **PostgreSQL** | Utilizadores, lembretes, tomas, contactos |
| **React** | App web: ecrã do idoso + painel da família |
| **Docker** | Empacotar API, MCP e base de dados |
| **AWS** | Tem de estar ligado 24/7: um lembrete às 9h não pode depender do Mac |
| **Telefonia (Twilio) + voz em tempo real** | O Piu liga para marcar consultas e fala ao telefone |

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
