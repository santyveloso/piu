# Piu

A personal AI agent for older adults. Piu is a character, a plush canary, that the person talks to and listens to, and it takes care of the things that are hard to do on a phone: remembering medication, reading a letter, calling a family member, knowing what's coming up.

A family member helps set it up. The older person only ever talks to Piu.

## Why

Anyone with parents or grandparents knows the phone is a barrier. Piu replaces menus and settings with one conversation and one big button, so older adults can keep up with new technology without having to learn it.

## Structure

```
apps/web   Web app (React, installable on the home screen, no App Store)
apps/api   Backend (Python, FastAPI, LangChain)
apps/mcp   MCP server: the agent's tools (reminders, contacts, calendar)
infra      Docker setup
design     Screens, concepts and voice
docs       Vision, character, stack and safety rules
```

## Run it

```bash
docker compose -f infra/docker-compose.yml up --build
```

The web app runs on <http://localhost:8080>, the API on port 8000 and the MCP server on port 8001.

To use Piu's tools from an MCP client such as Claude Desktop, see [`apps/mcp/claude_desktop_config.example.json`](apps/mcp/claude_desktop_config.example.json).

## Docs

The product docs are in Portuguese, because Piu is built for older adults in Portugal.

| File | What's in it |
|---|---|
| [docs/VISAO.md](docs/VISAO.md) | Who it's for, what it does and what it never does |
| [docs/PERSONAGEM.md](docs/PERSONAGEM.md) | The Piu character: style, states and open tweaks |
| [docs/STACK.md](docs/STACK.md) | Each technology and why it's there |
| [docs/SEGURANCA.md](docs/SEGURANCA.md) | Rules for medication and personal data |
| [docs/PESQUISA-PROBLEMAS.md](docs/PESQUISA-PROBLEMAS.md) | Research into older adults' problems and the features they led to |
| [PLAN.md](PLAN.md) | Build phases and what "done" means for each |
