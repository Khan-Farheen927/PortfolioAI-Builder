import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Check, FilePlus2, LayoutTemplate, Lock, Sparkles } from 'lucide-react';
import { PageHeader } from '../components/ui/Kit.jsx';
import PremiumDialog from '../components/templates/PremiumDialog.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { portfolioService } from '../services/portfolioService.js';
import { TEMPLATE_COUNT, FREE_TEMPLATE_COUNT, PREMIUM_TEMPLATE_COUNT } from '../data/templateCatalogue.js';
import useTemplateCatalogue from '../hooks/useTemplateCatalogue.js';
import { getTemplate } from '../utils/templates.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function StartProject() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [creating, setCreating] = useState(false);
  const [applyingExisting, setApplyingExisting] = useState(false);
  const [existingPortfolios, setExistingPortfolios] = useState([]);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const { isPremium } = useAuth();
  const catalogue = useTemplateCatalogue();
  const templateId = params.get('template');
  const template = useMemo(() => {
    if (!templateId) return null;
    return catalogue.find((item) => item.id === templateId) || getTemplate(templateId);
  }, [catalogue, templateId]);
  const templateLocked = template?.tier === 'premium' && !isPremium;

  useEffect(() => {
    let active = true;
    portfolioService
      .list({ sort: 'updated' })
      .then((data) => {
        if (active) setExistingPortfolios(data?.portfolios || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const applyToExisting = async (portfolioId) => {
    if (!template || !portfolioId) return;
    if (templateLocked) {
      setUpgradeOpen(true);
      return;
    }
    setApplyingExisting(true);
    try {
      await portfolioService.selectTemplate(portfolioId, template.id);
      toast.success(`Applied ${template.name}`, {
        description: 'All your existing portfolio content and projects were preserved.',
      });
      navigate(`/dashboard/portfolio/${portfolioId}/edit`);
    } catch (error) {
      toast.error(error.message || 'Could not switch template.');
    } finally {
      setApplyingExisting(false);
    }
  };

  const createBlank = async () => {
    setCreating(true);
    try {
      const data = await portfolioService.create({ templateId: template?.id || 'developer', title: template ? `${template.name} portfolio` : 'Untitled portfolio' });
      toast.success('Empty draft created.');
      navigate(`/dashboard/portfolio/${data.portfolio.id}/edit`);
    } catch (error) {
      if (error?.code === 'PREMIUM_REQUIRED' || error?.status === 403) {
        setUpgradeOpen(true);
      } else {
        toast.error(error.message || 'Could not create the portfolio.');
      }
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={template ? `New ${template.name} portfolio` : 'New portfolio'}
        description="The AI builder collects your background and drafts the copy. Templates give you a design-first start. Both open the same editor."
      />

      {templateLocked ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warningLine bg-warningSoft px-4 py-3 text-[12.5px] text-warning">
          <span className="inline-flex items-center gap-2">
            <Lock size={13} aria-hidden="true" />
            <span>
              <span className="font-semibold">{template.name}</span> is a Premium design. Saving a portfolio with it
              needs an active plan on your account.
            </span>
          </span>
          <span className="flex flex-wrap items-center gap-2">
            <Link to="/premium" className="font-semibold underline underline-offset-2">
              About Premium
            </Link>
            <Link to="/templates?access=free" className="font-semibold underline underline-offset-2">
              Free templates
            </Link>
          </span>
        </div>
      ) : null}

      {template && existingPortfolios.length > 0 && !templateLocked ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-accent/40 bg-accent-soft/30 p-4">
          <div>
            <p className="text-[14px] font-semibold text-ink">
              Keep your existing content and switch to {template.name}?
            </p>
            <p className="mt-0.5 text-[12.5px] text-muted">
              Apply this design directly to “{existingPortfolios[0].title}” without erasing your bio, photos, skills, or projects.
            </p>
          </div>
          <button
            type="button"
            disabled={applyingExisting}
            onClick={() => applyToExisting(existingPortfolios[0].id)}
            className="btn-primary shrink-0"
          >
            <Check size={14} aria-hidden="true" />
            {applyingExisting ? 'Applying…' : `Apply to "${existingPortfolios[0].title}"`}
          </button>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Link to={`/dashboard/builder${template ? `?template=${template.id}` : ''}`} className="group flex flex-col rounded-lg border border-line bg-surface p-5 transition-colors hover:border-lineStrong">
          <span className="flex h-11 w-11 items-center justify-center rounded-md bg-accent text-accent-contrast">
            <Sparkles size={19} aria-hidden="true" />
          </span>
          <p className="mt-3.5 text-[14px] font-semibold text-ink">Create with AI</p>
          <p className="mt-1 flex-1 text-[13px] leading-6 text-muted">
            Answer a guided conversation about your role, projects and skills. The AI drafts editable copy from your
            facts only.
          </p>
          <span className="mt-3.5 inline-flex items-center gap-1 text-[12px] font-medium text-accent-hover">
            Open the builder
            <ArrowRight size={12} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </span>
        </Link>

        <Link to="/dashboard/templates" className="group flex flex-col rounded-lg border border-line bg-surface p-5 transition-colors hover:border-lineStrong">
          <span className="flex h-11 w-11 items-center justify-center rounded-md border border-line bg-canvas text-accent-hover">
            <LayoutTemplate size={19} aria-hidden="true" />
          </span>
          <p className="mt-3.5 text-[14px] font-semibold text-ink">Browse {TEMPLATE_COUNT} templates</p>
          <p className="mt-1 flex-1 text-[13px] leading-6 text-muted">
            Choose from {FREE_TEMPLATE_COUNT} Free originals and {PREMIUM_TEMPLATE_COUNT} Premium designs across 10
            layouts and 10 visual styles. Preview live before committing.
          </p>
          <span className="mt-3.5 inline-flex items-center gap-1 text-[12px] font-medium text-accent-hover">
            View gallery
            <ArrowRight size={12} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </span>
        </Link>

        <button type="button" onClick={createBlank} disabled={creating} className="group flex flex-col rounded-lg border border-line bg-surface p-5 text-left transition-colors hover:border-lineStrong disabled:opacity-60">
          <span className="flex h-11 w-11 items-center justify-center rounded-md border border-line bg-canvas text-accent-hover">
            <FilePlus2 size={19} aria-hidden="true" />
          </span>
          <p className="mt-3.5 text-[14px] font-semibold text-ink">{creating ? 'Creating draft…' : 'Start from blank'}</p>
          <p className="mt-1 flex-1 text-[13px] leading-6 text-muted">
            {template ? `Create an empty ${template.name} draft and fill every field manually.` : 'Create an empty draft and fill every field manually in the editor.'}
          </p>
          <span className="mt-3.5 inline-flex items-center gap-1 text-[12px] font-medium text-accent-hover">
            Create empty draft
            <ArrowRight size={12} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </span>
        </button>
      </div>

      <PremiumDialog
        open={upgradeOpen}
        onClose={() => setUpgradeOpen(false)}
        template={templateLocked ? template : null}
        featureTitle="Unlock Multiple Portfolios & Premium Templates"
        featureDescription="Free accounts include 1 portfolio and 6 Free templates. Upgrade to PortiAI Premium to create unlimited portfolios across all 106 designs."
      />
    </div>
  );
}
