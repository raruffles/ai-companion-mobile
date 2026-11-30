# TASKS — Assistente de IA Companheiro 3D (PWA Mobile-First)

## Fase 0 — Pesquisa, Engenharia Reversa e Planejamento
- [x] Analisar `rayenfeng/riko_project`, `pixiv/three-vrm`, `pixiv/ChatVRM`, `moeru-ai/airi` e `Open-LLM-VTuber`.
- [x] Mapear e validar licenças CC0/MIT de avatares `.vrm` e animações `.vrma`.
- [x] Documentar arquitetura em `ARCHITECTURE.md` e plano verificável em `TASKS.md`.

## Fase 1 — Bootstrap, Assets Embarcados & Infraestrutura PWA
- [x] Instalar dependências (`three`, `@types/three`, `@pixiv/three-vrm`, `@pixiv/three-vrm-animation`, `openai`, `msedge-tts`, `idb`, `motion`, `@phosphor-icons/react`, `zod`, `vitest`, `@playwright/test`).
- [x] Baixar e validar localmente em `public/models/` os 3 avatares VRM CC0/MIT (`nova.vrm`, `hikari.vrm`, `botbunny.vrm`).
- [x] Baixar e validar localmente em `public/animations/` os arquivos `.vrma` (`idle.vrma`, `talking.vrma`, `thinking.vrma`, `relax.vrma`, `surprised.vrma`, `clapping.vrma`).
- [x] Configurar `.env.example`, `next.config.ts`, `manifest.json`, ícones PWA (`192x192`, `512x512`, `apple-touch-icon`), `viewport-fit=cover`, Service Worker (`public/sw.js`) e hook de Screen Wake Lock API.

## Fase 2 — Motor 3D VRM & Sistema Anti-NPC
- [x] Implementar loader VRM otimizado para mobile (`VRMUtils.removeUnnecessaryVertices`, `combineSkeletons`, `combineMorphs`, clamp DPR, enquadramento automático por altura da cabeça, suporte VRM 0.x e 1.0 + upload customizado via File/IndexedDB).
- [x] Implementar controlador de animações VRMA com `crossFade` suave entre clipes (`idle`, `talking`, `thinking`, `relax`, `surprised`, `clapping`) + fallback procedural se o modelo/clipe falhar.
- [x] Implementar máquina de estados comportamental (`idle`, `listening`, `thinking`, `talking`) com respiração procedural, piscar orgânico seguro, sacadas oculares e `VRMLookAt` suavizado.
- [x] Implementar parser de emoções (`[emotion:...]`) e mapeamento compatível VRM 1.0 (`happy`/`sad`/`angry`/`surprised`/`relaxed`) e VRM 0.x (`joy`/`sorrow`/`angry`/`fun`), cedendo visemas durante a fala.
- [x] Implementar Modo Reação Musical (análise de graves/beat via `AnalyserNode` em microfone ou áudio/batida local).

## Fase 3 — Cérebro (LLM Unificado, Streaming, Memória & Tools)
- [x] Implementar camada unificada compatível com OpenAI SDK (`POST /api/chat`) suportando Groq, OpenRouter Free, Gemini Free, Ollama local e fallback Demo local inteligente (sem erro quando sem chave).
- [x] Implementar os 3 presets de personalidade (`Sarcástico/Gamer`, `Produtivo/Jarvis`, `Amigável/Zen`) com suporte bilíngue (`pt-BR` / `en-US`) e botão **Modo Aleatório** (avatar + voz + personalidade).
- [x] Implementar memória persistente em IndexedDB (`idb`): curto prazo (sessão) + longo prazo (fatos do usuário com resumo/extração automática e painel de inspeção/limpeza).
- [x] Implementar ferramentas reais (Function Calling): clima atual (Open-Meteo sem API key), data/hora local, notas/lembretes persistidos em IndexedDB, cronômetro/alarme com alerta sonoro e busca web gratuita (`/api/tools/search`).

