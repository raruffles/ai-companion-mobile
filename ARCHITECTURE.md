# Arquitetura — KORA 3D AI Companion (Mobile-First PWA)

## 1. Síntese da Pesquisa & Engenharia Reversa (Fase 0)

Antes da implementação, os seguintes projetos open-source foram analisados para extrair padrões de baixa latência, renderização mobile e animação expressiva:

### 1.1 `rayenfeng/riko_project` (MIT)
- **Pipeline modular:** separação clara entre ASR (`riko/asr.py`), LLM (`riko/llm.py`), TTS (`riko/tts.py`) e Viewer (`client/index.html`).
- **Enquadramento adaptativo de câmera:** cálculo da altura da cabeça via `vrm.humanoid.getNormalizedBoneNode('head').getWorldPosition()` (`cameraY = headY * 0.94`, distância proporcional `headY * 1.37`) para enquadrar modelos altos e baixos consistentemente.
- **Compatibilidade VRM 0.x vs 1.0:** uso de `VRMUtils.rotateVRM0(vrm)` e espelhamento de ângulo de braços conforme `vrm.meta.metaVersion`.
- **Normalização adaptativa de volume:** tracking de pico decrescente (`loudest = Math.max(0.05, loudest * 0.995, level)`) para que vozes baixas ou altas movam a boca com amplitude natural.

### 1.2 `pixiv/three-vrm` v3.6.0 & `pixiv/ChatVRM` (MIT)
- **Otimização WebGL para mobile:** `VRMUtils.removeUnnecessaryVertices()`, `VRMUtils.combineSkeletons()` / `removeUnnecessaryJoints()`, `VRMUtils.combineMorphs()`, clamp de `devicePixelRatio` (`<= 2`) e `frustumCulled = false` para evitar desaparecimento em animações.
- **VRMA (`@pixiv/three-vrm-animation`):** carregamento unificado no `GLTFLoader` com `VRMLoaderPlugin` + `VRMAnimationLoaderPlugin`, `VRMLookAtQuaternionProxy(vrm.lookAt)` e `createVRMAnimationClip(vrmAnimation, vrm)`.
- **Smooth LookAt (`VRMLookAtSmoother`):** interpolação exponencial independente de FPS (`k = 1 - Math.exp(-smoothFactor * delta)`), limites angulares de yaw/pitch e participação parcial do osso `head`.

### 1.3 `moeru-ai/airi` & `Open-LLM-VTuber`
- **Sistema Anti-NPC (`airi`):**
  - **Piscar seguro (`useBlink`):** intervalos orgânicos (1.5s–5.5s), curva senoidal (~180ms) e supressão segura durante emoções intensas para evitar pálpebras travadas.
  - **Sacadas oculares (`eye-motions`):** distribuição probabilística de intervalos para micro-desvios de olhar naturais.
  - **Gerenciador de emoções não-destrutivo (`useVRMEmote`):** transição interpolada (`easeInOutCubic`), intensidades controladas (`0.7`–`0.8` em vez de `1.0` bruto) e **cedência dos visemas de boca** (`aa`, `ee`, `ih`, `oh`, `ou`) durante lip-sync ativo.
  - **Driver de vogais para Lip-Sync (`WLipSyncVowelDriver`):** seleção de vogal dominante + secundária via análise espectral Web Audio com attack/release exponencial e histerese de silêncio (`160ms`).
- **Baixa Latência (`Open-LLM-VTuber`):**
  - Streaming SSE do LLM dividido por pontuação de sentenças em tempo real (`SentenceSplitter`), alimentando uma fila ordenada de síntese paralela (`TTSQueueManager`) e suportando **Barge-In** (interrupção imediata ao usuário falar ou tocar no microfone).

### 1.4 Assets Embarcados (CC0 / MIT)
- **Modelos VRM embarcados em `public/models/`:**
  - `nova.vrm` — `VRM1_Constraint_Twist_Sample.vrm` (pixiv Inc., VRM 1.0, uso comercial e redistribuição permitidos sem crédito obrigatório).
  - `hikari.vrm` — `tk256ailab/vrm-viewer/VRM/sample.vrm` (VRM 0.x, licença **CC0**).
  - `botbunny.vrm` — `100Avatars R3` via `ToxSam/open-source-avatars` (4.4 MB, VRM 0.x, licença **CC0**, otimizado para carregamento ultrarrápido em redes móveis).
- **Animações VRMA embarcadas em `public/animations/`:**
  - `idle.vrma` (`pixiv/ChatVRM`, MIT)
  - `talking.vrma` (`yv-was-taken/desktop-waifu`, MIT)
  - `thinking.vrma`, `relax.vrma`, `surprised.vrma`, `clapping.vrma` (`tk256ailab/vrm-viewer`, MIT)

---

## 2. Arquitetura do Sistema

```text
[Mobile PWA UI (Next.js App Router + Tailwind v4 + Motion)]
   ├── Fullscreen 3D Canvas (Three.js + @pixiv/three-vrm + three-vrm-animation)
   │     ├── VRMA CrossFade Mixer (idle / talking / thinking / relax / surprised / clapping)
   │     ├── Procedural Anti-NPC Layer (breathing, blink, saccades, head tilt/nods, music beat)
   │     ├── Lip-Sync Formant Analyzer (Web Audio AnalyserNode -> aa/ih/ou/ee/oh + synthetic fallback)
   │     └── Pepper's Ghost Hologram Mode (#000000 OLED, double-tap HUD, flipH/V, rotate, scale)
   ├── Voice Pipeline (Web Speech STT / Groq Whisper -> Sentence Queue -> Edge-TTS / Web Speech / Kokoro)
   ├── Local Persistence (IndexedDB via idb: chat_sessions, long_term_memories, notes, custom_vrms)
   └── API Routes (Next.js Server — 100% Free Tier, Zero Paid Deps)
         ├── POST /api/chat      -> Unified OpenAI SDK (Groq / OpenRouter / Gemini / Ollama / Local Demo)
         ├── POST /api/tts       -> Edge-TTS Neural Stream (PT-BR / EN-US) + Kokoro/Piper adapter
         ├── POST /api/stt       -> Groq Whisper Free fallback
         └── GET  /api/tools/*   -> Open-Meteo Weather & DuckDuckGo/Wikipedia Search proxy
```
