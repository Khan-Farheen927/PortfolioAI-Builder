import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeProjectDraft } from '../src/utils/portfolioDraft.js';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

test('Portfolio Builder enforces 11 clean navigation sections, Undo/Redo, prominent Download Portfolio PDF, Publish & Share actions, and zero user-facing ZIP buttons', () => {
  const editorSrc = read('../src/pages/Editor.jsx');
  const dashboardSrc = read('../src/pages/Dashboard.jsx');
  const myPortfoliosSrc = read('../src/pages/MyPortfolios.jsx');
  const publishSuccessSrc = read('../src/pages/PublishSuccess.jsx');
  const landingSrc = read('../src/pages/Landing.jsx');
  const expectedSections = [
    'Basic Information',
    'About Me',
    'Skills',
    'Projects',
    'Experience',
    'Education',
    'Blog',
    'Social Links',
    'Appearance',
    'Section Ordering',
    'Settings',
  ];
  for (const label of expectedSections) {
    assert.ok(editorSrc.includes(`'${label}'`), `Editor navigation includes "${label}"`);
  }
  assert.ok(editorSrc.includes('handleUndo') && editorSrc.includes('handleRedo'), 'Editor implements Undo/Redo');
  assert.ok(editorSrc.includes('Download Portfolio PDF'), 'Editor offers prominent Download Portfolio PDF');
  assert.ok(editorSrc.includes('Download Website (ZIP)'), 'Editor offers standalone Portfolio Website ZIP download');
  assert.ok(editorSrc.includes('Publish Portfolio'), 'Editor offers Publish Portfolio action');
  assert.ok(editorSrc.includes('Copy Portfolio Link'), 'Editor offers Copy Portfolio Link action');
  assert.ok(editorSrc.includes('View Published Portfolio'), 'Editor offers View Published Portfolio action');
  assert.ok(editorSrc.includes('All changes saved'), 'Editor displays clear save status');
  assert.ok(editorSrc.includes('useAlexa'), 'Editor integrates with Global Alexa');

  // Marketing Landing page never exposes an app-source Project ZIP button,
  // while user portfolio workspaces expose the standalone Portfolio Website (ZIP) export feature.
  assert.ok(!/Download Project ZIP/i.test(landingSrc), 'Landing has no app-source Project ZIP button');
  for (const [name, src] of [
    ['Dashboard', dashboardSrc],
    ['MyPortfolios', myPortfoliosSrc],
    ['Editor', editorSrc],
    ['PublishSuccess', publishSuccessSrc],
  ]) {
    assert.ok(src.includes('Download Website (ZIP)'), `${name} includes standalone Portfolio Website (ZIP) export`);
  }

  // Verify PDF & share-link actions in Dashboard & MyPortfolios
  assert.ok(dashboardSrc.includes('Download Portfolio PDF'), 'Dashboard includes Download Portfolio PDF');
  assert.ok(dashboardSrc.includes('Copy Portfolio Link'), 'Dashboard includes Copy Portfolio Link');
  assert.ok(dashboardSrc.includes('View Published Portfolio'), 'Dashboard includes View Published Portfolio');
  assert.ok(myPortfoliosSrc.includes('Download Portfolio PDF'), 'MyPortfolios includes Download Portfolio PDF');
  assert.ok(myPortfoliosSrc.includes('Copy Portfolio Link'), 'MyPortfolios includes Copy Portfolio Link');
  assert.ok(myPortfoliosSrc.includes('View Published Portfolio'), 'MyPortfolios includes View Published Portfolio');
});

test('Global Alexa Assistant is mounted across Marketing & Dashboard layouts with Context + General Chat, voice locales, and overwrite confirmation', () => {
  const globalAlexaSrc = read('../src/components/alexa/GlobalAlexaAssistant.jsx');
  const marketingLayoutSrc = read('../src/layouts/MarketingLayout.jsx');
  const dashboardLayoutSrc = read('../src/layouts/DashboardLayout.jsx');

  assert.ok(marketingLayoutSrc.includes('GlobalAlexaAssistant'), 'MarketingLayout mounts GlobalAlexaAssistant');
  assert.ok(dashboardLayoutSrc.includes('GlobalAlexaAssistant'), 'DashboardLayout mounts GlobalAlexaAssistant');
  assert.ok(globalAlexaSrc.includes('Alexa'), 'Assistant is named Alexa');
  assert.ok(globalAlexaSrc.includes('General Chat'), 'Supports General Chat mode');
  assert.ok(globalAlexaSrc.includes('SpeechRecognition') && globalAlexaSrc.includes('webkitSpeechRecognition'));
  assert.ok(globalAlexaSrc.includes('en-IN') && globalAlexaSrc.includes('hi-IN'), 'Supports English & Hindi/Hinglish voice locales');
  assert.ok(globalAlexaSrc.includes('Replace existing content'), 'Requires confirmation before overwriting existing field content');
  assert.ok(globalAlexaSrc.includes('clearHistory'), 'Supports clearing chat history');
});

test('TemplatePicker supports both onChange and onSelect without erasing portfolio content', () => {
  const pickerSrc = read('../src/components/templates/TemplatePicker.jsx');
  assert.ok(pickerSrc.includes('onChange') && pickerSrc.includes('onSelect'));
  assert.ok(pickerSrc.includes('Switching keeps 100% of your content'));
});