## Fase 4 — Voz (STT, TTS Neural Free & Lip-Sync Formant)
- [x] Implementar STT híbrido: Web Speech API nativa (Push-to-Talk + Modo Contínuo com VAD Web Audio e Barge-In) + fallback Groq Whisper (`POST /api/stt`).
- [x] Implementar TTS neural gratuito (`POST /api/tts` via `msedge-tts` com vozes PT-BR e EN-US + sanitização XML), fallback automático para `window.speechSynthesis` offline e interface modular para Kokoro/Piper.
- [x] Implementar fila de sentenças em baixa latência (`SentenceSplitter` + `TTSQueueManager`) para falar frase a frase durante o streaming.
- [x] Implementar Lip-Sync em tempo real via `AnalyserNode` FFT mapeado para os 5 visemas (`aa`, `ih`, `ou`, `ee`, `oh`) + envelope sintético para fallback SpeechSynthesis.

## Fase 5 — Interface Mobile-First & Modo Holograma (Pepper's Ghost)
- [x] Construir interface dark minimalista/futurista thumb-zone first (`100dvh`, safe areas, tipografia Geist + Geist Mono, Phosphor icons, bottom sheets e `<dialog>` acessíveis com `overscroll-behavior: contain`).
- [x] Construir Modo Holograma 1-toque: fundo `#000000` OLED absoluto, ocultação total da HUD (reaparece com toque duplo), e controles de espelhamento (`flipH`, `flipV`, rotação `0°/90°/180°/270°`, escala e offset X/Y).
- [x] Construir gaveta de Settings mobile (provedor LLM, API key local, modelo, voz, idioma, upload VRM, gerenciamento de memória/notas/alarmes).

## Fase 6 — Testes, Auditoria Visual & Entrega Git
- [x] Escrever testes unitários/integração (`vitest`) cobrindo parser de emoções, divisor de sentenças, tools, memória e API routes.
- [x] Validar `npx tsc --noEmit`, `npm run lint` e `npm run build` sem erros.
- [x] Executar suíte E2E / Visual QA em servidor real via Playwright em viewport Mobile (`390x844`) e Desktop (`1440x900`): carregamento dos VRMs sem erros console/CORS, estados `idle/listening/thinking/talking`, chat + tools + memória, pipeline de voz/lip-sync, modo holograma e manifesto/SW PWA.
- [x] Escrever `README.md` claro com setup em 3 passos (Groq/OpenRouter/Gemini/Ollama e como adicionar novos `.vrm`).
- [x] Inicializar repositório Git em `./ai-companion-mobile`, validar ausência de segredos e subir no GitHub (`raruffles/ai-companion-mobile`).

## Fase 7 — Full-Screen Zero-Chrome, Estúdio Avatar, Open Bot Dia a Dia & Sync PC ↔ Celular
- [x] Modo Full-Screen All-Time sem interface visível por padrão: controles e configurações só aparecem ao tocar na tela (com auto-ocultação) ou ao solicitar por voz/texto (`control_companion`).
- [x] Enquadramento responsivo de câmera **Full Body**, **Medium** e **Close-up** com interpolação suave calculada pela bounding box do VRM.
- [x] Estúdio de Avatar expandido: 6 avatares VRM embarcados (`Nova`, `Orion`, `Kael`, `Seed-san`, `Hikari`, `BotBunny`), upload `.vrm` + importação por URL `.vrm`, 6 temas de estúdio, cor de aura/rim light, escala, altura, ângulo, iluminação e preview de expressões/poses.
- [x] Áudio sempre ligado (`alwaysOnVoice`) com pausa/retomada anti-eco sincronizada ao TTS e Screen Wake Lock ativo.
- [x] Open Bot • Agente Total Dia a Dia: persona `KORA // Open Bot`, tarefas diárias (`manage_tasks`), resumo do dia (`daily_briefing`), calculadora segura + conversão de moedas/unidades (`calculate_and_convert`), ações rápidas mobile/PC (`open_device_action`) e Central Open Bot.
- [x] Sincronização PC ↔ Celular criptografada ponta-a-ponta (AES-256-GCM) via `/api/sync` (Upstash Redis / Vercel Runtime Cache / fallback local) + `BroadcastChannel` + pareamento instantâneo por QR Code (`?pair=CODE`) e comandos remotos.

