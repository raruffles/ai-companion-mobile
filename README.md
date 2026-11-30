# KORA — Open Bot 3D AI Companion (Full-Screen Mobile-First PWA)

Assistente de IA companheiro 3D estilo **Open Bot / Razer Project Ava** projetado para rodar em **tela cheia o tempo todo (zero-chrome)** no celular e sincronizado em tempo real com o PC.

- **Interface Full-Screen All-Time:** abre 100% limpa mostrando apenas o assistente 3D vivo; controles e configurações só aparecem ao **tocar na tela** (com auto-ocultação automática) ou ao **pedir por voz/texto** (`"abrir configurações"`, `"modo full body"`, `"sincronizar com o PC"`).
- **Áudio Sempre Ligado (Hands-Free):** conversa contínua com detecção de fala (VAD), pausa automática contra eco durante a resposta falada (TTS) e retomada automática da escuta, com Screen Wake Lock ativo.
- **6 Avatares VRM Embutidos + Vozes por Personagem (DSP Real):** `Nova` (Anime Expressiva), `BotBunny` (Robô com Ring-Mod Vocoder real no Web Audio), `Orion` (Cyber IA estilo Razer), `Kael` (Gamer Tático Grave), `Seed-san` (Anime Energética) e `Hikari` (Anime Suave) + upload local de `.vrm` + importação via URL `.vrm`, enquadramento suave **Full Body / Medium / Close-up**, 6 temas de estúdio e preview de voz com 1 toque.
- **Sincronização PC ↔ Celular (E2EE AES-256) + Painel PC Leve (`/pc` sem 3D):** abra **`/pc`** no computador para controlar roupas, histórico de conversa, memória de longo prazo, agenda, rastreamento e ações (Acordar, Dormir `Zzz`, Andar, Orbe Razer) **sem abrir o avatar 3D no PC**, enquanto o celular fica dedicado como cápsula holográfica 3D em tela cheia.
- **Rastreamento de Posição & Vidinha na Cápsula (Razer Project Ava / Gatebox):** acompanha seu movimento esquerda ↔ direita via câmera frontal (100% local, zero envio de vídeo) ou sensores/cursor; entra caminhando, passeia dentro da cápsula, espreguiça, dorme com **`Z z z`** flutuante, exibe cubos holográficos Gatebox e entra em **Modo Orbe Razer**.
- **Sistema de Controle de Roupas & Acessórios 3D:** presets (`Original`, `Razer Cyber`, `Gatebox Holo`, `Stealth Neon`, `Sakura Pop`), cores individuais por peça (cima, baixo, sapatos, cabelo — preservando pele/olhos), brilho neon emissivo, **Headset Cat-Ear Razer 3D**, **Visor Cyber** e controle de camadas do VRM.
- **Estilo Razer Project Ava + Alexa / Google Assistente:** persona `AVA // Razer Gamer`, controle de volume mestre por voz/botão (`"aumentar som"`, `"abaixar volume"`, `"volume 40%"`, `"mudo"`), brilho/dimmer noturno, som ambiente procedural offline (`Chuva`, `Cyber Focus`), cooldowns de jogo (`+90s`), **Agenda com alertas falados e exportação `.ICS`**, tarefas diárias, resumo do dia, clima, calculadora/conversor e ações rápidas mobile/PC.
- **Modo Holograma Pepper's Ghost 45°:** fundo `#000000` OLED absoluto, HUD ocultável com toque duplo, `Flip H`, `Flip V`, rotação `0°/90°/180°/270°` e escala.

Arquitetura 100% gratuita e sem dependência de APIs pagas.

---

## Setup em 3 Passos

### 1. Instalar dependências
```bash
git clone https://github.com/raruffles/ai-companion-mobile.git
cd ai-companion-mobile
npm install
```

### 2. Configurar provedor LLM gratuito (opcional)
Funciona imediatamente no **Modo Demo Local** (sem chave). Para ativar um LLM completo grátis, copie `.env.example` para `.env.local` **ou** diga `"abrir configurações"` e cole a chave no celular:
- **Groq Free** (`https://console.groq.com/keys`) — `llama-3.3-70b-versatile` + Whisper STT
- **OpenRouter Free** (`https://openrouter.ai/keys`) — `meta-llama/llama-3.3-70b-instruct:free`
- **Google Gemini Free** (`https://aistudio.google.com/apikey`) — `gemini-2.5-flash`
- **Ollama Local** (`http://127.0.0.1:11434/v1`) — offline no PC

### 3. Rodar e sincronizar PC ↔ Celular
```bash
npm run dev
```
1. Abra no PC a rota **`/pc`** (`http://localhost:3000/pc` ou na URL publicada na Vercel `/pc`) — zero 3D/GPU no PC.
2. Copie o código curto (`KORA-XXXXXX`) ou escaneie o **QR Code** com o celular; o celular abre o personagem 3D em tela cheia ultraleve (otimizado para celulares como Poco M3).
3. Edite roupas, voz feminina (`Thalita`, `Francisca`, `Ava`, `Emma`, `Vivienne` ou `OmniVoice` local via `python3 scripts/omnivoice_server.py`), memória, agenda e ações no PC e clique em **Aplicar & Sync no Celular**.
4. No navegador do celular, toque em **Adicionar à tela inicial** para instalar o PWA sem barra superior/inferior.

---

## Como Adicionar Novos Avatares `.vrm`

1. **Upload local pelo celular/PC:** toque na tela -> nome do avatar -> **Subir `.VRM`** (salvo offline no IndexedDB).
2. **Importar via link:** no Estúdio de Avatares, clique em **URL `.VRM`** e cole qualquer link `https://...vrm`.
3. **Embutido no repositório:** coloque o arquivo em `public/models/` e registre em `src/lib/avatars.ts`.

---

## Scripts de Verificação

```bash
npm run typecheck   # tsc --noEmit
npm test            # Vitest (unit + API routes + E2EE sync)
npm run lint        # ESLint
npm run build       # Next.js production build
npm run test:e2e    # Playwright E2E (mobile 390x844 + desktop 1440x900)
```
