import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { PORTIAI_ANNOUNCEMENTS } from '../src/data/announcements.js';
import { RIYA_PORTFOLIO, RIYA_SCENES } from '../src/data/riyaPortfolioData.js';

const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
const marqueeSource = readFileSync(
  new URL('../src/components/marketing/AnnouncementMarquee.jsx', import.meta.url),
  'utf8'
);
const heroSource = readFileSync(
  new URL('../src/components/marketing/CinematicHeroStage.jsx', import.meta.url),
  'utf8'
);

test('centralized announcement array contains the exact 7 PortiAI announcements', () => {
  const expected = [
    'Build Your Professional Portfolio with AI.',
    'Turn Your Skills into a Powerful Digital Identity.',
    'Create Stunning Portfolios with Premium Templates.',
    'Generate Projects with AI Project Builder.',
    'Analyze and Improve Your Portfolio with AI.',
    'Publish Your Portfolio and Share Your Unique Link.',
    'Download Your Professional Portfolio as PDF.',
  ];
  assert.deepEqual(
    PORTIAI_ANNOUNCEMENTS.map((item) => item.text),
    expected
  );
});

test('marquee uses pure CSS left-to-right keyframes, duplicated tracks, hover pause, and reduced-motion safeguards', () => {
  assert.match(css, /@keyframes portiai-marquee-ltr[\s\S]*?translate3d\(-50%,\s*0,\s*0\)[\s\S]*?translate3d\(0%,\s*0,\s*0\)/);
  assert.match(css, /\.portiai-marquee-shell:hover \.portiai-marquee-track[\s\S]*?animation-play-state:\s*paused/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.ok(!marqueeSource.includes('setInterval'), 'marquee avoids JavaScript continuous timers');
  assert.ok(!marqueeSource.includes('requestAnimationFrame'), 'marquee avoids JS animation loops');
  assert.match(marqueeSource, /duplicate/, 'marquee renders a duplicated seamless content track');
});

test('Riya Mahra live portfolio preview maintains consistent identity, assets, and all 7 scenes', () => {
  assert.equal(RIYA_PORTFOLIO.name, 'Riya Mahra');
  assert.equal(RIYA_PORTFOLIO.title, 'Full Stack Developer');
  assert.equal(RIYA_PORTFOLIO.photo, '/images/riya-mahra.jpg');
  assert.ok(
    existsSync(new URL('../public/images/riya-mahra.jpg', import.meta.url)),
    'Riya Mahra portrait image exists in public/images'
  );
  assert.deepEqual(
    RIYA_SCENES.map((s) => s.id),
    ['profile', 'about', 'skills', 'projects', 'blog', 'experience', 'contact']
  );
  for (const scene of RIYA_SCENES) {
    assert.ok(
      heroSource.includes(`data-scene="${scene.id}"`),
      `Hero preview renders continuous section data-scene="${scene.id}"`
    );
  }
  assert.ok(!heroSource.includes('portiai-float-badge'), 'no random floating badges around hero preview');
  assert.match(heroSource, /prefers-reduced-motion: reduce/, 'respects prefers-reduced-motion');
  assert.match(heroSource, /clearInterval/, 'cleans up auto-browse interval on unmount');
  assert.match(css, /\.riya-portfolio-sheet[\s\S]*?transition:\s*transform/);
});