## Fase 8 — Correção Rotação de Cabeça, Vozes por Personagem (Robô/Cyber/Anime), Sync PC Visível & Controles Alexa/Razer
- [x] Corrigir rotação acumulada da cabeça ao tocar na tela (`vrm-controller.ts`): desfazer offsets procedurais antes de `mixer.update(delta)`, suavizar com clamps anatômicos (`head`, `neck`, `spine`, `chest`) e limitar `lookAtTarget` ao cone frontal, com telemetria `data-head-deg` validada em E2E para VRM 1.0 e VRM 0.x.
- [x] Adicionar perfil de voz por personagem em todos os 6 avatares (`BotBunny` = `robot` Vocoder/Ring-Mod, `Orion` = `cyber-ai`, `Nova`/`Seed-san` = `anime-bright`, `Kael` = `deep-tactical`, `Hikari` = suave) com cadeia DSP real no Web Audio API (`lip-sync.ts`) + saudação falada ao trocar personagem + botão `Testar Voz`.
- [x] Tornar **Sync PC ↔ Celular** impossível de perder: banner de destaque no topo ao tocar na tela (`Sincronizar PC ↔ Celular (QR)`), aba dedicada `Sync PC` com QR Code inline dentro de Configurações e comando de voz `"sincronizar"` / `"qr code"`.
- [x] Implementar funções estilo **Razer Project Ava + Alexa / Google Assistente**: persona `AVA // Razer Gamer`, controle de volume mestre (`aumentar som`, `abaixar som`, `volume X%`, `mudo`), controle de brilho/dimmer noturno, sons ambiente procedurais offline (`chuva`, `cyber-focus`), cooldowns de jogo (`+90s Game`) e **Agenda de Compromissos** (`manage_agenda`) com lembretes falados, sincronização PC ↔ Celular e exportação `.ICS`.

## Fase 9 — Rastreamento de Posição (Razer Ava), Vidinha Inativa com Sono Zzz, Guarda-Roupa 3D & Painel PC (`/pc` sem 3D)
- [x] Implementar rastreamento de posicionamento Esquerda ↔ Direita 100% local (`presence-tracker.ts`): câmera frontal (`FaceDetector` + centróide de pele/movimento em 64×48) com fallback automático para giroscópio/cursor, guiando rotação corporal, deslocamento horizontal na cápsula, olhar e paralaxe 3D sem acúmulo de rotação.
- [x] Implementar Vidinha Inativa autônoma na Cápsula Razer/Gatebox (`vrm-controller.ts`, `vrm-accessories.ts`, `VrmStage.tsx`): entrada caminhando até o centro, passeio esquerda ↔ direita com ciclo procedural de caminhada, espreguiçar/curiosidade, sono após inatividade com olhos fechados e partículas flutuantes **`Z z z`**, anel LED da cápsula, cubos holográficos Gatebox e **Modo Orbe Razer**.
- [x] Implementar Sistema de Controle de Roupas (`wardrobe.ts`, `vrm-wardrobe-applier.ts`, `WardrobePanel.tsx`): classificação automática de materiais protegendo pele/rosto/olhos, 5 presets (`Original`, `Razer Cyber`, `Gatebox Holo`, `Stealth Neon`, `Sakura Pop`), cores por peça (cima, baixo, sapatos, cabelo), brilho neon emissivo, acessórios 3D (`Headset Cat-Ear Razer`, `Visor Cyber`) e toggle de camadas do VRM.
- [x] Criar Painel de Controle dedicado no PC em `/pc` (`PcControllerClient.tsx`) **sem carregar o avatar 3D/WebGL**: controle ao vivo (Acordar, Dormir Zzz, Andar, Rastreamento, Orbe, Volume/Brilho), Guarda-Roupa completo, Histórico de Conversa pesquisável com exportação `.TXT`, Memória de Longo Prazo, Agenda (`.ICS`), Tarefas, Notas e QR Code instantâneo para parear o celular.

