import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';

const setNativeInputValue = (el, nextValue) => {
  if (!el || typeof window === 'undefined') return;
  const proto =
    el.tagName === 'TEXTAREA'
      ? window.HTMLTextAreaElement?.prototype
      : window.HTMLInputElement?.prototype;
  const descriptor = proto ? Object.getOwnPropertyDescriptor(proto, 'value') : null;
  if (descriptor?.set) {
    descriptor.set.call(el, nextValue);
  } else {
    el.value = nextValue;
  }
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
};

export const resolveAlexaPageInfo = (pathname = '/') => {
  if (pathname === '/') return { page: 'landing', label: 'Homepage' };
  if (pathname.startsWith('/features')) return { page: 'features', label: 'Features' };
  if (pathname.startsWith('/admin')) return { page: 'admin', label: 'Admin Console' };
  if (pathname.startsWith('/templates/preview/')) return { page: 'template-preview', label: 'Template Preview' };
  if (pathname.startsWith('/templates') || pathname.startsWith('/dashboard/templates')) {
    return { page: 'templates', label: 'Template Gallery' };
  }
  if (/^\/dashboard\/portfolio\/[^/]+\/edit/.test(pathname)) {
    return { page: 'editor', label: 'Portfolio Builder' };
  }
  if (/^\/dashboard\/portfolio\/[^/]+\/analyze/.test(pathname) || pathname.startsWith('/dashboard/analyzer')) {
    return { page: 'analyzer', label: 'Portfolio Analyzer' };
  }
  if (pathname.startsWith('/dashboard/publish/')) {
    return { page: 'publish-success', label: 'Published Portfolio' };
  }
  if (pathname.startsWith('/dashboard/project-builder') || pathname.startsWith('/dashboard/builder')) {
    return { page: 'project-builder', label: 'AI Project Builder' };
  }
  if (pathname.startsWith('/dashboard/blog')) {
    return { page: 'blog', label: 'Blog Studio' };
  }
  if (pathname.startsWith('/dashboard/portfolios') || pathname.startsWith('/dashboard/new')) {
    return { page: 'portfolios', label: 'My Portfolios' };
  }
  if (pathname.startsWith('/dashboard/billing') || pathname.startsWith('/premium') || pathname.startsWith('/pricing')) {
    return { page: 'premium', label: 'Plans & Billing' };
  }
  if (pathname.startsWith('/dashboard/settings')) {
    return { page: 'settings', label: 'Settings' };
  }
  if (pathname.startsWith('/dashboard')) {
    return { page: 'dashboard', label: 'Dashboard' };
  }
  return { page: 'landing', label: 'PortiAI' };
};

const fallbackValue = {
  isOpen: false,
  setIsOpen: () => {},
  openAlexa: () => {},
  closeAlexa: () => {},
  toggleAlexa: () => {},
  mode: 'context',
  setMode: () => {},
  pageInfo: { page: 'landing', label: 'PortiAI' },
  workspaceContext: {},
  registerWorkspaceContext: () => () => {},
  focusFieldForAlexa: () => {},
  focusedTarget: null,
  clearFocusedTarget: () => {},
  queuedPrompt: '',
  clearQueuedPrompt: () => {},
};

const AlexaContext = createContext(fallbackValue);

export function AlexaProvider({ children }) {
  const location = useLocation();
  const [isOpen, setIsOpen] = useState(false);
  const [mode, setMode] = useState('context');
  const [workspaceContext, setWorkspaceContext] = useState({});
  const [focusedTarget, setFocusedTarget] = useState(null);
  const [queuedPrompt, setQueuedPrompt] = useState('');

  const pageInfo = useMemo(
    () => resolveAlexaPageInfo(location?.pathname || '/'),
    [location?.pathname]
  );

  const registerWorkspaceContext = useCallback((patch) => {
    setWorkspaceContext((prev) => ({ ...prev, ...patch }));
    return () => {
      setWorkspaceContext({});
      setFocusedTarget(null);
    };
  }, []);

  const openAlexa = useCallback((options = {}) => {
    if (options.mode) setMode(options.mode);
    if (options.target) setFocusedTarget(options.target);
    if (options.prompt) setQueuedPrompt(options.prompt);
    setIsOpen(true);
  }, []);

  const closeAlexa = useCallback(() => setIsOpen(false), []);
  const toggleAlexa = useCallback(() => setIsOpen((v) => !v), []);

  const focusFieldForAlexa = useCallback((target) => {
    setMode('context');
    setFocusedTarget(target || null);
    setIsOpen(true);
  }, []);

  const clearFocusedTarget = useCallback(() => setFocusedTarget(null), []);
  const clearQueuedPrompt = useCallback(() => setQueuedPrompt(''), []);

  // Automatically detect focused text inputs/textareas in Studio workflows so Alexa always knows the active field
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const onFocusIn = (event) => {
      const el = event.target;
      if (!el || (el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA')) return;
      if (el.closest('[aria-label="Alexa Personal AI Assistant"]')) return;
      const type = String(el.type || 'text').toLowerCase();
      if (['password', 'email', 'search', 'file', 'checkbox', 'radio', 'url', 'number', 'color', 'hidden'].includes(type)) {
        return;
      }
      if (el.readOnly || el.disabled) return;

      let labelText = '';
      if (el.id) {
        try {
          const lbl = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
          if (lbl) labelText = lbl.textContent || '';
        } catch {
          /* ignore */
        }
      }
      if (!labelText) {
        const parentLbl = el.closest('label') || el.parentElement?.querySelector?.('label');
        if (parentLbl) labelText = parentLbl.textContent || '';
      }
      if (!labelText) {
        labelText = el.getAttribute('aria-label') || el.getAttribute('placeholder') || '';
      }
      const cleanLabel = String(labelText).replace(/\*/g, '').replace(/\s+/g, ' ').trim().slice(0, 48);
      if (!cleanLabel) return;

      setFocusedTarget((prev) => {
        if (prev?.explicit && prev?.element === el) return prev;
        return {
          field: el.id || el.name || 'field',
          fieldLabel: cleanLabel,
          currentValue: el.value || '',
          element: el,
          onInsert: (text) => setNativeInputValue(el, text),
        };
      });
    };

    document.addEventListener('focusin', onFocusIn, true);
    return () => document.removeEventListener('focusin', onFocusIn, true);
  }, []);

  const value = useMemo(
    () => ({
      isOpen,
      setIsOpen,
      openAlexa,
      closeAlexa,
      toggleAlexa,
      mode,
      setMode,
      pageInfo,
      workspaceContext,
      registerWorkspaceContext,
      focusFieldForAlexa,
      focusedTarget,
      clearFocusedTarget,
      queuedPrompt,
      clearQueuedPrompt,
    }),
    [
      isOpen,
      openAlexa,
      closeAlexa,
      toggleAlexa,
      mode,
      pageInfo,
      workspaceContext,
      registerWorkspaceContext,
      focusFieldForAlexa,
      focusedTarget,
      clearFocusedTarget,
      queuedPrompt,
      clearQueuedPrompt,
    ]
  );

  return <AlexaContext.Provider value={value}>{children}</AlexaContext.Provider>;
}

export const useAlexa = () => useContext(AlexaContext) || fallbackValue;

export default AlexaContext;
