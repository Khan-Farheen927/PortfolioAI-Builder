import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  CornerDownLeft,
  Languages,
  Mic,
  MicOff,
  PanelRightClose,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { Button } from '../ui/Primitives.jsx';
import { aiService } from '../../services/portfolioService.js';

const SECTION_PROMPTS = {
  profile: [
    'What should I write in About Me?',
    'Give me a professional introduction.',
    'Help me describe my career goals.',
  ],
  skills: [
    'How should I categorize my skills?',
    'Help me describe my technical abilities.',
  ],
  projects: [
    'Help me describe this project.',
    'What features should I mention?',
  ],
  experience: [
    'Help me describe my responsibilities.',
    'How should I write my achievements?',
  ],
  education: [
    'What academic details should I highlight?',
    'Help me summarize my coursework.',
  ],
  blog: [
    'Suggest blog titles.',
    'Help me write an introduction.',
    'Improve my article.',
  ],
  design: [
    'Which template suits my profile best?',
    'How do I pick a clean accent colour?',
  ],
  sections: [
    'What section order works best for recruiters?',
  ],
};

const SECTION_LABELS = {
  profile: 'Basic Information',
  skills: 'Skills',
  projects: 'Projects',
  experience: 'Experience',
  education: 'Education',
  design: 'Appearance',
  sections: 'Section Order',
  blog: 'Blog',
};

const DEFAULT_TARGETS = {
  profile: { field: 'bio', fieldLabel: 'About Me (Bio)' },
  skills: { field: 'skills', fieldLabel: 'Skills' },
  projects: { field: 'project.description', fieldLabel: 'Project Description' },
  experience: { field: 'experience.responsibilities', fieldLabel: 'Experience Responsibilities' },
  education: { field: 'education.achievements', fieldLabel: 'Education Highlights' },
  blog: { field: 'blog.intro', fieldLabel: 'Blog Introduction' },
  design: { field: '', fieldLabel: 'Appearance' },
  sections: { field: '', fieldLabel: 'Section Order' },
};

const createWelcomeMessage = () => ({
  id: 'welcome',
  role: 'assistant',
  content:
    'Hi! I’m **Alexa**, your PortiAI Copilot. Ask me what to write in any section, share quick notes in **English, Hindi, or Hinglish**, or tap the microphone to speak your thoughts.',
  generatedText: '',
  timestamp: new Date().toISOString(),
});

/**
 * Alexa — PortiAI Copilot: context-aware AI writing & voice assistant integrated
 * into the Portfolio Builder (collapsible right panel on desktop, drawer on mobile).
 */