## Fase 10 — Otimização Poco M3, Olhos Abertos, Mini-Vida Ativa, Vozes Femininas Naturais & Sync Direto PC → Celular
- [x] Corrigir olhos fechados/estranhos em todos os personagens (`vrm-controller.ts`, `personas.ts`): emoção de descanso `neutral` com `happy`/`relaxed` calibrados para manter olhos 100% abertos (fechando só ao dormir `Zzz`) e `VRMLookAt` centralizado.
- [x] Ativar mini-vida autônoma mesmo em escuta contínua (`state === "listening"`), enquadramento padrão `full-body` e ciclo mais frequente (4–7s) para passeio visível esquerda ↔ direita, aceno, alongamento e sono `Zzz`.
- [x] Otimização Poco M3 / mobile antigo (`storage.ts`, `vrm-controller.ts`, `globals.css`, `CompanionClient.tsx`): DPR `1.0`, `antialias: false`, frame pacing ~32fps, `shadowMap` off, remoção de `backdrop-filter: blur` em mobile, câmera tracking desligada por padrão no mobile, montagem condicional dos modais e tela cheia automática no toque.
- [x] Vozes femininas naturais e distintas sem efeito robótico padrão (`avatars.ts`, `personas.ts`, `api/tts/route.ts`, `scripts/omnivoice_server.py`): 5 vozes neurais femininas em PT-BR (`Thalita`, `Francisca`, `Ava`, `Emma`, `Vivienne`), fallback resiliente Google Neural HTTPS no `/api/tts`, servidor local pronto usando `k2-fsa/OmniVoice` do PC e botão **Aplicar & Sync no Celular** com código curto `KORA-XXXXXX` em `/pc`.

## Fase 11 — Estúdio Dress-Up 3D no PC, Vozes HD Ultra-Naturais, Identidade Própria (Lyra / Zero Razer) & Regra de Vestuário Seguro
- [x] Remover 100% de marcas externas ("Razer", "Project Ava", "Gatebox") e estabelecer identidade própria **Lyra** com nome editável pelo usuário (`companionName`) mantendo todos os 6 avatares embarcados (`Lyra`, `Hikari`, `Kael`, `Seed-san`, `BotBunny`, `Orion`).
- [x] Upgrade definitivo de qualidade de voz (`api/tts/route.ts`, `tts-queue.ts`, `lip-sync.ts`, `storage.ts`): Edge Neural HD 96kbps sem pitch warping, playback via `AudioBufferSourceNode` (acaba com fallback silencioso para Android TTS robótico no Poco M3), EQ quente de estúdio, **Gemini 2.5 Flash Studio HD TTS** gratuito, prévia **Ouvir no PC** e migração automática `settingsVersion: 2` limpando DSP robótico antigo salvo.
- [x] Sistema de Troca de Roupa Dress-Up 3D com proteção estrita de modéstia (`vrm-body-composer.ts`, `vrm-wardrobe-applier.ts`, `vrm-accessories.ts`): 8 looks prontos, blusas/tops removíveis até sutiã base (ou sem camisa no masculino), saias/calças/shorts removíveis até calcinha/cueca boxer obrigatória (**NUNCA sem roupa**), meias 3/4 escolares, sapatos/descalça, 6 estampas procedurais (`Liso`, `Xadrez`, `Jeans`, `Listras`, `Poá`, `Neon`), **Saia Pregueada 3D**, laço de cabelo, óculos, choker, mochila 3D e asas holo.
- [x] Reconstruir HUD do `/pc` estilo jogo de troca de roupa (`PcDressUpStudio.tsx`, `PcControllerClient.tsx`): trilho vertical de categorias à esquerda, personagem 3D ao vivo no centro girando 360° (com opção de pausar 3D), peças/estampas/14 cores/vozes HD à direita e botão **Aplicar & Sync no Celular** no topo.

