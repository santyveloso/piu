import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { AppHeader } from './components/AppHeader';
import { ChatView } from './components/ChatView';
import { Composer } from './components/Composer';
import { ContactsView } from './components/ContactsView';
import { DebugMenu } from './components/DebugMenu';
import { FamilyPanel } from './components/FamilyPanel';
import { FamilyView } from './components/FamilyView';
import { MenuSheet } from './components/MenuSheet';
import { CANARY_NAME } from './components/piu';
import { ProfileSheet } from './components/ProfileSheet';
import { TabBar, type ElderTab } from './components/TabBar';
import { TodayView } from './components/TodayView';
import { FirstDay } from './first-day/FirstDay';
import { Preferences } from './first-day/Preferences';
import { applyTextSize, type QuestionId } from './first-day/profile';
import { useProfile } from './first-day/useProfile';
import {
  confirmReminderLog,
  fetchElderOverview,
  fetchElderStatus,
  fetchMessages,
  markOptionSelected,
  sendChatMessage,
  sendImageMessage,
  sendVoiceMessage,
  snoozeReminderLog,
  transcribeAudio,
  type ChatApiResponse,
  type ElderOverview,
} from './services/api';
import type { CanaryState, ChatMessage, ChatOption } from './types/canary';

const MIN_RECORDING_MS = 250;
/** Se a pessoa se esquecer do microfone ligado, ele desliga-se. */
const MAX_LISTENING_MS = 60000;
const LIVE_WHISPER_INTERVAL_MS = 1200;
const STATUS_POLL_INTERVAL_MS = 10000;

interface BrowserSpeechRecognitionEvent {
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [index: number]: { transcript: string };
    };
  };
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function getPreferredMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return '';
}

function notifyBrowser(title: string, body: string) {
  if (typeof Notification === 'undefined') return;
  if (Notification.permission === 'granted') {
    new Notification(title, { body, icon: '/icons/icon-192.png' });
  }
}

