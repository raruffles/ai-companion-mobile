# Lyra — Assistente IA 3D & Estúdio Dress-Up (PWA Mobile-First)

Companheira virtual 3D em **tela cheia no celular** (otimizada para Poco M3 e smartphones leves) + **Estúdio Dress-Up 3D no PC (`/pc`)** para trocar roupas, estampas, cores, acessórios e vozes HD naturais ao vivo.

- **Identidade Própria — Lyra (Nome Editável):** escolha o nome da sua avatar principal diretamente no Estúdio PC e mantenha os 6 personagens 3D embarcados (`Lyra`, `Hikari`, `Kael` [Masculino], `Seed-san`, `BotBunny` [4.3 MB] e `Orion` [5.9 MB]) + upload `.vrm` local/URL.
- **Estúdio de Troca de Roupas 3D (`/pc`) Estilo Dress-Up Game:** mostra o personagem 3D interativo ao lado das categorias de roupa, estampas (`Liso`, `Xadrez`, `Jeans`, `Listras`, `Poá`, `Neon`) e paleta de 14 cores + seletor livre.
  - **Regra Estrita de Vestuário Seguro:** permite trocar ou tirar peças externas (blusa, saia, calça, short, meias, sapatos) até o conjunto íntimo base (sutiã + calcinha para personagens femininas; cueca boxer para `Kael`), **mas NUNCA sem roupa**.
  - **Peças & Acessórios 3D Reais:** `Saia Pregueada 3D`, `Cropped`, `Regata`, `Camiseta`, `Manga Longa`, `Vestido`, `Shortinho`, `Calça/Legging`, `Meia 3/4 Escolar`, `Laço/Tiara`, `Óculos Fashion`, `Choker`, `Mochila 3D`, `Headset Gato`, `Visor Cyber`, `Asas Holo 3D`, `Cubos Holo`, `Cápsula LED` e `Orbe de Energia`.
- **Vozes HD Naturais (Sem Voz Robótica):**
  - Playback via `Web Audio API` (`AudioBufferSourceNode`) com EQ quente de estúdio — elimina bloqueio de autoplay no Android Chrome que derrubava para voz robótica.
  - **Neural HD 96kbps Grátis** (5 vozes femininas + voz masculina BR), **Gemini 2.5 Flash Studio HD** (ultra-humana com chave grátis do Google AI Studio) e **OmniVoice Local no PC** (`python3 scripts/omnivoice_server.py`).
  - Botões **Ouvir no PC** e **Testar Celular** + botão verde **Aplicar & Sync no Celular** com criptografia ponta-a-ponta (AES-256-GCM + PBKDF2).
- **Mini-Vida Autônoma & Tela Cheia Mobile:** entra caminhando, passeia esquerda ↔ direita, olha ao redor, espreguiça, acena, dorme com **`Z z z`**, conversa por voz contínua, gerencia agenda (`.ICS`), tarefas, notas, memória de longo prazo e modo Holograma 45°.

---

## Setup em 3 Passos

### 1. Instalar dependências
```bash
git clone https://github.com/raruffles/ai-companion-mobile.git
cd ai-companion-mobile
npm install
```

### 2. Configurar chave gratuita (opcional — para LLM & Gemini Studio Voice)
Funciona imediatamente no **Modo Demo Local** + **Voz Neural HD 96kbps** sem nenhuma chave. Para voz ultra-humana **Gemini 2.5 Studio** ou LLM completo grátis, cole a chave no painel ou em `.env.local`:
- **Google Gemini Free** (`https://aistudio.google.com/apikey`) — `gemini-2.5-flash` + **Gemini Studio TTS**
- **Groq Free** (`https://console.groq.com/keys`) — `llama-3.3-70b-versatile` + Whisper STT
- **OpenRouter Free** (`https://openrouter.ai/keys`) — `meta-llama/llama-3.3-70b-instruct:free`
- **Ollama Local** (`http://127.0.0.1:11434/v1`)

### 3. Rodar e sincronizar PC ↔ Celular
```bash
npm run dev
```
1. No PC, abra `/pc` (`http://localhost:3000/pc` ou https://ai-companion-mobile.vercel.app/pc) para montar looks 3D ao vivo, testar vozes e editar memória/agenda.
2. No celular, escaneie o QR Code ou digite o código `KORA-XXXXXX` em https://ai-companion-mobile.vercel.app e toque em **Adicionar à tela inicial** para tela cheia definitiva.
3. Clique em **Aplicar & Sync no Celular** para atualizar look, nome e voz instantaneamente.

---

## Scripts de Verificação

```bash
npm run typecheck   # tsc --noEmit
npm test            # Vitest (unit + API routes + E2EE sync)
npm run lint        # ESLint
npm run build       # Next.js production build
npm run test:e2e    # Playwright E2E (mobile 390x844 + PC Dress-Up Studio 1440x900)
```
