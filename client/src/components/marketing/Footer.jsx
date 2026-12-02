import { Link } from 'react-router-dom';
import Logo from '../ui/Logo.jsx';
import {
  TEMPLATE_COUNT,
  PREMIUM_TEMPLATE_COUNT,
  FREE_TEMPLATE_COUNT,
} from '../../data/templateCatalogue.js';
import { TEMPLATE_STYLES } from '../../data/templateStyles.js';

const COLUMNS = [
  {
    title: 'Platform',
    links: [
      { label: 'About', to: '/features#about' },
      { label: 'Features', to: '/features' },
      { label: 'Templates', to: '/templates' },
      { label: 'Pricing', to: '/premium' },
    ],
  },
  {
    title: 'Workspace',
    links: [
      { label: 'AI Portfolio Builder', to: '/dashboard/builder' },
      { label: 'AI Project Builder', to: '/dashboard/project-builder' },
      { label: 'Portfolio Analyzer', to: '/dashboard/analyzer' },
      { label: 'Blog Studio', to: '/dashboard/blog' },
    ],
  },
  {
    title: 'Templates',
    links: [
      { label: `All ${TEMPLATE_COUNT} Templates`, to: '/templates' },
      { label: `${FREE_TEMPLATE_COUNT} Free Templates`, to: '/templates?access=free' },
      { label: `${PREMIUM_TEMPLATE_COUNT} Premium Designs`, to: '/templates?access=premium' },
    ],
  },
  {
    title: 'Support & Legal',
    links: [
      { label: 'Contact', href: 'mailto:hello@portiai.app' },
      { label: 'Privacy Policy', to: '/privacy' },
      { label: 'Terms and Conditions', to: '/terms' },
    ],
  },
];

export default function Footer() {
  return (
    <footer id="footer" className="border-t border-line bg-surface">
      <div className="container-wide py-14">
        <div className="grid gap-12 lg:grid-cols-[1.25fr_2.2fr]">
          <div>
            <Logo size="md" />
            <p className="mt-4 max-w-sm text-[13.5px] leading-6 text-muted">
              AI-assisted portfolio platform for students, freshers, job seekers, and professionals. Build with{' '}
              {TEMPLATE_COUNT} templates, collaborate with Alexa AI, publish a shareable link, and download your Portfolio PDF.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <span className="badge-free">{FREE_TEMPLATE_COUNT} Free Templates</span>
              <span className="badge-premium">{PREMIUM_TEMPLATE_COUNT} Premium Designs</span>
              <span className="rounded border border-line bg-canvas px-2 py-0.5 text-[10.5px] font-medium text-muted">
                Publish Link &amp; Portfolio PDF
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
            {COLUMNS.map((column) => (
              <div key={column.title}>
                <p className="text-[11.5px] font-semibold uppercase tracking-[0.13em] text-ink">
                  {column.title}
                </p>
                <ul className="mt-3.5 space-y-2.5">
                  {column.links.map((link) => (
                    <li key={link.label}>
                      {link.href ? (
                        <a
                          href={link.href}
                          className="text-[13px] text-muted transition-colors hover:text-ink"
                        >
                          {link.label}
                        </a>
                      ) : (
                        <Link
                          to={link.to}
                          className="text-[13px] text-muted transition-colors hover:text-ink"
                        >
                          {link.label}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-4 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[12px] text-faint">
            © {new Date().getFullYear()} PortiAI · {TEMPLATE_COUNT} templates across {TEMPLATE_STYLES.length} visual
            styles · Obsidian Dark &amp; Light themes
          </p>
          <div className="flex flex-wrap items-center gap-5 text-[12px] text-faint">
            <Link to="/features#about" className="transition-colors hover:text-ink">
              About
            </Link>
            <Link to="/templates" className="transition-colors hover:text-ink">
              Templates
            </Link>
            <Link to="/features" className="transition-colors hover:text-ink">
              Features
            </Link>
            <Link to="/premium" className="transition-colors hover:text-ink">
              Pricing
            </Link>
            <a href="mailto:hello@portiai.app" className="transition-colors hover:text-ink">
              Contact
            </a>
            <Link to="/privacy" className="transition-colors hover:text-ink">
              Privacy Policy
            </Link>
            <Link to="/terms" className="transition-colors hover:text-ink">
              Terms and Conditions
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