export function AlexaCopilot({
  portfolioId = 'draft',
  activeSection = 'profile',
  draft = {},
  customTarget = null,
  onClearCustomTarget,
  onInsertIntoDraft,
  open = true,
  onToggle,
}) {
  const storageKey = `portiai_alexa_chat_${portfolioId || 'draft'}`;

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
      /* ignore localStorage read issues */
    }
    return [createWelcomeMessage()];
  });

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState(null);
  const [confirmInsert, setConfirmInsert] = useState(null);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  // Voice Input (Speak-to-Type) state
  const [speechLang, setSpeechLang] = useState('en-IN');
  const [listening, setListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState('');
  const recognitionRef = useRef(null);
  const scrollEndRef = useRef(null);

  const speechSupported = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  }, []);

  // Load portfolio-specific chat history if portfolioId changes
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed);
          return;
        }
      }
    } catch {
      /* ignore */
    }
    setMessages([createWelcomeMessage()]);
  }, [storageKey]);

  // Persist history per portfolio
  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(messages.slice(-30)));
    } catch {
      /* ignore storage quota issues */
    }
  }, [messages, storageKey]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' });
  }, [messages, sending]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop?.();
      } catch {
        /* noop */
      }
    };
  }, []);

  const resolvedTarget = useMemo(() => {
    if (customTarget?.fieldLabel) return customTarget;
    const def = DEFAULT_TARGETS[activeSection] || DEFAULT_TARGETS.profile;
    let currentValue = '';
    if (def.field === 'bio') currentValue = draft.profile?.bio || '';
    else if (def.field === 'summary') currentValue = draft.profile?.summary || '';
    else if (def.field === 'project.description') currentValue = draft.projects?.[0]?.description || '';
    else if (def.field === 'experience.responsibilities') currentValue = draft.experience?.[0]?.responsibilities || '';
    else if (def.field === 'education.achievements') currentValue = draft.education?.[0]?.achievements || '';
    else if (def.field === 'blog.intro') currentValue = draft.blog?.intro || '';
    return {
      section: activeSection,
      field: def.field,
      fieldLabel: def.fieldLabel,
      currentValue,
    };
  }, [customTarget, activeSection, draft]);

  const portfolioContext = useMemo(
    () => ({
      fullName: draft.profile?.fullName || '',
      title: draft.profile?.title || '',
      location: draft.profile?.location || '',
      summary: draft.profile?.summary || '',
      bio: draft.profile?.bio || '',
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
    }),
    [draft]
  );

  const toggleVoiceInput = () => {
    setVoiceNotice('');
    if (!speechSupported) {
      setVoiceNotice(
        'Voice input is not supported in this browser. Please use Chrome, Edge, or Safari, or type your message below.'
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
      const SpeechRecognitionCtor =
        window.SpeechRecognition || window.webkitSpeechRecognition;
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
        }
      };

      recognition.onerror = (event) => {
        setListening(false);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setVoiceNotice(
            'Microphone permission was denied. Allow microphone access in your browser address bar to use Speak-to-Type.'
          );
        } else if (event.error === 'no-speech') {
          setVoiceNotice('No speech was detected. Tap the mic and speak clearly.');
        } else {
          setVoiceNotice(`Voice input stopped (${event.error || 'audio error'}). You can continue typing normally.`);
        }
      };

      recognition.onend = () => {
        setListening(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setListening(false);
      setVoiceNotice('Could not start microphone input in this browser environment.');
    }
  };

  const sendRequest = async ({ promptText, action = 'chat', previousDraft = '' }) => {
    const trimmed = String(promptText || '').trim();
    if (!trimmed || sending) return;

    setError('');
    setConfirmInsert(null);

    const userMsg =
      action === 'chat'
        ? {
            id: `u-${Date.now()}`,
            role: 'user',
            content: trimmed,
            timestamp: new Date().toISOString(),
          }
        : {
            id: `u-${Date.now()}`,
            role: 'user',
            content: `${action.charAt(0).toUpperCase() + action.slice(1)}: "${trimmed.slice(0, 80)}${
              trimmed.length > 80 ? '...' : ''
            }"`,
            timestamp: new Date().toISOString(),
          };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (action === 'chat') setInput('');
    setSending(true);

    try {
      const apiHistory = messages
        .filter((m) => m.id !== 'welcome')
        .slice(-8)
        .map((m) => ({
          role: m.role === 'assistant' ? 'assistant' : 'user',
          content: m.generatedText ? `${m.content}\n${m.generatedText}` : m.content,
        }));

      const res = await aiService.copilot({
        message: trimmed,
        action,
        portfolioId: /^[a-f0-9]{24}$/i.test(portfolioId) ? portfolioId : undefined,
        section: resolvedTarget.section || activeSection,
        field: resolvedTarget.field || '',
        fieldLabel: resolvedTarget.fieldLabel || '',
        currentValue: resolvedTarget.currentValue || '',
        previousDraft,
        history: apiHistory,
        context: portfolioContext,
      });

      const data = res?.data || res || {};
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: data.reply || 'Here is my suggestion:',
          generatedText: data.generatedText || '',
          suggestedPrompts: data.suggestedPrompts || [],
          source: data.source || 'ai',
          fallbackNotice: data.fallbackNotice || '',
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setError(err?.message || 'Alexa could not complete that request right now. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const handleCopy = async (id, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      /* ignore clipboard denial */
    }
  };

  const requestFieldInsert = (msgId, text) => {
    if (!text) return;
    const existing = String(resolvedTarget.currentValue || '').trim();
    if (existing && existing !== text.trim()) {
      setConfirmInsert({ msgId, text });
      return;
    }
    applyFieldInsert(text, 'replace');
  };

  const applyFieldInsert = (text, mode = 'replace') => {
    const existing = String(resolvedTarget.currentValue || '').trim();
    const finalValue = mode === 'append' && existing ? `${existing}\n\n${text}` : text;

    if (customTarget?.onInsert) {
      customTarget.onInsert(finalValue);
    } else {
      onInsertIntoDraft?.({
        section: resolvedTarget.section || activeSection,
        field: resolvedTarget.field,
        value: finalValue,
      });
    }
    setConfirmInsert(null);
  };

  const clearHistory = () => {
    if (!window.confirm('Clear your Alexa conversation history for this portfolio?')) return;
    const fresh = [createWelcomeMessage()];
    setMessages(fresh);
    setConfirmInsert(null);
    setError('');
    try {
      window.localStorage.removeItem(storageKey);
    } catch {
      /* ignore */
    }
  };

  const smartChips = SECTION_PROMPTS[resolvedTarget.section || activeSection] || SECTION_PROMPTS.profile;

  const renderPanelContent = (isMobile = false) => (
    <div className="portiai-alexa-shell">
      <div className="portiai-alexa-header">
        <div className="row gap-8" style={{ alignItems: 'center' }}>
          <div className="portiai-alexa-avatar" aria-hidden="true">
            <Sparkles size={15} />
          </div>
          <div>
            <div className="row gap-6" style={{ alignItems: 'center' }}>
              <strong style={{ fontSize: 14 }}>Alexa</strong>
              <span className="badge badge-accent" style={{ fontSize: 10.5, padding: '2px 7px' }}>
                PortiAI Copilot
              </span>
            </div>
            <div className="faint" style={{ fontSize: 11.5 }}>
              Active: {SECTION_LABELS[resolvedTarget.section || activeSection] || 'Builder'}
              {resolvedTarget.fieldLabel ? ` · ${resolvedTarget.fieldLabel}` : ''}
            </div>
          </div>
        </div>
        <div className="row gap-4">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            title="Clear chat history"
            aria-label="Clear Alexa chat history"
            onClick={clearHistory}
          >
            <Trash2 size={14} />
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            title={isMobile ? 'Close Alexa' : 'Collapse Alexa panel'}
            aria-label={isMobile ? 'Close Alexa' : 'Collapse Alexa panel'}
            onClick={() => (isMobile ? setMobileDrawerOpen(false) : onToggle?.())}
          >
            {isMobile ? <X size={16} /> : <PanelRightClose size={16} />}
          </button>
        </div>
      </div>

      {customTarget && (
        <div className="portiai-alexa-target-banner">
          <span>Targeting: <strong>{customTarget.fieldLabel}</strong></span>
          {onClearCustomTarget && (
            <button type="button" onClick={onClearCustomTarget} aria-label="Reset target field">
              <X size={12} />
            </button>
          )}
        </div>
      )}

      <div className="portiai-alexa-chips">
        {smartChips.map((chip) => (
          <button
            key={chip}
            type="button"
            className="portiai-alexa-chip"
            disabled={sending}
            onClick={() => sendRequest({ promptText: chip, action: 'chat' })}
          >
            {chip}
          </button>
        ))}
      </div>

      <div className="portiai-alexa-messages" role="log" aria-live="polite">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`portiai-alexa-msg ${msg.role === 'user' ? 'is-user' : 'is-assistant'}`}
          >
            <div className="portiai-alexa-bubble">
              <div className="portiai-alexa-text" style={{ whiteSpace: 'pre-line' }}>
                {msg.content.replace(/\*\*(.*?)\*\*/g, '$1')}
              </div>

              {msg.generatedText && (
                <div className="portiai-alexa-draft-card">
                  <div className="portiai-alexa-draft-label">
                    <Wand2 size={12} /> Suggested Field Content
                  </div>
                  <p className="portiai-alexa-draft-body">{msg.generatedText}</p>

                  {confirmInsert?.msgId === msg.id ? (
                    <div className="portiai-alexa-confirm">
                      <span className="small">
                        <strong>{resolvedTarget.fieldLabel || 'This field'}</strong> already contains text. How should Alexa apply this draft?
                      </span>
                      <div className="row wrap gap-6" style={{ marginTop: 6 }}>
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => applyFieldInsert(confirmInsert.text, 'replace')}
                        >
                          Replace existing
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => applyFieldInsert(confirmInsert.text, 'append')}
                        >
                          Append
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
                    <div className="portiai-alexa-draft-actions">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => requestFieldInsert(msg.id, msg.generatedText)}
                      >
                        <CornerDownLeft size={13} /> Insert into Field
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleCopy(msg.id, msg.generatedText)}
                      >
                        {copiedId === msg.id ? <Check size={13} /> : <Copy size={13} />}
                        {copiedId === msg.id ? 'Copied' : 'Copy Text'}
                      </button>
                    </div>
                  )}

                  <div className="portiai-alexa-refinements">
                    {[
                      { id: 'rewrite', label: 'Rewrite' },
                      { id: 'professional', label: 'Make Professional' },
                      { id: 'shorter', label: 'Shorter' },
                      { id: 'expand', label: 'Expand' },
                      { id: 'regenerate', label: 'Regenerate' },
                    ].map((act) => (
                      <button
                        key={act.id}
                        type="button"
                        disabled={sending}
                        className="portiai-alexa-refine-pill"
                        onClick={() =>
                          sendRequest({
                            promptText: msg.generatedText,
                            action: act.id,
                            previousDraft: msg.generatedText,
                          })
                        }
                      >
                        {act.id === 'regenerate' && <RefreshCw size={10} />} {act.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        ))}

        {sending && (
          <div className="portiai-alexa-msg is-assistant">
            <div className="portiai-alexa-bubble muted small">Alexa is thinking...</div>
          </div>
        )}

        <div ref={scrollEndRef} />
      </div>

      {(error || voiceNotice) && (
        <div className="portiai-alexa-notice" role="status">
          {error || voiceNotice}
        </div>
      )}

      <form
        className="portiai-alexa-composer"
        onSubmit={(e) => {
          e.preventDefault();
          sendRequest({ promptText: input, action: 'chat' });
        }}
      >
        {listening && (
          <div className="portiai-alexa-listening-bar">
            <span className="portiai-pulse-dot" />
            <span>Listening ({speechLang === 'hi-IN' ? 'Hindi / Hinglish' : 'English'})... Speak now</span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={toggleVoiceInput}
            >
              <Square size={12} /> Stop
            </button>
          </div>
        )}

        <textarea
          className="textarea portiai-alexa-input"
          rows={2}
          value={input}
          placeholder="Ask Alexa in English, Hindi, or Hinglish... (e.g. Main BCA student hoon aur React aata hai)"
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              sendRequest({ promptText: input, action: 'chat' });
            }
          }}
        />

        <div className="row between gap-6" style={{ marginTop: 6 }}>
          <div className="row gap-6" style={{ alignItems: 'center' }}>
            <button
              type="button"
              className={`portiai-mic-btn ${listening ? 'recording' : ''}`}
              onClick={toggleVoiceInput}
              title={
                speechSupported
                  ? listening
                    ? 'Stop voice recording'
                    : 'Speak-to-Type voice input'
                  : 'Voice input unsupported in this browser'
              }
              aria-label={listening ? 'Stop voice input' : 'Start voice input'}
            >
              {listening ? <MicOff size={14} /> : <Mic size={14} />}
              <span>{listening ? 'Stop' : 'Voice'}</span>
            </button>

            <button
              type="button"
              className="portiai-lang-btn"
              title="Switch voice recognition language (English / Hindi)"
              onClick={() => setSpeechLang((curr) => (curr === 'en-IN' ? 'hi-IN' : 'en-IN'))}
            >
              <Languages size={12} />
              <span>{speechLang === 'hi-IN' ? 'HI / Hinglish' : 'EN / Hinglish'}</span>
            </button>
          </div>

          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={sending || !input.trim()}
          >
            <Send size={13} /> Send
          </Button>
        </div>
      </form>
    </div>
  );

  return (
    <>
      {/* Desktop Collapsible Panel */}
      {open && (
        <aside className="portiai-alexa-desktop-pane" aria-label="Alexa PortiAI Copilot">
          {renderPanelContent(false)}
        </aside>
      )}

      {/* Mobile Floating Trigger + Bottom/Fullscreen Drawer */}
      <button
        type="button"
        className="portiai-alexa-fab"
        onClick={() => setMobileDrawerOpen(true)}
        aria-label="Open Alexa AI Copilot"
      >
        <Sparkles size={16} />
        <span>Alexa</span>
      </button>

      {mobileDrawerOpen && (
        <div
          className="portiai-alexa-mobile-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Alexa PortiAI Copilot"
          onClick={() => setMobileDrawerOpen(false)}
        >
          <div
            className="portiai-alexa-mobile-drawer"
            onClick={(e) => e.stopPropagation()}
          >
            {renderPanelContent(true)}
          </div>
        </div>
      )}
    </>
  );
}
