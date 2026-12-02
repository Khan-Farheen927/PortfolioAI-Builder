import { useEffect, useMemo, useState } from 'react';
import { TEMPLATE_CATALOGUE } from '../data/templateCatalogue.js';
import { api } from '../services/api.js';

/**
 * Merges static `TEMPLATE_CATALOGUE` with live administrator availability and
 * tier overrides from `/api/public/templates/config`.
 *
 * Defaults synchronously to `TEMPLATE_CATALOGUE` so SSR smoke renders and
 * initial client paint never block on network requests.
 */
export default function useTemplateCatalogue() {
  const [overrides, setOverrides] = useState([]);

  useEffect(() => {
    let active = true;
    api
      .get('/public/templates/config')
      .then((data) => {
        if (active && Array.isArray(data?.overrides)) {
          setOverrides(data.overrides);
        }
      })
      .catch(() => {
        /* fallback cleanly to static catalogue */
      });
    return () => {
      active = false;
    };
  }, []);

  return useMemo(() => {
    if (!overrides.length) return TEMPLATE_CATALOGUE;
    const byId = new Map(overrides.map((o) => [o.templateId, o]));
    return TEMPLATE_CATALOGUE.filter((tpl) => {
      const ov = byId.get(tpl.id);
      return ov ? ov.enabled !== false : true;
    }).map((tpl) => {
      const ov = byId.get(tpl.id);
      if (!ov || !ov.tierOverride || ov.tierOverride === 'default') return tpl;
      return {
        ...tpl,
        tier: ov.tierOverride,
        premium: ov.tierOverride === 'premium',
      };
    });
  }, [overrides]);
}
