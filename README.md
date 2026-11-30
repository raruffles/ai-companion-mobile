# AINE — Assistente IA 3D & Central PC (PWA Mobile-First)

**AINE** (*AI Neural Entity*) é sua assistente pessoal 3D em **tela cheia no celular** (otimizada para Poco M3 e smartphones leves) + **Estúdio 3D & Central de Controle no PC (`/pc`)**.

- **Identidade Criativa — AINE (Editável):** nome/sigla customizável (`AINE`, `HEAI`, `NYX`, `KAIRO`, `SCRW`) com **Hikari** como avatar principal + **10 personagens prontos**: `Hikari`, **`Vivi Doll 3D`** (personagem Dress-Up 3D procedural de 0 MB com troca real peça por peça em camadas sem sobreposição!), `Vita`, `Victoria`, `Shino` (heroínas anime CC0), `Lyra`, `Kael`, `Seed-san`, `Orion` e **`ORBX`** (personagem Orbe 3D Wireframe de 0 MB). Upload de `.VRM` local e URL disponível exclusivamente no PC (`/pc`).
- **Guarda-Roupa 3D em Camadas Reais (`Vivi Doll 3D` + Modo Teste de Camadas Somente PC):**
  - Troca independente peça por peça sem sobreposição: **Parte de Cima** (`Camiseta`, `Cropped`, `Blusa Social`, `Jaqueta + Top`, `Suéter`, `Base`), **Parte de Baixo** (`Saia Pregueada 3D`, `Mini Saia`, `Shorts Jeans`, `Calça Jeans`, `Pantalona`, `Base`), **Conjunto / Vestido** (`Vestido Xadrez`, `Vestido Sakura`, `Vestido Festa`, `Conjunto Cyber`), **Meias** (`Curta`, `3/4`, `Longa`, `Meia-Calça`), **Calçados** (`Tênis`, `Sapatilha`, `Salto`, `Bota`, `Descalça`) e **Bolsa Fashion 3D**.
  - No PC (`/pc` → `Roupas`), o painel **Teste de Camadas (Somente PC)** permite alternar localmente entre `Vestida`, `Só Base` e `Estrutura 3D` (manequim técnico neutro) para validar encaixe — nunca sincronizado nem disponível no celular.
- **Enquadramento Máximo & Tela Cheia Real:** anel superior removido para preencher ~90% da altura da tela do celular com centralização matemática exata + botão de 1 toque **⛶ Tocar para Tela Cheia** (e suporte PWA standalone sem barras).
- **Mini-Vida Autônoma com Móveis 3D:**
  - Anda esquerda ↔ direita, acena, espreguiça e **puxa uma Cadeira 3D** de fora da tela para sentar balançando os pés.
  - **Cochilo rápido (~32s):** fecha os olhos por alguns segundos e acorda sozinha para se movimentar.
  - **Cama 3D / Sono Profundo (1,5 min = 90s):** puxa uma **Cama 3D** com travesseiro e cobertor, deita com `Z z z` e levanta suavemente ao acordar.
  - **Relógio & Data Sutil:** widget translúcido opcional no canto superior da tela do celular.
- **Cabelos 3D, Cores Independentes & Acessórios Calibrados:**
  - 5 estilos de cabelo 3D (`Original`, `Maria-Chiquinha 3D`, `Rabo de Cavalo Alto`, `Coque Duplo`, `Coroa & Mechas Neon`).
  - Acessórios posicionados por medição geométrica real de olhos/cabeça/costas em cada VRM (`Óculos Fashion`, `Laço/Tiara`, `Choker`, `Mochila 3D`, `Headset Gato`, `Visor Cyber`, `Asas Holo 3D`, `Cubos Holo`, `Base LED`).
  - Cores independentes por peça sem sobreposição nem mutação cruzada.
