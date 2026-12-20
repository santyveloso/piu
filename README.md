# Piu

Agente pessoal de IA para pessoas mais velhas. Uma personagem — um canário de peluche — que a pessoa ouve e a quem fala, e que trata do que no telemóvel é difícil: lembrar a medicação, ler uma carta, ligar a um familiar, saber o que tem marcado.

Um familiar responsável ajuda a configurar; o idoso só fala com o Piu.

## Porque existe

1. **Uso real:** quem tem pais ou avós sabe que o telemóvel é uma barreira. Aqui a interface é uma conversa e um botão grande.
2. **Portfólio:** fecha os gaps técnicos das vagas (Python, FastAPI, LangChain, MCP, Docker, CI/CD, AWS, React) com um projeto que se defende numa entrevista. Nenhuma tecnologia entra só para a fotografia — ver [docs/STACK.md](docs/STACK.md).

## Documentos

| Ficheiro | O quê |
|---|---|
| [docs/VISAO.md](docs/VISAO.md) | Para quem é, o que faz, o que nunca faz |
| [docs/PERSONAGEM.md](docs/PERSONAGEM.md) | O Piu: estilo, estados, ajustes pendentes |
| [docs/STACK.md](docs/STACK.md) | Tecnologias e porque cada uma está lá |
| [docs/SEGURANCA.md](docs/SEGURANCA.md) | Regras de medicação e dados |
| [PLAN.md](PLAN.md) | Fases e o que é "feito" em cada uma |
| [AGENTS.md](AGENTS.md) | Instruções para agentes de código (Claude, Codex, Gemini, T3 Code) |

## Estrutura

```
apps/web   App web (React, instalável no ecrã principal — sem App Store)
apps/api   Backend (Python + FastAPI + LangChain)
apps/mcp   Servidor MCP: as "mãos" do agente (lembretes, contactos, agenda)
infra      Docker, CI/CD e deploy AWS
docs       Plano, personagem, regras
```

Estado: só documentação. Ainda sem código.