## Fase 12 — Identidade AINE, Hikari Principal + 3 Heroínas CC0 + ORBX, Enquadramento Máximo, Cadeira & Cama 3D, Cabelos 3D, Acessórios Precisos & Integrações PC
- [x] Estabelecer identidade abreviada criativa **AINE** (*AI Neural Entity*) com chips rápidos (`AINE`, `HEAI`, `NYX`, `KAIRO`, `SCRW`), remover robô (`botbunny.vrm`), tornar **Hikari** a personagem principal, adicionar **3 novas heroínas anime CC0** (`vita.vrm`, `victoria.vrm`, `shino.vrm`), criar o personagem **ORBX** (`procedural://orb`, 0 MB) e restringir upload de `.VRM` exclusivamente ao PC (`/pc`).
- [x] Remover anel superior, centralizar exatamente o eixo X por `hips`/`Box3` em `vrm-controller.ts`, maximizar o enquadramento vertical (`desiredSpanY = height * 1.11`) e adicionar pílula de 1 toque **⛶ Tocar para Tela Cheia** + relógio/data sutil opcional no celular.
- [x] Limpar 100% da interface removendo textos de calcinha/sutiã/cueca e o overlay de pintura corporal para testes limpos sem sobreposição, garantir cores independentes por peça, adicionar **5 estilos de cabelo 3D** (`twintails`, `ponytail`, `odango`, `crown-braid`) e medir `EyeIris`/`Face`/`Torso` reais por VRM em `vrm-accessories.ts` para encaixe preciso de óculos, visor, laço, headset, choker e mochila.
- [x] Expandir mini-vida autônoma (`vrm-furniture.ts`, `vrm-controller.ts`): **Cadeira 3D** deslizando da direita para sentar balançando os pés, **Cochilo rápido (~32s)** com despertar automático e **Cama 3D / Sono Profundo (90s = 1,5 min)** deslizando da esquerda com travesseiro, cobertor e `Z z z`.
- [x] Criar aba **Integrações & PC** (`PcIntegrationsPanel.tsx`, `/api/calendar/ical`, `/api/integrations/webhook`, `scripts/pc_bridge.py`) com importação/sync de Agenda `.ICS`/iCal, APIs gratuitas (Gemini/Groq/OpenRouter/Ollama), CRM/Webhook opcional (desligado por padrão, proteção SSRF) e ponte local autenticada para controle real do PC.