- **Vozes HD Sem Travamento & Memória/Agenda Inteligentes:**
  - Fila TTS com trava de turno (`beginTurn`/`endTurn`), divisor de sentenças otimizado, retry automático e anti-eco de `650ms` para nunca cortar a fala no meio.
  - Gravação e consulta real de memórias (`"meu nome é..."`, `"lembra que..."`, `"qual é o meu nome?"`), agendamento em linguagem natural (`"tenho médico quarta às 10h"`) e som de chuva sempre desativado por padrão.
  - **Cérebro IA Grátis:** cole uma chave gratuita do [Google Gemini](https://aistudio.google.com/apikey) ou [Groq](https://console.groq.com/keys) em **Ajustes → Cérebro** (celular) ou `/pc` → **Integrações & PC** (ativa na hora, chave 100% local no aparelho).
- **Integrações & Controle Real do PC (`/pc` → Integrações & PC):**
  - **Agenda do Computador:** importar arquivo `.ICS` ou sincronizar URL iCal (Google / Outlook / Apple Calendar) via `/api/calendar/ical`.
  - **APIs Grátis:** Gemini, Groq, OpenRouter e Ollama Local.
  - **CRM / Webhook Opcional:** desligado por padrão — ative apenas se quiser conectar n8n, Make, HubSpot, Pipedrive ou Kommo (`/api/integrations/webhook`).
  - **Ponte Local do PC (`scripts/pc_bridge.py`):** servidor local seguro (`127.0.0.1:8765`, autenticado por token) para controlar volume, mute, play/pause e notificações reais do computador.
- **Anti-Aliasing Avançado (Zero Serrilhado) & Modo Economia de Bateria (Eco):**
  - MSAA por hardware sempre ativo (`antialias: true`), supersampling **2.0× no PC** e **1.65×–1.85× no celular**, mipmaps trilineares com anisotropia 8× e `alphaToCoverage` WebGL2 nas mechas/roupas sem serrilhado.
  - **Eco Bateria (`batterySaverMode`):** FPS adaptativo (`20 FPS` ativo → `10 FPS` idle → `4 FPS` dormindo), fundo OLED preto puro `#000000`, liberação automática do Wake Lock quando parada, polling de sync reduzido (`12s`) e rastreamento desligado — mantendo suavização anti-serrilhado ativa!
- **Modo Pet / Sobreposição de Tela no PC (`/overlay` + PiP + `scripts/desktop_overlay.py`):**
  - **1 clique sem instalar:** clique em **Pet na Tela PC** no `/pc` para soltar a AINE em uma janela **Sempre no Topo** via Document Picture-in-Picture (Chrome/Edge) ou **Mini Pet Arrastável** direto na tela.
  - **App Nativo 100% Transparente Sobre Tudo (Linux / Windows):** rode `npm run overlay` (ou `python3 scripts/desktop_overlay.py`) — no Linux usa **GTK3 + WebKit2 nativo sem instalar nada**, flutuando com fundo 100% transparente, sem bordas, sempre no topo e micro-chat integrado; no Windows usa `pywebview` ou `PySide6`/`PyQt6`.

---

## Setup Rápido

### 1. Instalar dependências
```bash
git clone https://github.com/raruffles/ai-companion-mobile.git
cd ai-companion-mobile
npm install
```

### 2. Rodar localmente
```bash
npm run dev
```
1. **No PC (`/pc`):** abra `http://localhost:3000/pc` (ou https://ai-companion-mobile.vercel.app/pc) para personalizar avatar, cabelo 3D, voz HD, agenda `.ICS`, integrações e memória.
2. **No Celular (`/`):** escaneie o QR Code ou digite o código `AINE-XXXXXX` em https://ai-companion-mobile.vercel.app e toque em **Tocar para Tela Cheia** (ou instale como PWA na tela inicial).
3. *(Opcional)* **Controle real do PC:** rode `python3 scripts/pc_bridge.py` e cole o token exibido na aba **Integrações & PC**.
4. **Overlay 100% Transparente na Tela do PC:** rode `npm run overlay` (ou `python3 scripts/desktop_overlay.py --pair AINE-XXXXXX`) — nativo no Linux (zero instalação), ou `pip install pywebview` no Windows.

---

## Scripts de Verificação

```bash
npm run typecheck   # tsc --noEmit
npm test            # Vitest (unit + API routes + ICS + SSRF + E2EE sync)
npm run lint        # ESLint
npm run build       # Next.js production build
npm run test:e2e    # Playwright E2E (mobile 390x844 + PC Studio 1440x900)
```
