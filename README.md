# KORA — Assistente de IA Companheiro 3D (PWA Mobile-First)

Assistente de IA companheiro 3D em tempo real com avatares VRM, animação procedural anti-NPC + VRMA, voz neural gratuita (Edge-TTS), lip-sync via Web Audio API, ferramentas reais (clima, hora, notas, cronômetro, busca web), memória persistente em IndexedDB e **Modo Holograma Pepper's Ghost 45°** para projeção em acrílico/vidro com tela OLED `#000000`.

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
Você já pode iniciar imediatamente no **Modo Demo Local** (sem chave de API). Para usar modelos completos gratuitamente, copie `.env.example` para `.env.local` **ou** cole sua chave direto na tela **Ajustes** no celular:

```bash
cp .env.example .env.local
```

Provedores 100% gratuitos suportados via SDK compatível com OpenAI:
- **Groq Free** (`https://console.groq.com/keys`) — `llama-3.3-70b-versatile` + Whisper STT (`whisper-large-v3-turbo`)
- **OpenRouter Free** (`https://openrouter.ai/keys`) — `meta-llama/llama-3.3-70b-instruct:free`
- **Google Gemini Free** (`https://aistudio.google.com/apikey`) — `gemini-2.5-flash`
- **Ollama Local** (`http://127.0.0.1:11434/v1`) — `llama3.2`, `qwen2.5` (offline)

### 3. Rodar no celular ou desktop
```bash
npm run dev
```
Acesse `http://localhost:3000` (ou pelo IP local da sua rede Wi-Fi no celular) e toque em **Instalar PWA** no navegador para usar em tela cheia com Screen Wake Lock ativo.

---

## Como Adicionar Novos Avatares `.vrm`

1. **Pelo celular (instantâneo):** toque no nome do avatar atual -> **Importar `.VRM`** -> selecione qualquer arquivo `.vrm` (VRM 0.x ou VRM 1.0). O modelo é salvo localmente no **IndexedDB** do dispositivo e funciona offline.
2. **Embutido no projeto:** copie seu `.vrm` para `public/models/` e registre-o no array `BUILTIN_AVATARS` em `src/lib/avatars.ts`.

---

## Principais Recursos

- **Motor 3D Otimizado para Mobile:** Three.js + `@pixiv/three-vrm` + `@pixiv/three-vrm-animation` com `removeUnnecessaryVertices`, `combineSkeletons`, clamp inteligente de `devicePixelRatio` e pausa automática ao ocultar a aba (`visibilitychange` / `contentvisibilityautostatechange`).
- **Sistema Anti-NPC (4 Estados + VRMA CrossFade):**
  - `idle`: respiração procedural, piscar orgânico com supressão segura, sacadas oculares e balanço corporal.
  - `listening`: contato visual atento, inclinação de cabeça e micro-acenos ao detectar voz.
  - `thinking`: desvio de olhar reflexivo para cima e clipe `thinking.vrma`.
  - `talking`: lip-sync multi-vogais (`aa`, `ih`, `ou`, `ee`, `oh`) via FFT do `AnalyserNode` + emoções (`[emotion:...]`).
  - **Modo Reação Musical:** sincroniza movimentos com batidas graves (<180Hz) via microfone ou sintetizador de teste integrado.
- **Voz Gratuita & Baixa Latência:**
  - **STT:** Web Speech API (Push-to-Talk e modo contínuo com VAD + Barge-In) + Groq Whisper Free.
  - **TTS:** Edge-TTS neural (`pt-BR-FranciscaNeural`, `pt-BR-ThalitaMultilingualNeural`, `pt-BR-AntonioNeural`, além de vozes `en-US`) com fila paralela ordenada por sentença e fallback offline automático para `window.speechSynthesis` (além de adaptador pronto para Kokoro/Piper local).
- **Ferramentas & Memória Persistente:**
  - Clima em tempo real via **Open-Meteo** (sem chave), hora local, notas/lembretes, cronômetro com alarme sonoro, busca web gratuita (DuckDuckGo + Wikipedia) e memória de longo prazo no IndexedDB.
- **Modo Holograma Pepper's Ghost (1 Toque):**
  - Fundo `#000000` OLED absoluto, ocultação total da HUD (reaparece com **toque duplo**), controles de `Flip H`, `Flip V`, rotação `0°/90°/180°/270°` e escala.

---

## Scripts de Verificação

```bash
npm run typecheck   # tsc --noEmit
npm test            # Testes unitários e de rotas API (Vitest)
npm run lint        # ESLint
npm run build       # Build de produção Next.js
npm run test:e2e    # Testes E2E + WebGL + Mobile Viewport (Playwright)
```

---

## Créditos de Assets Open-Source Embarcados

- **Nova (`nova.vrm`):** `VRM1_Constraint_Twist_Sample.vrm` — pixiv Inc. (`pixiv/three-vrm`, MIT).
- **Hikari (`hikari.vrm`):** `sample.vrm` — `tk256ailab/vrm-viewer` (VRM 0.x, licença **CC0**).
- **BotBunny (`botbunny.vrm`):** 100Avatars R3 via `ToxSam/open-source-avatars` (VRM 0.x, licença **CC0**).
- **Animações VRMA:** `pixiv/ChatVRM` (`idle_loop.vrma`, MIT), `yv-was-taken/desktop-waifu` (`talking.vrma`, MIT), `tk256ailab/vrm-viewer` (`Thinking`, `Relax`, `Surprised`, `Clapping`, MIT).