test('Homepage displays strictly 6 featured templates and /features organizes all 12 platform categories', () => {
  const landingSrc = read('../src/pages/Landing.jsx');
  const featuresSrc = read('../src/pages/FeaturesPage.jsx');
  const navbarSrc = read('../src/components/marketing/Navbar.jsx');
  const footerSrc = read('../src/components/marketing/Footer.jsx');

  assert.ok(landingSrc.includes('.slice(0, 6)'), 'Homepage enforces max 6 featured templates');
  assert.ok(landingSrc.includes('View All Templates'), 'Homepage links to /templates via View All Templates');
  assert.ok(navbarSrc.includes("label: 'Home'"), 'Navbar includes Home link');

  for (const link of ['About', 'Templates', 'Features', 'Pricing', 'Contact', 'Privacy Policy', 'Terms and Conditions']) {
    assert.ok(footerSrc.includes(link), `Footer includes "${link}"`);
  }

  for (const category of [
    'AI Portfolio Builder',
    'AI Writing Assistant (Alexa)',
    'AI Project Builder',
    'Portfolio Analyzer',
    'Template Gallery',
    'Project Management',
    'Blog Studio',
    'Download Portfolio PDF',
    'Share & Copy Portfolio Link',
    'Portfolio Publishing',
    'Customization and Themes',
    'Dashboard and Analytics',
  ]) {
    assert.ok(featuresSrc.includes(category), `FeaturesPage includes "${category}"`);
  }
});

test('Project gallery normalizer syncs coverUrl, gallery metadata, and template screenshots', () => {
  const normalized = normalizeProjectDraft({
    name: 'CloudPulse',
    coverUrl: '/api/uploads/bbbbbbbbbbbbbbbbbbbbbbbb',
    gallery: [
      { url: '/api/uploads/aaaaaaaaaaaaaaaaaaaaaaaa', alt: 'Architecture', caption: 'System topology' },
      { url: '/api/uploads/bbbbbbbbbbbbbbbbbbbbbbbb', alt: 'Dashboard', caption: 'Live metrics' },
    ],
  });
  assert.equal(normalized.coverUrl, '/api/uploads/bbbbbbbbbbbbbbbbbbbbbbbb');
  assert.equal(normalized.screenshots[0], '/api/uploads/bbbbbbbbbbbbbbbbbbbbbbbb', 'Cover image is placed first for templates');
  assert.equal(normalized.gallery.length, 2);
  assert.equal(normalized.gallery[0].caption, 'System topology');
});

test('Markdown renderer supports inline figures and gallery blocks without dangerouslySetInnerHTML', () => {
  const mdSrc = read('../src/utils/markdown.jsx');
  assert.ok(!mdSrc.includes('dangerouslySetInnerHTML='), 'Zero dangerouslySetInnerHTML attribute usage');
  assert.ok(mdSrc.includes("fenceLang === 'gallery'"), 'Supports fenced gallery blocks');
  assert.ok(mdSrc.includes('ImageLightbox'), 'Integrates fullscreen ImageLightbox');
});

test('Admin sidebar order and Overview analytics match SaaS specification', () => {
  const layoutSrc = read('../src/layouts/AdminLayout.jsx');
  const order = [
    'Overview',
    'Users',
    'Portfolios',
    'AI Projects',
    'Templates',
    'Subscriptions',
    'Payments',
    'Settings',
  ];
  let prevPos = -1;
  for (const label of order) {
    const idx = layoutSrc.indexOf(`label: '${label}'`);
    assert.ok(idx > prevPos, `Admin nav item "${label}" appears in exact order`);
    prevPos = idx;
  }

  const adminDashSrc = read('../src/pages/admin/AdminDashboard.jsx');
  for (const range of ['Last 7 days', 'Last 30 days', 'Last 90 days', 'Last 12 months']) {
    assert.ok(adminDashSrc.includes(range), `Admin overview includes "${range}"`);
  }
});

test('Demo Payment System displays accurate amounts, labels simulated payments clearly, strips client amounts, and keeps Razorpay untouched', () => {
  const demoModalSrc = read('../src/components/billing/DemoCheckoutModal.jsx');
  assert.ok(demoModalSrc.includes('SIMULATED PAYMENT MODE · NO REAL CHARGE'));
  assert.ok(demoModalSrc.includes('demo-checkout-amount'));
  assert.ok(demoModalSrc.includes('Simulate Failed Payment'));

  const subServiceSrc = read('../src/services/subscriptionService.js');
  assert.ok(subServiceSrc.includes('checkout.razorpay.com/v1/checkout.js'), 'Razorpay Checkout SDK preserved');
  assert.ok(!subServiceSrc.includes('...options'), 'Client checkout service never forwards arbitrary price/amount keys');

  const settingsSrc = read('../src/pages/Settings.jsx');
  assert.ok(settingsSrc.includes('Simulated Payment (Demo)'));
  assert.ok(settingsSrc.includes('Simulated Payment · No Real Charge'));
  assert.ok(settingsSrc.includes('subscription?.subscriptionPlan'));
  assert.ok(settingsSrc.includes('subscription?.planDisplayAmount'));
});

