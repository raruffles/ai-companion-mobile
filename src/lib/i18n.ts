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
    continuousVad: string;
    hologramOn: string;
    hologramHint: string;
    hideHud: string;
    resetView: string;
    avatarAndPersona: string;
    randomMode: string;
    uploadVrm: string;
    musicMode: string;
    musicDemo: string;
    settings: string;
    chatHistory: string;
    clearChat: string;
    installApp: string;
    wakeLockActive: string;
    providerDemoBanner: string;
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
      continuousMode: string;
      subtitles: string;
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
    listeningHint: "Pode falar agora...",
    thinkingHint: "Processando resposta...",
    tapToTalk: "Falar",
    holdToTalk: "Ouvindo",
    continuousVad: "VAD Contínuo",
    hologramOn: "Modo Holograma",
    hologramHint: "Toque duplo na tela para mostrar/ocultar controles",
    hideHud: "Ocultar HUD",
    resetView: "Centralizar",
    avatarAndPersona: "Avatar & Persona",
    randomMode: "Aleatório",
    uploadVrm: "Importar .VRM",
    musicMode: "Reação Musical",
    musicDemo: "Testar Batida",
    settings: "Ajustes",
    chatHistory: "Conversa",
    clearChat: "Limpar",
    installApp: "Instalar PWA",
    wakeLockActive: "Tela ativa",
    providerDemoBanner: "Demo Local • Configurar LLM grátis",
    tabs: {
      brain: "Cérebro & LLM",
      voice: "Voz & Áudio",
      memory: "Memória & Notas",
    },
    labels: {
      provider: "Provedor gratuito",
      apiKey: "Chave de API (salva só no seu celular)",
      model: "Modelo (opcional — usa padrão gratuito se vazio)",
      ollamaUrl: "URL do Ollama local",
      language: "Idioma padrão",
      lowPower: "Modo economia de GPU (mobile antigo)",
      ttsProvider: "Motor de voz (TTS)",
      ttsVoice: "Voz neural",
      kokoroUrl: "Endpoint Kokoro / Piper (opcional)",
      sttProvider: "Reconhecimento de voz (STT)",
      continuousMode: "Conversa contínua com VAD (hands-free)",
      subtitles: "Mostrar legendas na tela",
      memories: "Memória de longo prazo",
      notes: "Notas e lembretes locais",
      timers: "Cronômetros ativos",
      addMemoryPlaceholder: "Ex.: Prefiro respostas diretas sem rodeios",
      addNotePlaceholder: "Ex.: Comprar café amanhã cedo",
      save: "Salvar",
      close: "Fechar",
      emptyChat: "Diga oi ou pergunte o clima, horário, notas ou cronômetro.",
    },
    quickPrompts: [
      "Como está o clima em São Paulo?",
      "Anota que preciso revisar o projeto às 18h",
      "Inicia um timer de 10 segundos para foco",
      "Que horas são agora?",
    ],
  },
  "en-US": {
    states: {
      idle: "Standby",
      listening: "Listening",
      thinking: "Thinking",
      talking: "Speaking",
    },
    inputPlaceholder: "Ask anything or run a tool...",
    listeningHint: "Listening to your voice...",
    thinkingHint: "Synthesizing response...",
    tapToTalk: "Speak",
    holdToTalk: "Listening",
    continuousVad: "Continuous VAD",
    hologramOn: "Hologram Mode",
    hologramHint: "Double-tap anywhere to show or hide HUD",
    hideHud: "Hide HUD",
    resetView: "Recenter",
    avatarAndPersona: "Avatar & Persona",
    randomMode: "Randomize",
    uploadVrm: "Import .VRM",
    musicMode: "Beat Reactive",
    musicDemo: "Test Beat",
    settings: "Settings",
    chatHistory: "Transcript",
    clearChat: "Clear",
    installApp: "Install PWA",
    wakeLockActive: "Wake Lock",
    providerDemoBanner: "Local Demo • Configure free LLM",
    tabs: {
      brain: "Brain & LLM",
      voice: "Voice & Audio",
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
      continuousMode: "Continuous hands-free VAD mode",
      subtitles: "Show live subtitles",
      memories: "Long-term user memories",
      notes: "Local notes & reminders",
      timers: "Active timers",
      addMemoryPlaceholder: "e.g., I prefer concise technical answers",
      addNotePlaceholder: "e.g., Push git repo tonight",
      save: "Save",
      close: "Close",
      emptyChat: "Say hello or ask for weather, time, notes, or a timer.",
    },
    quickPrompts: [
      "What's the weather in London?",
      "Save a note to ship the release today",
      "Start a 10 second focus timer",
      "What time is it right now?",
    ],
  },
};
