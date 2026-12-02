import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Compass,
  Copy,
  CornerDownLeft,
  Globe,
  Languages,
  MessageSquare,
  Mic,
  MicOff,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { Button } from '../ui/Primitives.jsx';
import { useAlexa } from '../../context/AlexaContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { aiService } from '../../services/portfolioService.js';

const PAGE_PROMPTS = {
  landing: [
    'How does PortiAI work from start to publish?',
    'Which template is suitable for a Full Stack Developer?',
    'Explain what skills a frontend developer needs.',
  ],
  features: [
    'How does Download Portfolio PDF work?',
    'How does Alexa help me write my portfolio?',
    'Explain how to create a professional resume.',
  ],
  dashboard: [
    'Alexa, what should I do next?',
    'How can I improve my portfolio score?',
    'Give me portfolio project ideas.',
  ],
  portfolios: [
    'Alexa, what should I do next?',
    'How do I download my Portfolio PDF?',
    'How does portfolio publishing work?',
  ],
  templates: [
    'Which template is suitable for a Full Stack Developer?',
    'Recommend a template for a UI/UX Designer.',
    'Which free template is best for students and freshers?',
  ],
  'template-preview': [
    'Will switching to this template keep my existing content?',
    'Who is this template best suited for?',
    'Which template is suitable for a Full Stack Developer?',
  ],
  'project-builder': [
    'Help me create a professional case study for my e-commerce project.',
    'Give me project ideas.',
    'What features should I mention in a full-stack project?',
  ],
  blog: [
    'Help me write a technical blog about React.',
    'Suggest 3 developer blog titles.',
    'Help me write an engaging article introduction.',
  ],
  analyzer: [
    'How can I improve my portfolio score?',
    'What do recruiters check in the first 30 seconds?',
    'Help me strengthen my project descriptions.',
  ],
  'publish-success': [
    'Alexa, what should I do next?',
    'How do I share my portfolio link with recruiters?',
    'Help me improve my English introduction.',
  ],
  premium: [
    'What extra features does Premium unlock?',
    'Compare Free vs Premium templates.',
  ],
  settings: [
    'Explain how to create a professional resume.',
    'Help me prepare for an interview.',
  ],
  general: [
    'Explain how to create a professional resume.',
    'Help me improve my English introduction.',
    'Explain what skills a frontend developer needs.',
    'Help me prepare for an interview.',
    'Give me project ideas.',
  ],
};

const SECTION_PROMPTS = {
  profile: [
    'What should I write in Basic Information?',
    'Help me write a strong headline summary.',
    'Give me a professional introduction.',
  ],
  about: [
    'What should I write in About Me?',
    'Translate my Hinglish notes into professional English.',
    'Help me describe my career goals.',
  ],
  skills: [
    'How should I categorize my skills?',
    'Suggest missing technical vs soft skill groupings.',
  ],
  projects: [
    'Help me describe this project.',
    'What features should I mention?',
  ],
  experience: [
    'Help me describe my responsibilities.',
    'Turn my internship tasks into clear bullet points.',
  ],
  education: [
    'What academic details should I highlight?',
    'Format my degree and coursework professionally.',
  ],
  blog: [
    'Help me write a technical blog about React.',
    'Suggest blog titles.',
  ],
  social: [
    'Which social profiles matter most for hiring?',
  ],
  design: [
    'Which template is suitable for a Full Stack Developer?',
    'Recommend a clean accent colour strategy.',
  ],
  sections: [
    'What section order works best for recruiters?',
  ],
  settings: [
    'What makes a clean public portfolio URL slug?',
    'How do I download my Portfolio PDF and share my link?',
  ],
};

const WRITING_ACTIONS = [
  { id: 'rewrite', label: 'Rewrite' },
  { id: 'grammar', label: 'Improve Grammar' },
  { id: 'translate', label: 'Hindi/Hinglish → English' },
  { id: 'shorter', label: 'Shorter' },
  { id: 'expand', label: 'Expand' },
  { id: 'professional', label: 'More Formal' },
  { id: 'explain', label: 'Explain Field' },
  { id: 'suggest', label: 'Suggest What to Add' },
];