export function App() {
  const [route, setRoute] = useState<'elder' | 'family'>(() =>
    window.location.pathname.startsWith('/familia') ? 'family' : 'elder'
  );
  const [activeTab, setActiveTab] = useState<ElderTab>('chat');
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  /** Fechadas (null), na lista, ou logo numa pergunta. */
  const [preferences, setPreferences] = useState<'list' | QuestionId | null>(null);
  const profileActions = useProfile();
  const { profile } = profileActions;
  const inputMode = profile?.input_mode ?? 'voice';
  const [isReading, setIsReading] = useState(false);
  const [overview, setOverview] = useState<ElderOverview | null>(null);
  const [hasDueReminder, setHasDueReminder] = useState(false);
  const [, setOpenAlertsCount] = useState(0);
  const [state, setState] = useState<CanaryState>('idle');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [hasLoadedMessages, setHasLoadedMessages] = useState(false);
  const [draft, setDraft] = useState('');
  const [isDebugOpen, setIsDebugOpen] = useState(false);
  const [isStateLocked, setIsStateLocked] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordingStartRef = useRef<number>(0);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const speechWorkedRef = useRef<boolean>(false);
  const whisperTimerRef = useRef<number | null>(null);
  const whisperInFlightRef = useRef<boolean>(false);
  const isHoldingRef = useRef<boolean>(false);
  const baseDraftRef = useRef<string>('');
  const draftRef = useRef<string>('');
  const isStateLockedRef = useRef<boolean>(false);
  const isBusyRef = useRef<boolean>(false);
  const messagesRef = useRef<ChatMessage[]>([]);
  const lastDueLogIdRef = useRef<number | null>(null);
  const inputModeRef = useRef(inputMode);

  useEffect(() => {
    function handlePopState() {
      setRoute(window.location.pathname.startsWith('/familia') ? 'family' : 'elder');
    }
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = useCallback((next: 'elder' | 'family') => {
    const path = next === 'family' ? '/familia' : '/';
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setIsDebugOpen(false);
    setIsMenuOpen(false);
    setRoute(next);
  }, []);

  const selectTab = useCallback((tab: ElderTab) => {
    setActiveTab(tab);
    setIsMenuOpen(false);
  }, []);

  useEffect(() => {
    draftRef.current = draft;
    if (isHoldingRef.current && inputRef.current) {
      inputRef.current.scrollLeft = inputRef.current.scrollWidth;
    }
  }, [draft]);

  useEffect(() => {
    isStateLockedRef.current = isStateLocked;
  }, [isStateLocked]);

  useEffect(() => {
    isBusyRef.current = isBusy;
  }, [isBusy]);

  useEffect(() => {
    inputModeRef.current = inputMode;
  }, [inputMode]);

  // As preferências são da pessoa: a Área da família fica com a letra normal.
  useEffect(() => {
    applyTextSize(route === 'elder' ? profile?.text_size : 'normal');
  }, [route, profile?.text_size]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  const reloadMessages = useCallback(async () => {
    try {
      const loaded = await fetchMessages();
      setMessages(loaded);
    } catch {
      // Keep existing UI if offline temporarily.
    } finally {
      setHasLoadedMessages(true);
    }
  }, []);

  const reloadOverview = useCallback(async () => {
    try {
      const data = await fetchElderOverview();
      setOverview(data);
    } catch {
      // Keep existing overview if offline temporarily.
    }
  }, []);

  // Load persisted messages when entering the elder screen.
  useEffect(() => {
    if (route === 'elder') {
      void reloadMessages();
      void reloadOverview();
    }
  }, [route, reloadMessages, reloadOverview]);

  // Refresh overview whenever switching to a non-chat tab.
  useEffect(() => {
    if (route === 'elder' && activeTab !== 'chat') {
      void reloadOverview();
    }
  }, [route, activeTab, reloadOverview]);

  // Poll for due reminders / missed-dose alerts triggered by the scheduler or family panel.
  useEffect(() => {
    if (route !== 'elder') return;

    const poll = async () => {
      if (isBusyRef.current || isHoldingRef.current) return;
      const status = await fetchElderStatus();
      setHasDueReminder(Boolean(status.due_reminder));
      setOpenAlertsCount(status.open_alerts_count ?? 0);
      if (status.due_reminder) {
        if (!isStateLockedRef.current) setState('reminder');
        if (lastDueLogIdRef.current !== status.due_reminder.log_id) {
          lastDueLogIdRef.current = status.due_reminder.log_id;
          void reloadMessages();
          void reloadOverview();
          notifyBrowser(
            `Lembrete · ${status.due_reminder.time_hhmm}`,
            status.due_reminder.title
          );
        }
      } else {
        lastDueLogIdRef.current = null;
        if (!isStateLockedRef.current && status.has_missed_alert) {
          setState('concerned');
        }
      }
    };

    void poll();
    const id = window.setInterval(() => void poll(), STATUS_POLL_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [route, reloadMessages, reloadOverview]);

  useEffect(() => {
    if (activeTab === 'chat') {
      feedEndRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
    }
  }, [messages, state, activeTab]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.shiftKey && event.key.toLowerCase() === 'd') {
        setIsDebugOpen((open) => !open);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const stopAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
  }, []);

  const stopWhisperPolling = useCallback(() => {
    if (whisperTimerRef.current !== null) {
      window.clearInterval(whisperTimerRef.current);
      whisperTimerRef.current = null;
    }
    whisperInFlightRef.current = false;
  }, []);

  const playReplyAudio = useCallback(
    (audioUrl: string, endState: CanaryState) => {
      stopAudio();
      const audio = audioRef.current ?? new Audio();
      audioRef.current = audio;
      audio.src = audioUrl;

      const finish = () => {
        if (!isStateLockedRef.current) {
          setState(endState);
        }
      };

      audio.onended = finish;
      audio.onerror = finish;

      setState('speaking');
      audio.play().catch(() => {
        finish();
      });
    },
    [stopAudio]
  );

  const applyCanaryResponse = useCallback(
    (response: ChatApiResponse, tempUserId?: string) => {
      const nextState: CanaryState = response.state || 'idle';
      const newMessage: ChatMessage = {
        id: response.canary_message_id || `msg-${Date.now()}-canary`,
        sender: 'canary',
        title: response.title || undefined,
        body: response.reply,
        options: response.options.length > 0 ? response.options : undefined,
        audioUrl: response.audio_url || undefined,
        isEmergency: response.is_emergency || false,
        callAction: response.call_action || undefined,
        reminderLogId: response.reminder_log_id || undefined,
      };
      setMessages((prev) => {
        const updated =
          tempUserId && response.user_message_id
            ? prev.map((m) =>
                m.id === tempUserId ? { ...m, id: response.user_message_id! } : m
              )
            : prev;
        return [...updated, newMessage];
      });

      // Quem prefere escrever lê a resposta e só a ouve se tocar em «Ouvir».
      const speaksAloud = inputModeRef.current === 'voice';
      if (response.audio_url && speaksAloud && !isStateLockedRef.current) {
        playReplyAudio(response.audio_url, nextState);
      } else if (!isStateLockedRef.current) {
        setState(nextState);
      }
    },
    [playReplyAudio]
  );

  const appendErrorMessage = useCallback((text: string) => {
    setMessages((prev) => [
      ...prev,
      { id: `msg-${Date.now()}-err`, sender: 'canary', body: text },
    ]);
    if (!isStateLockedRef.current) {
      setState('idle');
    }
  }, []);

  const handleSendTextMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || isBusyRef.current) return;

      stopAudio();
      setIsStateLocked(false);
      setIsBusy(true);
      setState('thinking');

      const historySnapshot = messagesRef.current;
      const tempId = `tmp-${Date.now()}-user`;
      setMessages((prev) => [
        ...prev,
        { id: tempId, sender: 'user', body: trimmed },
      ]);

      try {
        const response = await sendChatMessage(trimmed, historySnapshot);
        applyCanaryResponse(response, tempId);
      } catch {
        appendErrorMessage(
          'Desculpe, não consegui ligar-me agora. Tente novamente daqui a pouco.'
        );
      } finally {
        setIsBusy(false);
      }
    },
    [appendErrorMessage, applyCanaryResponse, stopAudio]
  );

  const handleSendDraft = useCallback(() => {
    const trimmed = draftRef.current.trim();
    if (!trimmed) return;
    setDraft('');
    draftRef.current = '';
    void handleSendTextMessage(trimmed);
  }, [handleSendTextMessage]);

  const handleReminderAction = useCallback(
    async (logId: number, action: 'confirm' | 'snooze', label?: string) => {
      if (isBusyRef.current) return;
      stopAudio();
      setIsStateLocked(false);
      setIsBusy(true);
      setState('thinking');
      const userLabel =
        label ?? (action === 'confirm' ? 'Já tomei' : 'Lembrar daqui a 15 minutos');
      const tempId = `tmp-${Date.now()}-opt`;
      setMessages((prev) => [
        ...prev,
        { id: tempId, sender: 'user', body: userLabel },
      ]);
      try {
        const response =
          action === 'confirm'
            ? await confirmReminderLog(logId)
            : await snoozeReminderLog(logId, 15);
        lastDueLogIdRef.current = null;
        setHasDueReminder(false);
        applyCanaryResponse(response, tempId);
        void reloadOverview();
      } catch {
        appendErrorMessage('Não consegui registar agora. Tente novamente.');
      } finally {
        setIsBusy(false);
      }
    },
    [appendErrorMessage, applyCanaryResponse, reloadOverview, stopAudio]
  );

  const handleSelectOption = useCallback(
    async (messageId: string, option: ChatOption) => {
      if (isBusyRef.current) return;
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === messageId ? { ...msg, selectedOptionId: option.id } : msg
        )
      );
      void markOptionSelected(messageId, option.id);

      // Direct handlers for due reminder confirmation / snooze options.
      const confirmMatch = option.id.match(/^confirm-log-(\d+)$/);
      const snoozeMatch = option.id.match(/^snooze-log-(\d+)$/);
      if (confirmMatch) {
        await handleReminderAction(Number(confirmMatch[1]), 'confirm', option.label);
        return;
      }
      if (snoozeMatch) {
        await handleReminderAction(Number(snoozeMatch[1]), 'snooze', option.label);
        return;
      }

      void handleSendTextMessage(option.label);
    },
    [handleReminderAction, handleSendTextMessage]
  );

  const handleFileChange = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file || isBusyRef.current) return;

      stopAudio();
      setIsStateLocked(false);
      setIsBusy(true);
      setState('thinking');
      setIsReading(true);
      const tempId = `tmp-${Date.now()}-img`;
      setMessages((prev) => [
        ...prev,
        { id: tempId, sender: 'user', body: `Foto enviada (${file.name})` },
      ]);

      try {
        const response = await sendImageMessage(file);
        applyCanaryResponse(response, tempId);
      } catch {
        appendErrorMessage(
          'Não consegui ler a foto agora. Pode tentar outra vez com mais luz.'
        );
      } finally {
        setIsReading(false);
        setIsBusy(false);
      }
    },
    [appendErrorMessage, applyCanaryResponse, stopAudio]
  );

  const startWhisperLivePolling = useCallback(() => {
    if (whisperTimerRef.current !== null) return;
    whisperTimerRef.current = window.setInterval(async () => {
      if (!isHoldingRef.current || whisperInFlightRef.current) return;
      if (speechWorkedRef.current) return;
      const recorder = recorderRef.current;
      if (!recorder || chunksRef.current.length === 0) return;

      const blob = new Blob(chunksRef.current, {
        type: recorder.mimeType || 'audio/webm',
      });
      if (blob.size < 1200) return;

      whisperInFlightRef.current = true;
      try {
        const partial = await transcribeAudio(blob);
        if (partial && isHoldingRef.current && !speechWorkedRef.current) {
          const combined = baseDraftRef.current
            ? `${baseDraftRef.current} ${partial}`
            : partial;
          setDraft(combined);
          draftRef.current = combined;
        }
      } finally {
        whisperInFlightRef.current = false;
      }
    }, LIVE_WHISPER_INTERVAL_MS);
  }, []);

  const handlePressStart = useCallback(async () => {
    if (isBusyRef.current) return;
    stopAudio();
    stopWhisperPolling();
    setIsStateLocked(false);

    // Ask notification permission once on a user gesture (safe if ignored).
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }

    isHoldingRef.current = true;
    speechWorkedRef.current = false;
    baseDraftRef.current = draftRef.current.trim();
    recordingStartRef.current = Date.now();
    chunksRef.current = [];

    const SpeechCtor = getSpeechRecognitionCtor();
    if (SpeechCtor) {
      try {
        const recognition = new SpeechCtor();
        recognition.lang = 'pt-PT';
        recognition.continuous = true;
        recognition.interimResults = true;

        recognition.onresult = (event) => {
          speechWorkedRef.current = true;
          stopWhisperPolling();
          let transcript = '';
          for (let i = 0; i < event.results.length; i += 1) {
            transcript += event.results[i][0].transcript;
          }
          const cleaned = transcript.trim();
          const combined = baseDraftRef.current
            ? cleaned
              ? `${baseDraftRef.current} ${cleaned}`
              : baseDraftRef.current
            : cleaned;
          setDraft(combined);
          draftRef.current = combined;
        };

        recognition.onerror = () => {
          if (isHoldingRef.current && !speechWorkedRef.current) {
            startWhisperLivePolling();
          }
        };

        recognitionRef.current = recognition;
        recognition.start();
      } catch {
        recognitionRef.current = null;
      }
    }

    if (navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!isHoldingRef.current) {
          for (const track of stream.getTracks()) track.stop();
          return;
        }
        const mimeType = getPreferredMimeType();
        const recorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream);

        recorderRef.current = recorder;

        recorder.ondataavailable = (event) => {
          if (event.data.size > 0) chunksRef.current.push(event.data);
        };

        recorder.onstop = async () => {
          for (const track of stream.getTracks()) track.stop();
          stopWhisperPolling();

          const duration = Date.now() - recordingStartRef.current;
          const blob = new Blob(chunksRef.current, {
            type: recorder.mimeType || 'audio/webm',
          });
          chunksRef.current = [];
          recorderRef.current = null;

          if (duration < MIN_RECORDING_MS) {
            setState('idle');
            return;
          }

          // O texto do browser já vem completo. O da nossa transcrição ao vivo é só um rascunho, a que
          // faltam as últimas palavras: nesse caso segue o áudio inteiro.
          const liveText = draftRef.current.trim();
          if (speechWorkedRef.current && liveText && liveText !== baseDraftRef.current) {
            setDraft('');
            draftRef.current = '';
            void handleSendTextMessage(liveText);
            return;
          }

          setDraft(baseDraftRef.current);
          draftRef.current = baseDraftRef.current;

          if (blob.size < 400) {
            setState('idle');
            return;
          }

          setIsBusy(true);
          setState('thinking');
          const historySnapshot = messagesRef.current;
          try {
            const response = await sendVoiceMessage(blob, historySnapshot);
            if (response.transcript) {
              setMessages((prev) => [
                ...prev,
                {
                  id: response.user_message_id || `msg-${Date.now()}-voice`,
                  sender: 'user',
                  body: response.transcript,
                },
              ]);
            }
            applyCanaryResponse(response);
          } catch {
            appendErrorMessage(
              'Não consegui processar a sua voz agora. Pode tentar outra vez ou escrever.'
            );
          } finally {
            setIsBusy(false);
          }
        };

        recorder.start(600);
        if (!recognitionRef.current) {
          startWhisperLivePolling();
        }
        setState('listening');
        return;
      } catch {
        if (recognitionRef.current) {
          setState('listening');
          return;
        }
      }
    }

    if (recognitionRef.current) {
      setState('listening');
      return;
    }

    isHoldingRef.current = false;
    appendErrorMessage(
      'O microfone não está disponível neste navegador. Em rede local precisa de HTTPS, mas pode escrever a sua mensagem aqui em baixo.'
    );
  }, [
    appendErrorMessage,
    applyCanaryResponse,
    handleSendTextMessage,
    startWhisperLivePolling,
    stopAudio,
    stopWhisperPolling,
  ]);

  const handlePressEnd = useCallback(() => {
    if (!isHoldingRef.current) return;
    isHoldingRef.current = false;
    stopWhisperPolling();

    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    if (recognition) {
      try {
        recognition.stop();
      } catch {
        // Ignore if already ended.
      }
    }

    const recorder = recorderRef.current;
    if (recorder && recorder.state === 'recording') {
      recorder.stop();
      return;
    }

    const liveText = draftRef.current.trim();
    if (liveText && liveText !== baseDraftRef.current) {
      setDraft('');
      draftRef.current = '';
      void handleSendTextMessage(liveText);
    } else if (state === 'listening') {
      setState('idle');
    }
  }, [handleSendTextMessage, state, stopWhisperPolling]);

  useEffect(() => {
    if (state !== 'listening' || isStateLocked) return;
    const id = window.setTimeout(handlePressEnd, MAX_LISTENING_MS);
    return () => window.clearTimeout(id);
  }, [state, isStateLocked, handlePressEnd]);

  const handleForceState = useCallback(
    (nextState: CanaryState) => {
      stopAudio();
      setIsStateLocked(true);
      setState(nextState);
    },
    [stopAudio]
  );

  const handleResetAuto = useCallback(() => {
    stopAudio();
    setIsStateLocked(false);
    setState('idle');
  }, [stopAudio]);

  if (route === 'family') {
    return <FamilyPanel onBack={() => navigate('elder')} />;
  }

  // Um instante em branco, para não mostrar a app antes de saber se é o primeiro dia.
  if (!profileActions.isLoaded) return <div className="pu" />;

  const contacts = overview?.contacts ?? null;

  if (profile && !profile.onboarded) {
    return <FirstDay actions={profileActions} contacts={contacts ?? []} />;
  }

  const isListening = state === 'listening';

  const goToChat = () => {
    setIsProfileOpen(false);
    setActiveTab('chat');
  };

  return (
    <div className="pu">
      <AppHeader
        state={state}
        isReading={isReading}
        yourTurn={activeTab === 'chat' ? inputMode : undefined}
        onOpenMenu={() => setIsMenuOpen(true)}
        onOpenProfile={() => setIsProfileOpen(true)}
      />

      <main key={activeTab} className="pu-main" aria-label={activeTab === 'chat' ? `Conversa com o ${CANARY_NAME}` : undefined}>
        {activeTab === 'chat' && (
          <ChatView
            personName={profile?.preferred_name ?? null}
            messages={messages}
            hasLoaded={hasLoadedMessages}
            state={state}
            isBusy={isBusy}
            isReading={isReading}
            endRef={feedEndRef}
            onSelectOption={(id, option) => void handleSelectOption(id, option)}
            onReplayAudio={(url) => playReplyAudio(url, 'idle')}
            onAsk={(text) => void handleSendTextMessage(text)}
            onReadLetter={() => fileInputRef.current?.click()}
          />
        )}
        {activeTab === 'today' && (
          <TodayView
            overview={overview}
            onConfirmDue={(logId) => void handleReminderAction(logId, 'confirm')}
            onSnoozeDue={(logId) => void handleReminderAction(logId, 'snooze')}
          />
        )}
        {activeTab === 'family' && (
          <FamilyView
            contacts={contacts}
            helpContactId={profile?.help_contact_id ?? null}
            wantsInvite={profile?.wants_invite ?? false}
            onInvite={() => setPreferences('invite')}
          />
        )}
        {activeTab === 'contacts' && (
          <ContactsView contacts={contacts} helpContactId={profile?.help_contact_id ?? null} />
        )}
      </main>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        onChange={(e) => void handleFileChange(e)}
      />

      {activeTab === 'chat' && (
        <Composer
          key={inputMode}
          inputMode={inputMode}
          inputRef={inputRef}
          draft={draft}
          isListening={isListening}
          isBusy={isBusy}
          onDraftChange={setDraft}
          onSend={handleSendDraft}
          onTalkStart={() => void handlePressStart()}
          onTalkStop={handlePressEnd}
          onReadLetter={() => fileInputRef.current?.click()}
        />
      )}

      <TabBar active={activeTab} todayHasSomething={hasDueReminder} onSelect={selectTab} />

      {isProfileOpen && (
        <ProfileSheet
          onClose={() => setIsProfileOpen(false)}
          onTalk={goToChat}
          onReadLetter={() => {
            goToChat();
            fileInputRef.current?.click();
          }}
          onReminder={() => {
            goToChat();
            void handleSendTextMessage('Quero criar um lembrete');
          }}
        />
      )}

      {preferences && (
        <Preferences
          actions={profileActions}
          contacts={contacts ?? []}
          startAt={preferences === 'list' ? undefined : preferences}
          onClose={() => {
            setPreferences(null);
            void reloadOverview(); // pode haver um contacto novo
          }}
        />
      )}

      {isMenuOpen && (
        <MenuSheet
          onClose={() => setIsMenuOpen(false)}
          onOpenPreferences={() => {
            setIsMenuOpen(false);
            setPreferences('list');
          }}
          onOpenProfile={() => {
            setIsMenuOpen(false);
            setIsProfileOpen(true);
          }}
          onOpenFamilyPanel={() => navigate('family')}
          onOpenDebug={() => {
            setIsMenuOpen(false);
            setIsDebugOpen(true);
          }}
        />
      )}

      <DebugMenu
        isOpen={isDebugOpen}
        currentState={state}
        isLocked={isStateLocked}
        onSelectState={handleForceState}
        onResetAuto={handleResetAuto}
        onOpenFamily={() => navigate('family')}
        onClose={() => setIsDebugOpen(false)}
      />
    </div>
  );
}
