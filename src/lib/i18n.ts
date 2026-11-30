import type { CompanionState, LanguageCode } from "@/types/companion";

export const UI_COPY: Record<
  LanguageCode,
  {
    states: Record<CompanionState, string>;
    inputPlaceholder: string;
    listeningHint: string;
    thinkingHint: string;
    tapToTalk: string;
    holdToTalk: string;
    alwaysOnActive: string;
    alwaysOnPaused: string;
    continuousVad: string;
    hologramOn: string;
    hologramHint: string;
    hideHud: string;
    resetView: string;
    avatarAndPersona: string;
    randomMode: string;
    uploadVrm: string;
    addVrmUrl: string;
    musicMode: string;
    musicDemo: string;
    settings: string;
    chatHistory: string;
    clearChat: string;
    installApp: string;
    wakeLockActive: string;
    providerDemoBanner: string;
    syncTitle: string;
    openBotTitle: string;
    fullscreenLabel: string;
    tabs: {
      brain: string;
      voice: string;
      memory: string;
    };
    labels: {
      provider: string;
      apiKey: string;
      model: string;
      ollamaUrl: string;
      language: string;
      lowPower: string;
      ttsProvider: string;
      ttsVoice: string;
      kokoroUrl: string;
      sttProvider: string;
      alwaysOnVoice: string;
      continuousMode: string;
      subtitles: string;
      autoFullscreen: string;
      framing: string;
      memories: string;
      notes: string;
      timers: string;
      addMemoryPlaceholder: string;
      addNotePlaceholder: string;
      save: string;
      close: string;
      emptyChat: string;
    };
    quickPrompts: string[];
  }
> = {
  "pt-BR": {
    states: {
      idle: "Presente",
      listening: "Ouvindo",
      thinking: "Pensando",
      talking: "Falando",
    },
    inputPlaceholder: "Fale ou digite um comando...",
    listeningHint: "Sempre ouvindo — pode falar...",
    thinkingHint: "Processando...",
    tapToTalk: "Ligar voz contínua",
    holdToTalk: "Voz sempre ligada",
    alwaysOnActive: "Voz sempre ligada",
    alwaysOnPaused: "Microfone pausado",
    continuousVad: "VAD Contínuo",
    hologramOn: "Modo Holograma",
    hologramHint: "Toque duplo na tela para mostrar/ocultar controles",
    hideHud: "Ocultar HUD",
    resetView: "Centralizar",
    avatarAndPersona: "Estúdio Avatar & Persona",
    randomMode: "Aleatório",
    uploadVrm: "Subir .VRM",
    addVrmUrl: "URL .VRM",
    musicMode: "Reação Musical",
    musicDemo: "Testar Batida",
    settings: "Ajustes",
    chatHistory: "Conversa",
    clearChat: "Limpar",
    installApp: "Instalar PWA",
    wakeLockActive: "Tela ativa",
    providerDemoBanner: "Demo Local • Conectar Groq/Gemini grátis",
    syncTitle: "Sync PC ↔ Celular",
    openBotTitle: "Open Bot • Dia a Dia",
    fullscreenLabel: "Tela cheia",
    tabs: {
      brain: "Cérebro & LLM",
      voice: "Voz & Tela",
      memory: "Memória & Notas",
    },
    labels: {
      provider: "Provedor gratuito",
      apiKey: "Chave de API (salva só no dispositivo)",
      model: "Modelo (opcional — usa padrão gratuito se vazio)",
      ollamaUrl: "URL do Ollama local",
      language: "Idioma padrão",
      lowPower: "Modo economia de GPU (mobile antigo)",
      ttsProvider: "Motor de voz (TTS)",
      ttsVoice: "Voz neural",
      kokoroUrl: "Endpoint Kokoro / Piper (opcional)",
      sttProvider: "Reconhecimento de voz (STT)",
      alwaysOnVoice: "Áudio ligado sempre (conversa contínua automática)",
      continuousMode: "Reconhecimento contínuo (VAD hands-free)",
      subtitles: "Mostrar legendas temporárias ao falar",
      autoFullscreen: "Entrar em tela cheia ao tocar",
      framing: "Enquadramento da câmera",
      memories: "Memória de longo prazo",
      notes: "Notas e lembretes locais",
      timers: "Cronômetros ativos",
      addMemoryPlaceholder: "Ex.: Prefiro respostas diretas sem rodeios",
      addNotePlaceholder: "Ex.: Comprar café amanhã cedo",
      save: "Salvar",
      close: "Fechar",
      emptyChat: "Fale naturalmente ou teste um comando Open Bot abaixo.",
    },
    quickPrompts: [
      "Resumo do meu dia",
      "Mudar câmera para Full Body",
      "Criar tarefa revisar projeto às 18:00",
      "Quanto é 100 dólares em reais?",
    ],
  },
  "en-US": {
    states: {
      idle: "Standby",
      listening: "Listening",
      thinking: "Thinking",
      talking: "Speaking",
    },
    inputPlaceholder: "Speak or type a command...",
    listeningHint: "Always listening — speak anytime...",
    thinkingHint: "Synthesizing...",
    tapToTalk: "Enable Always-On Voice",
    holdToTalk: "Always-On Voice Active",
    alwaysOnActive: "Always-On Voice",
    alwaysOnPaused: "Mic paused",
    continuousVad: "Continuous VAD",
    hologramOn: "Hologram Mode",
    hologramHint: "Double-tap anywhere to show or hide HUD",
    hideHud: "Hide HUD",
    resetView: "Recenter",
    avatarAndPersona: "Avatar Studio & Persona",
    randomMode: "Randomize",
    uploadVrm: "Upload .VRM",
    addVrmUrl: "VRM URL",
    musicMode: "Beat Reactive",
    musicDemo: "Test Beat",
    settings: "Settings",
    chatHistory: "Transcript",
    clearChat: "Clear",
    installApp: "Install PWA",
    wakeLockActive: "Wake Lock",
    providerDemoBanner: "Local Demo • Connect free Groq/Gemini",
    syncTitle: "PC ↔ Mobile Sync",
    openBotTitle: "Open Bot • Daily Hub",
    fullscreenLabel: "Fullscreen",
    tabs: {
      brain: "Brain & LLM",
      voice: "Voice & Screen",
      memory: "Memory & Notes",
    },
    labels: {
      provider: "Free LLM Provider",
      apiKey: "API Key (stored locally on device)",
      model: "Model (optional — defaults to free tier)",
      ollamaUrl: "Local Ollama URL",
      language: "Interface & Speech Language",
      lowPower: "Low-power GPU mode",
      ttsProvider: "Speech Synthesis (TTS)",
      ttsVoice: "Neural Voice",
      kokoroUrl: "Kokoro / Piper Endpoint (optional)",
      sttProvider: "Speech Recognition (STT)",
      alwaysOnVoice: "Always-on hands-free voice conversation",
      continuousMode: "Continuous VAD listening",
      subtitles: "Show temporary captions while speaking",
      autoFullscreen: "Auto-enter fullscreen on tap",
      framing: "Camera Framing",
      memories: "Long-term user memories",
      notes: "Local notes & reminders",
      timers: "Active timers",
      addMemoryPlaceholder: "e.g., I prefer concise technical answers",
      addNotePlaceholder: "e.g., Push git repo tonight",
      save: "Save",
      close: "Close",
      emptyChat: "Speak freely or test a daily Open Bot command below.",
    },
    quickPrompts: [
      "Give me my daily briefing",
      "Switch camera to Full Body",
      "Create task review deployment at 18:00",
      "Convert 100 USD to BRL",
    ],
  },
};