## Fase 13 — Modo Economia de Bateria (Eco), Correção Definitiva de Serrilhado (PC & Mobile) & Modo Pet / Sobreposição de Tela no PC
- [x] Implementar **Modo Economia de Bateria (`batterySaverMode`)** de ponta a ponta (`vrm-controller.ts`, `CompanionClient.tsx`, `AssistantOverlay.tsx`, `SettingsDrawer.tsx`, `PcControllerClient.tsx`, `sync-client.ts`, `demo-brain.ts`): FPS adaptativo (`20 FPS` ativo → `10 FPS` idle → `4 FPS` dormindo/cochilo), fundo OLED preto `#000000`, liberação do Wake Lock durante inatividade, sync lento (`12s`), tracking automático OFF, ocultação de cubos holo, botão 1-toque `Eco Bateria`, badge sutil `ECO` e comandos de voz (`"economia de bateria"`, `"baixo consumo"`).
- [x] Eliminar serrilhado no celular e no PC (`vrm-controller.ts`): hardware MSAA sempre ativo (`antialias: true`), DPR supersampled (`2.0×–2.25×` no PC, `1.65×–1.85×` no celular e `1.35×–1.5×` suave no Eco), upgrade automático de todas as texturas VRM/MToon para `LinearMipmapLinearFilter` + `anisotropy 8×` e `alphaToCoverage` WebGL2 em mechas/bordas recortadas protegendo olhos/rosto.
- [x] Implementar **Modo Pet / Sobreposição de Tela no PC** (`src/app/overlay/page.tsx`, `DesktopOverlayClient.tsx`, `FloatingMiniPetWidget.tsx`, `PcControllerClient.tsx`, `PcIntegrationsPanel.tsx`, `scripts/desktop_overlay.py`): botão **Pet na Tela PC** lançando janela Always-on-Top via Document Picture-in-Picture API (Chrome/Edge), Mini Pet arrastável/redimensionável (`P`/`M`/`G`) na página, rota dedicada `/overlay` com barra de arraste + micro-ações no hover e app nativo Python (`pywebview` / `PySide6` / Chrome `--app`) transparente sem bordas para Linux/Windows.

## Fase 14 — Correção Postura Stand (Zero Mão na Roupa), Cama Lateral Bonita + PC Gamer + Plaquinha/Toquinho/Bravinha, Frustum Inteligente, Roupas Sem Sobreposição, Barra Topo Bateria & Voz Automática/Wake-Word
- [x] Corrigir postura Stand em `vrm-controller.ts` com autocalibração geométrica de sinais de braço/cotovelo (`calibrateBoneSigns`) + abdução natural contínua e micro-movimento orgânico, eliminando 100% o erro de mãos atravessando/ficando por cima da roupa/mangas.
- [x] Reconstruir Cama 3D horizontal lateral estilosa (`vrm-furniture.ts` — cabeceira estofada arredondada, colchão curvo, travesseiro fofo orgânico + almofadinha, edredom matelassê com dobra) + **Mesa PC Gamer 3D** (monitor curvo com tela animada + teclado RGB) + **Plaquinha 3D "Fale comigo!"** + **Toquinho na Tela** (com onda visual) + **Expressão Bravinha/Triste (`pouting`)**.
- [x] Garantir enquadramento inteligente (`computeSafeFitDistance` + `getSafeRoamLimitX`) para que a personagem e todos os móveis/movimentos caibam 100% dentro da tela (mobile 390px, `/overlay` 290px e desktop 1440px), com **ciclo de sono não infinito** (acorda, espreguiça e volta a se movimentar sozinha) e alternância **Proativa (chama para conversar) vs Ociosa (silenciosa)**.
- [x] Restaurar aba **Roupas** sem sobreposição (`wardrobe.ts`, `vrm-wardrobe-applier.ts`, `PcDressUpStudio.tsx`, `WardrobePanel.tsx`) com 8 estilos curados (`Original`, `Vestido Sakura`, `Casual Jeans`, `Colegial Xadrez`, `Streetwear Neon`, `Gótico Elegante`, `Idol Futurista`, `Tricô Cozy`) e texturas procedurais 512px HD compostas sobre a malha nativa (zero texto íntimo, zero bleed-through) + visor cyber refinado.
- [x] Adicionar **Barra Superior rente ao limite da tela** (`CompanionClient.tsx`) com relógio, **barra de bateria real (`navigator.getBattery()`)**, indicador `ECO` e pílula de microfone 1-toque.
- [x] Corrigir reconhecimento automático de voz (`speech-input.ts` sem conflito `getUserMedia` no Android Chrome + separação `sttStartedRef`/`voiceUnlockedRef` em `CompanionClient.tsx`) e adicionar modo opcional por comando de voz (`"Ei AINE"`, `wake-word.ts`).