const createWelcomeMessage = () => ({
  id: 'welcome',
  role: 'assistant',
  content:
    'Hi! I’m **Alexa**, your personal AI assistant across PortiAI. Ask me for guidance on this page, draft or translate **English, Hindi, or Hinglish** portfolio content, or switch to **General Chat** for resume, interview, and career questions.',
  generatedText: '',
  timestamp: new Date().toISOString(),
});

const renderFormattedText = (text = '') => {
  const lines = String(text || '').split('\n');
  return lines.map((line, lineIdx) => {
    const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return (
      <span key={lineIdx} className="block min-h-[1.15em]">
        {parts.map((part, pIdx) => {
          if (part.startsWith('**') && part.endsWith('**')) {
            return (
              <strong key={pIdx} className="font-semibold text-ink">
                {part.slice(2, -2)}
              </strong>
            );
          }
          if (part.startsWith('`') && part.endsWith('`')) {
            return (
              <code
                key={pIdx}
                className="rounded bg-surfaceRaised px-1 py-0.5 font-mono text-[11px] text-accent-hover"
              >
                {part.slice(1, -1)}
              </code>
            );
          }
          return <span key={pIdx}>{part}</span>;
        })}
      </span>
    );
  });
};

export function GlobalAlexaAssistant() {
  const { user } = useAuth();
  const {
    isOpen,
    setIsOpen,
    mode,
    setMode,
    pageInfo,
    workspaceContext,
    focusedTarget,
    clearFocusedTarget,
    queuedPrompt,
    clearQueuedPrompt,
  } = useAlexa();

  const userScope = user?.id || user?._id || 'guest';
  const storageKey = `portiai_alexa_global_${userScope}`;

  const [messages, setMessages] = useState(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const saved = window.localStorage.getItem(storageKey);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      }
    } catch {
      /* ignore */
    }
    return [createWelcomeMessage()];
  });

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [lastRequest, setLastRequest] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [confirmInsert, setConfirmInsert] = useState(null);

  // Voice input state
  const [speechLang, setSpeechLang] = useState('en-IN');
  const [listening, setListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState('');
  const recognitionRef = useRef(null);
  const scrollEndRef = useRef(null);

  const speechSupported = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  }, []);

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const saved = window.localStorage.getItem(storageKey);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setMessages(parsed);
            return;
          }
        }
      }
    } catch {
      /* ignore */
    }
    setMessages([createWelcomeMessage()]);
  }, [storageKey]);

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(storageKey, JSON.stringify(messages.slice(-30)));
      }
    } catch {
      /* ignore */
    }
  }, [messages, storageKey]);

  useEffect(() => {
    if (queuedPrompt) {
      setInput(queuedPrompt);
      clearQueuedPrompt();
    }
  }, [queuedPrompt, clearQueuedPrompt]);

  useEffect(() => {
    if (isOpen) {
      scrollEndRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' });
    }
  }, [messages, sending, isOpen]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop?.();
      } catch {
        /* ignore */
      }
    };
  }, []);

  const draft = workspaceContext?.draft || null;
  const activeSection = workspaceContext?.activeSection || 'profile';
  const portfolioId = workspaceContext?.portfolioId || undefined;

  const activeFieldTarget = useMemo(() => {
    if (focusedTarget?.fieldLabel) return focusedTarget;
    if (pageInfo.page !== 'editor' || !draft) return null;
    const defaults = {
      profile: { field: 'summary', fieldLabel: 'Short Summary', currentValue: draft.profile?.summary || '' },
      about: { field: 'bio', fieldLabel: 'About Me (Bio)', currentValue: draft.profile?.bio || '' },
      skills: {
        field: 'skills',
        fieldLabel: 'Skills',
        currentValue: (draft.skills || []).map((s) => s?.name || s).filter(Boolean).join(', '),
      },
      projects: {
        field: 'project.description',
        fieldLabel: 'Project Description',
        currentValue: draft.projects?.[0]?.description || '',
      },
      experience: {
        field: 'experience.responsibilities',
        fieldLabel: 'Experience Responsibilities',
        currentValue: draft.experience?.[0]?.responsibilities || '',
      },
      education: {
        field: 'education.achievements',
        fieldLabel: 'Education Highlights',
        currentValue: draft.education?.[0]?.achievements || '',
      },
      blog: {
        field: 'blog.intro',
        fieldLabel: 'Blog Introduction',
        currentValue: draft.blog?.intro || '',
      },
    };
    return defaults[activeSection] || null;
  }, [focusedTarget, pageInfo.page, draft, activeSection]);

  const portfolioContext = useMemo(() => {
    if (!draft) return {};
    return {
      fullName: draft.profile?.fullName || '',
      title: draft.profile?.title || '',
      location: draft.profile?.location || '',
      summary: draft.profile?.summary || '',
      bio: draft.profile?.bio || '',
      templateId: draft.templateId || '',
      skills: (draft.skills || [])
        .flatMap((s) => (typeof s === 'string' ? [s] : s?.name ? [s.name] : s?.items || []))
        .filter(Boolean)
        .slice(0, 30),
      projects: (draft.projects || []).slice(0, 5).map((p) => ({
        name: p.name || '',
        shortDescription: p.shortDescription || '',
        description: p.description || '',
        technologies: p.technologies || [],
      })),
      experience: (draft.experience || []).slice(0, 4).map((e) => ({
        role: e.role || '',
        organization: e.organization || '',
        responsibilities: e.responsibilities || '',
      })),
      education: (draft.education || []).slice(0, 4).map((ed) => ({
        institution: ed.institution || '',
        degree: ed.degree || '',
        field: ed.field || '',
      })),
      blogTitle: draft.blog?.title || '',
    };
  }, [draft]);

  const smartPrompts = useMemo(() => {
    if (mode === 'general') return PAGE_PROMPTS.general;
    if (pageInfo.page === 'editor') {
      return SECTION_PROMPTS[activeSection] || SECTION_PROMPTS.profile;
    }
    return PAGE_PROMPTS[pageInfo.page] || PAGE_PROMPTS.landing;
  }, [mode, pageInfo.page, activeSection]);

  const toggleVoiceInput = () => {
    setVoiceNotice('');
    if (!speechSupported) {
      setVoiceNotice(
        'Voice input is not supported in this browser. Use Chrome, Edge, or Safari, or type your message below.'
      );
      return;
    }

    if (listening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        /* ignore */
      }
      setListening(false);
      return;
    }

    try {
      const SpeechRecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognitionCtor();
      recognition.lang = speechLang;
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.continuous = false;

      recognition.onstart = () => {
        setListening(true);
        setVoiceNotice('');
      };

      recognition.onresult = (event) => {
        const transcript = Array.from(event.results || [])
          .map((res) => res?.[0]?.transcript || '')
          .join(' ')
          .trim();
        if (transcript) {
          setInput((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
          setVoiceNotice('Transcript captured — review or edit below before pressing Send.');
        }
      };

      recognition.onerror = (event) => {
        setListening(false);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setVoiceNotice(
            'Microphone access was denied. Enable microphone permission in your browser bar to use voice input.'
          );
        } else if (event.error === 'no-speech') {
          setVoiceNotice('No speech detected. Tap the microphone and speak clearly.');
        } else {
          setVoiceNotice(`Voice input stopped (${event.error || 'audio error'}). You can type below.`);
        }
      };

      recognition.onend = () => setListening(false);

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setListening(false);
      setVoiceNotice('Could not start microphone input in this browser.');
    }
  };

  const sendRequest = async ({ promptText, action = 'chat', previousDraft = '' }) => {
    const trimmed = String(promptText || '').trim();
    if (!trimmed || sending) return;

    setError('');
    setLastRequest({ promptText: trimmed, action, previousDraft });

    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toISOString(),
    };

    const historyPayload = messages
      .filter((m) => m.id !== 'welcome')
      .slice(-8)
      .map((m) => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: m.content + (m.generatedText ? `\n${m.generatedText}` : ''),
      }));

    setMessages((prev) => [...prev, userMsg]);
    if (action === 'chat') setInput('');
    setSending(true);

    try {
      const data = await aiService.copilot({
        message: trimmed,
        mode,
        page: pageInfo.page,
        action,
        portfolioId: portfolioId && /^[a-f0-9]{24}$/i.test(portfolioId) ? portfolioId : undefined,
        section: activeSection || 'profile',
        field: activeFieldTarget?.field || '',
        fieldLabel: activeFieldTarget?.fieldLabel || '',
        currentValue: activeFieldTarget?.currentValue || '',
        previousDraft,
        history: historyPayload,
        pageContext: workspaceContext?.pageContext || {},
        context: portfolioContext,
      });

      const assistantMsg = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: data?.reply || 'Here is my suggestion based on your context:',
        generatedText: data?.generatedText || '',
        suggestedPrompts: data?.suggestedPrompts || [],
        fallbackNotice: data?.fallbackNotice || '',
        timestamp: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, assistantMsg]);
      setLastRequest(null);
    } catch (err) {
      setError(
        err?.message ||
          'Alexa could not reach the assistant service right now. Check your connection and tap Retry.'
      );
    } finally {
      setSending(false);
    }
  };

  const handleActionClick = (actionId) => {
    const latestGenerated =
      [...messages].reverse().find((m) => m.generatedText)?.generatedText || '';
    const baseText =
      input.trim() || latestGenerated || activeFieldTarget?.currentValue || '';

    if (actionId === 'explain') {
      sendRequest({
        promptText: `Explain what I should write in ${activeFieldTarget?.fieldLabel || activeSection}.`,
        action: 'explain',
      });
      return;
    }

    if (actionId === 'suggest') {
      sendRequest({
        promptText: `Suggest what details I should add to strengthen my ${activeFieldTarget?.fieldLabel || 'portfolio'}.`,
        action: 'suggest',
      });
      return;
    }

    if (!baseText) {
      setError('Type a short draft, select a field with text, or ask Alexa to generate a draft first.');
      return;
    }

    const labelMap = {
      rewrite: 'Rewrite this clearly',
      grammar: 'Fix grammar and phrasing',
      translate: 'Translate into professional English',
      shorter: 'Make this shorter and more concise',
      expand: 'Expand this using my portfolio facts',
      professional: 'Make the tone more formal and professional',
    };

    sendRequest({
      promptText: labelMap[actionId] || 'Refine this text',
      action: actionId,
      previousDraft: baseText,
    });
  };

  const handleCopy = async (id, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      /* ignore */
    }
  };

  const performInsert = (text) => {
    if (typeof focusedTarget?.onInsert === 'function') {
      focusedTarget.onInsert(text);
    } else if (typeof workspaceContext?.onInsertIntoDraft === 'function' && activeFieldTarget?.field) {
      workspaceContext.onInsertIntoDraft(activeFieldTarget.field, text);
    }
    setConfirmInsert(null);
  };

  const requestInsert = (msgId, text) => {
    const existing = String(activeFieldTarget?.currentValue || '').trim();
    if (existing && existing !== text.trim()) {
      setConfirmInsert({
        msgId,
        text,
        fieldLabel: activeFieldTarget?.fieldLabel || 'selected field',
      });
      return;
    }
    performInsert(text);
  };

  const clearHistory = () => {
    const fresh = [createWelcomeMessage()];
    setMessages(fresh);
    setError('');
    setConfirmInsert(null);
    try {
      window.localStorage.removeItem(storageKey);
    } catch {
      /* ignore */
    }
  };

  const canInsertIntoField = Boolean(
    activeFieldTarget &&
      (typeof focusedTarget?.onInsert === 'function' ||
        (typeof workspaceContext?.onInsertIntoDraft === 'function' && activeFieldTarget.field))
  );

  return (
    <>
      {/* Persistent Floating Alexa Trigger Button across all PortiAI pages */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2.5 rounded-full border border-accent-line bg-surface px-4 py-2.5 text-[13px] font-semibold text-ink shadow-card transition-all hover:border-accent hover:bg-surfaceRaised"
          aria-label="Open Alexa Personal AI Assistant"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent text-accent-contrast">
            <Sparkles size={13} aria-hidden="true" />
          </span>
          <span>Ask Alexa</span>
          <span className="hidden rounded-full bg-accent-soft px-2 py-0.5 text-[10.5px] font-medium text-accent-hover sm:inline">
            {mode === 'general' ? 'General AI' : pageInfo.label}
          </span>
        </button>
      )}

      {/* Responsive Slide-Over Panel (Desktop) & Full-Screen Sheet (Mobile) */}
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[2px] sm:bg-transparent sm:backdrop-blur-none sm:pointer-events-none"
          role="dialog"
          aria-modal="false"
          aria-label="Alexa Personal AI Assistant"
        >
          <aside className="pointer-events-auto flex h-full w-full flex-col border-l border-line bg-surface shadow-modal sm:my-3 sm:mr-3 sm:h-[calc(100vh-1.5rem)] sm:max-w-[410px] sm:rounded-xl sm:border">
            {/* Header */}
            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent-hover">
                  <Sparkles size={16} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[14px] font-semibold text-ink">Alexa</span>
                    <span className="rounded bg-accent-soft px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-accent-hover">
                      AI Assistant
                    </span>
                  </div>
                  <p className="truncate text-[11.5px] text-muted">
                    {mode === 'general'
                      ? 'General Career & Tech Coach'
                      : `${pageInfo.label}${activeFieldTarget?.fieldLabel ? ` · ${activeFieldTarget.fieldLabel}` : ''}`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={clearHistory}
                  title="Clear conversation history"
                  aria-label="Clear conversation history"
                  className="rounded-md p-1.5 text-muted transition-colors hover:bg-surfaceRaised hover:text-ink"
                >
                  <Trash2 size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  title="Close Alexa"
                  aria-label="Close Alexa"
                  className="rounded-md p-1.5 text-muted transition-colors hover:bg-surfaceRaised hover:text-ink"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Mode Switcher: Context-Aware vs General Personal Chat */}
            <div className="flex items-center justify-between gap-2 border-b border-line bg-canvas/60 px-3 py-2">
              <div className="grid flex-1 grid-cols-2 gap-1 rounded-lg border border-line bg-surface p-0.5" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'context'}
                  onClick={() => setMode('context')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                    mode === 'context'
                      ? 'bg-accent text-accent-contrast'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  <Compass size={12} /> {pageInfo.label} Context
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'general'}
                  onClick={() => setMode('general')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                    mode === 'general'
                      ? 'bg-accent text-accent-contrast'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  <MessageSquare size={12} /> General Chat
                </button>
              </div>
            </div>

            {/* Active Target Field Banner (when inside Builder / Field selected) */}
            {mode === 'context' && activeFieldTarget?.fieldLabel && (
              <div className="flex items-center justify-between gap-2 border-b border-line bg-accent-soft/40 px-3.5 py-1.5 text-[11.5px]">
                <span className="truncate text-ink">
                  Target field: <strong>{activeFieldTarget.fieldLabel}</strong>
                </span>
                {focusedTarget && (
                  <button
                    type="button"
                    onClick={clearFocusedTarget}
                    className="text-[11px] font-medium text-accent-hover hover:underline"
                  >
                    Reset
                  </button>
                )}
              </div>
            )}

            {/* Quick Writing Actions Toolbar */}
            {mode === 'context' && (pageInfo.page === 'editor' || pageInfo.page === 'blog') && (
              <div className="flex gap-1.5 overflow-x-auto border-b border-line px-3 py-2">
                {WRITING_ACTIONS.map((act) => (
                  <button
                    key={act.id}
                    type="button"
                    disabled={sending}
                    onClick={() => handleActionClick(act.id)}
                    className="shrink-0 rounded-full border border-line bg-canvas px-2.5 py-1 text-[11px] font-medium text-muted transition-colors hover:border-accent/50 hover:text-ink disabled:opacity-50"
                  >
                    {act.label}
                  </button>
                ))}
              </div>
            )}

            {/* Conversation Stream */}
            <div className="flex-1 space-y-3 overflow-y-auto px-3.5 py-3">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[92%] rounded-xl px-3.5 py-2.5 text-[12.5px] leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-accent text-accent-contrast'
                        : 'border border-line bg-canvas text-ink'
                    }`}
                  >
                    <div className="space-y-1">{renderFormattedText(msg.content)}</div>

                    {/* Generated Draft Card with Copy / Regenerate / Confirm-Before-Insert */}
                    {msg.generatedText ? (
                      <div className="mt-2.5 rounded-lg border border-accent/30 bg-surface p-2.5 text-ink">
                        <div className="mb-1 flex items-center justify-between text-[10.5px] font-semibold uppercase tracking-wider text-accent-hover">
                          <span>Ready-to-Use Draft</span>
                          <Wand2 size={11} />
                        </div>
                        <p className="whitespace-pre-wrap text-[12.5px] leading-relaxed text-ink">
                          {msg.generatedText}
                        </p>

                        {confirmInsert?.msgId === msg.id ? (
                          <div className="mt-2.5 rounded-md border border-warningLine bg-warningSoft p-2 text-[11.5px] text-warning">
                            <p className="font-medium">
                              Replace existing content in “{confirmInsert.fieldLabel}”?
                            </p>
                            <div className="mt-2 flex items-center gap-2">
                              <Button
                                size="sm"
                                variant="primary"
                                onClick={() => performInsert(confirmInsert.text)}
                              >
                                Confirm Replace
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setConfirmInsert(null)}
                              >
                                Cancel
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleCopy(msg.id, msg.generatedText)}
                              className="inline-flex items-center gap-1 rounded-md border border-line bg-canvas px-2 py-1 text-[11px] font-medium text-ink hover:border-lineStrong"
                            >
                              {copiedId === msg.id ? <Check size={11} /> : <Copy size={11} />}
                              {copiedId === msg.id ? 'Copied' : 'Copy Text'}
                            </button>

                            {canInsertIntoField && (
                              <button
                                type="button"
                                onClick={() => requestInsert(msg.id, msg.generatedText)}
                                className="inline-flex items-center gap-1 rounded-md bg-accent px-2.5 py-1 text-[11px] font-semibold text-accent-contrast hover:bg-accent-hover"
                              >
                                <CornerDownLeft size={11} />
                                Insert into {activeFieldTarget.fieldLabel}
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={sending}
                              onClick={() =>
                                sendRequest({
                                  promptText: 'Regenerate an alternative phrasing using my exact facts',
                                  action: 'regenerate',
                                  previousDraft: msg.generatedText,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-line bg-canvas px-2 py-1 text-[11px] text-muted hover:text-ink"
                            >
                              <RefreshCw size={11} /> Regenerate
                            </button>
                          </div>
                        )}
                      </div>
                    ) : null}

                    {msg.fallbackNotice ? (
                      <p className="mt-2 text-[10.5px] text-faint">{msg.fallbackNotice}</p>
                    ) : null}
                  </div>

                  {msg.role === 'assistant' && msg.suggestedPrompts?.length > 0 && (
                    <div className="mt-1.5 flex max-w-[95%] flex-wrap gap-1">
                      {msg.suggestedPrompts.slice(0, 3).map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          disabled={sending}
                          onClick={() => sendRequest({ promptText: prompt, action: 'chat' })}
                          className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-[11px] text-muted transition-colors hover:border-accent/50 hover:text-ink"
                        >
                          {prompt}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}

              {sending && (
                <div className="inline-flex items-center gap-2 rounded-xl border border-line bg-canvas px-3 py-2 text-[12px] text-muted">
                  <RefreshCw size={13} className="animate-spin text-accent-hover" />
                  <span>Alexa is thinking…</span>
                </div>
              )}

              {error && (
                <div className="rounded-lg border border-danger/30 bg-danger/10 p-2.5 text-[12px] text-danger">
                  <p>{error}</p>
                  {lastRequest && (
                    <button
                      type="button"
                      onClick={() => sendRequest(lastRequest)}
                      className="mt-1.5 inline-flex items-center gap-1 font-semibold underline"
                    >
                      <RefreshCw size={11} /> Retry last message
                    </button>
                  )}
                </div>
              )}

              <div ref={scrollEndRef} />
            </div>

            {/* Contextual Starter Prompts */}
            <div className="border-t border-line bg-canvas/40 px-3 py-2">
              <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                {smartPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={sending}
                    onClick={() => sendRequest({ promptText: prompt, action: 'chat' })}
                    className="shrink-0 rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] text-muted transition-colors hover:border-accent/50 hover:text-ink"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>

            {/* Voice Notice */}
            {(listening || voiceNotice) && (
              <div className="flex items-center justify-between gap-2 border-t border-accent/30 bg-accent-soft/35 px-3.5 py-2 text-[11.5px] text-ink">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-accent-contrast">
                    <Mic size={12} />
                  </span>
                  <span className="leading-snug">
                    {listening
                      ? `Listening (${speechLang === 'hi-IN' ? 'Hindi / Hinglish' : 'English IN'}) — speak naturally…`
                      : voiceNotice}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setVoiceNotice('')}
                  className="shrink-0 text-[10.5px] text-muted hover:text-ink"
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* Composer with English / Hindi / Hinglish Voice Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendRequest({ promptText: input, action: 'chat' });
              }}
              className="border-t border-line bg-surface p-3"
            >
              <div className="mb-2 flex items-center justify-between text-[11px] text-muted">
                <span className="inline-flex items-center gap-1">
                  <Globe size={11} /> English, Hindi &amp; Hinglish supported
                </span>
                <div className="inline-flex items-center gap-1">
                  <Languages size={11} />
                  <select
                    aria-label="Voice input language"
                    value={speechLang}
                    onChange={(e) => setSpeechLang(e.target.value)}
                    className="rounded border border-line bg-canvas px-1.5 py-0.5 text-[10.5px] text-ink"
                  >
                    <option value="en-IN">Voice: English (IN)</option>
                    <option value="hi-IN">Voice: Hindi / Hinglish</option>
                  </select>
                </div>
              </div>

              <div className="flex items-end gap-2">
                <textarea
                  rows={2}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      sendRequest({ promptText: input, action: 'chat' });
                    }
                  }}
                  placeholder={
                    listening
                      ? 'Listening… speak in English, Hindi, or Hinglish'
                      : mode === 'general'
                        ? 'Ask about resumes, interviews, skills, or project ideas…'
                        : 'Ask Alexa anything or share notes in English / Hinglish…'
                  }
                  className="input min-h-[54px] flex-1 resize-none py-2 text-[12.5px]"
                />

                <div className="flex flex-col gap-1.5">
                  <button
                    type="button"
                    onClick={toggleVoiceInput}
                    title={listening ? 'Stop voice input' : 'Speak to Alexa'}
                    aria-label={listening ? 'Stop voice input' : 'Speak to Alexa'}
                    className={`flex h-8 w-9 items-center justify-center rounded-lg border transition-colors ${
                      listening
                        ? 'border-danger bg-danger/15 text-danger'
                        : 'border-line bg-canvas text-muted hover:text-ink'
                    }`}
                  >
                    {listening ? <MicOff size={14} /> : <Mic size={14} />}
                  </button>

                  <button
                    type="submit"
                    disabled={sending || !input.trim()}
                    aria-label="Send message to Alexa"
                    className="flex h-8 w-9 items-center justify-center rounded-lg bg-accent text-accent-contrast transition-opacity hover:bg-accent-hover disabled:opacity-40"
                  >
                    <Send size={14} />
                  </button>
                </div>
              </div>
            </form>
          </aside>
        </div>
      )}
    </>
  );
}

export default GlobalAlexaAssistant;
