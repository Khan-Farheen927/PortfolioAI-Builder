/**
 * End-to-end API test suite.
 *
 * Runs the real Express app against a real MongoDB instance (an on-disk mongod
 * started by mongodb-memory-server) and a local stub that mimics the Gemini
 * REST endpoint. Nothing is mocked inside the application itself: routes,
 * validation, authentication, persistence, ownership checks and the AI error
 * paths are all exercised through HTTP.
 *
 *   npm test
 */
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';

const MOCK_PORT = 8971;
const API_PORT = 8972;

/* ------------------------------------------------------------------ */
/* Gemini stub                                                         */
/* ------------------------------------------------------------------ */
const geminiStub = { mode: 'ok' };

const startGeminiStub = () =>
  new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
      });
      req.on('end', () => {
        const send = (status, payload) => {
          res.writeHead(status, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(payload));
        };

        if (geminiStub.mode === 'quota') {
          return send(429, {
            error: {
              code: 429,
              message: 'You exceeded your current quota. Quota exceeded for requests per day.',
              status: 'RESOURCE_EXHAUSTED',
              details: [{ retryDelay: '37s' }],
            },
          });
        }

        if (geminiStub.mode === 'empty') {
          return send(200, { candidates: [{ content: { parts: [] }, finishReason: 'STOP' }] });
        }

        if (geminiStub.mode === 'broken') {
          res.writeHead(502, { 'Content-Type': 'application/json' });
          return res.end('<html>bad gateway</html>');
        }

        if (geminiStub.mode === 'skills') {
          return send(200, {
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        technical: ['Node.js', 'Express', 'MongoDB', 'Jest'],
                        soft: ['Code review'],
                      }),
                    },
                  ],
                },
                finishReason: 'STOP',
              },
            ],
          });
        }

        if (geminiStub.mode === 'analysis') {
          return send(200, {
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        issues: [
                          {
                            severity: 'low',
                            section: 'projects',
                            message: 'The project outcome is described in the present tense without a result.',
                          },
                        ],
                        recommendations: [
                          {
                            priority: 'next',
                            section: 'projects',
                            title: 'State what changed',
                            detail: 'Mention whether the API is deployed or only tested locally.',
                          },
                        ],
                        examples: [
                          {
                            label: 'Project description',
                            before: 'A library API.',
                            after: 'A library lending API with JWT authentication and integration tests for every endpoint.',
                          },
                        ],
                      }),
                    },
                  ],
                },
                finishReason: 'STOP',
              },
            ],
          });
        }

        if (geminiStub.mode === 'builder') {
          return send(200, {
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        summary: 'BCA student building tested REST APIs with Node.js and Express.',
                        bio: 'I build small, tested REST APIs. My main project is a campus events portal with JWT authentication.',
                        skills: [
                          { name: 'Node.js', category: 'technical' },
                          { name: 'Express', category: 'technical' },
                        ],
                        projects: [
                          {
                            name: 'Campus events portal',
                            description: 'A registration portal with JWT authentication and CSV export.',
                            technologies: ['Node.js', 'MongoDB'],
                          },
                        ],
                        experience: [],
                        achievements: [],
                      }),
                    },
                  ],
                },
                finishReason: 'STOP',
              },
            ],
          });
        }

        if (geminiStub.mode === 'project-builder') {
          return send(200, {
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        title: 'Realtime Incident Status Hub',
                        alternativeTitles: ['PulseStatus API', 'OpsBeacon Status Page'],
                        tagline: 'Self-hosted incident status page and webhook notifier built on Node.js and React.',
                        description:
                          'A full-stack status monitoring dashboard where engineering teams publish incident updates, track uptime checks, and notify subscribers via signed webhooks.',
                        features: [
                          'Component-level health status indicators with incident timelines',
                          'HMAC-signed webhook delivery with retry backoff',
                          'Role-based operator dashboard secured with HTTP-only JWT sessions',
                        ],
                        technologies: ['React', 'Node.js', 'Express', 'MongoDB'],
                        technicalDetails:
                          'Uses Express REST controllers with Zod payload schemas, Mongoose indexed collections for incident timelines, and React optimistic updates.',
                        contributions:
                          'Designed the incident schema, webhook HMAC signer, and responsive public status timeline.',
                        documentation:
                          '# Realtime Incident Status Hub\n\n## Overview\nSelf-hosted status page and incident timeline.\n\n## Features\n- Signed webhooks\n- Incident history',
                      }),
                    },
                  ],
                },
                finishReason: 'STOP',
              },
            ],
          });
        }

        if (geminiStub.mode === 'analysis-malformed') {
          return send(200, {
            candidates: [{ content: { parts: [{ text: '{ this is not valid json' }] }, finishReason: 'STOP' }],
          });
        }

        // default: valid text result
        return send(200, {
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      text: 'Final-year BCA student building REST APIs with Node.js and Express, with one documented authentication project.',
                      notes: 'Used only the supplied facts.',
                    }),
                  },
                ],
              },
            },
          ],
          finishReason: 'STOP',
        });
      });
    });
    server.listen(MOCK_PORT, '127.0.0.1', () => resolve(server));
  });

/* ------------------------------------------------------------------ */
/* Environment is configured before the app modules are imported       */
/* ------------------------------------------------------------------ */
const dataDir = path.join(process.cwd(), '.data', 'test-mongodb');
await fs.mkdir(dataDir, { recursive: true });

let mongod;
process.env.NODE_ENV = 'development';
process.env.MONGOMS_RUNTIME_DOWNLOAD = 'false';
try {
  const { MongoMemoryServer } = await import('mongodb-memory-server');
  mongod = await MongoMemoryServer.create({ instance: { dbPath: dataDir, storageEngine: 'wiredTiger' } });
  process.env.MONGODB_URI = mongod.getUri('portiai_test');
} catch (err) {
  const { createMongodbTwinServer } = await import('@volter/twin-mongodb');
  mongod = await createMongodbTwinServer({ port: 27019 });
  process.env.MONGODB_URI = `${mongod.url}/portiai_test`;
}
process.env.PORT = String(API_PORT);
process.env.SESSION_SECRET = 'test-secret-that-is-long-enough-for-signing';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.GEMINI_API_KEY = 'test-key';
process.env.GEMINI_MODEL = 'gemini-test-model';
process.env.GEMINI_API_BASE_URL = `http://127.0.0.1:${MOCK_PORT}`;
process.env.GEMINI_TIMEOUT_MS = '5000';
process.env.AI_DAILY_REQUEST_CAP = '50';
process.env.AI_RATE_LIMIT_PER_MIN = '500'; // the suite fires many AI calls quickly
process.env.API_RATE_LIMIT_PER_MIN = '1500'; // 90+ end-to-end tests share one loopback IP

const { connectDatabase, disconnectDatabase } = await import('../src/config/db.js');
const { createApp } = await import('../src/app.js');

await connectDatabase();
const app = createApp();
const stub = await startGeminiStub();
const server = app.listen(API_PORT, '127.0.0.1');

const BASE = `http://127.0.0.1:${API_PORT}/api`;

/* ------------------------------------------------------------------ */
/* Tiny test harness                                                   */
/* ------------------------------------------------------------------ */
const results = [];
let currentSuite = '';

const suite = (name) => {
  currentSuite = name;
  console.log(`\n\x1b[1m${name}\x1b[0m`);
};

const test = async (name, fn) => {
  try {
    await fn();
    results.push({ suite: currentSuite, name, ok: true });
    console.log(`  \x1b[32m✓\x1b[0m ${name}`);
  } catch (error) {
    results.push({ suite: currentSuite, name, ok: false, error });
    console.log(`  \x1b[31m✗\x1b[0m ${name}`);
    console.log(`    \x1b[31m${error.message}\x1b[0m`);
  }
};

/** Minimal cookie jar so several clients can be tested side by side. */
const createClient = () => {
  let cookie = '';
  const request = async (method, url, body, extraHeaders = {}) => {
    const headers = { Accept: 'application/json', ...extraHeaders };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (cookie) headers.Cookie = cookie;
    const response = await fetch(`${BASE}${url}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const setCookie = response.headers.getSetCookie?.() || [];
    setCookie.forEach((entry) => {
      const [pair] = entry.split(';');
      if (pair.startsWith('portiai_session=')) {
        cookie = pair.endsWith('=') ? '' : pair;
      }
    });
    const text = await response.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    return { status: response.status, body: json, raw: text };
  };
  return {
    get: (url, headers) => request('GET', url, undefined, headers),
    post: (url, body, headers) => request('POST', url, body ?? {}, headers),
    put: (url, body) => request('PUT', url, body ?? {}),
    patch: (url, body) => request('PATCH', url, body ?? {}),
    delete: (url, body) => request('DELETE', url, body ?? {}),
    get cookie() {
      return cookie;
    },
    set cookie(value) {
      cookie = value;
    },
  };
};

const uniqueEmail = (label) => `${label}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}@example.com`;

const samplePortfolio = {
  title: 'Internship portfolio',
  templateId: 'developer',
  profile: {
    fullName: 'Test Student',
    title: 'BCA Student · Backend Developer',
    summary:
      'Final-year BCA student building REST APIs with Node.js and Express, currently looking for a backend internship.',
    bio:
      'I study Computer Applications and build small complete services rather than tutorial clones. My last project was a library lending API with authentication and role-based access, and I care about clear error messages and tests.',
    location: 'Rohtak, Haryana',
    contactEmail: 'student@example.com',
    photoUrl: '',
    links: [{ label: 'Notes', url: 'https://example.com/notes' }],
  },
  skills: [
    { name: 'Node.js', category: 'technical' },
    { name: 'Express', category: 'technical' },
    { name: 'MongoDB', category: 'technical' },
    { name: 'Jest', category: 'technical' },
    { name: 'Code review', category: 'soft' },
  ],
  education: [
    {
      institution: 'M.D. University',
      degree: 'Bachelor of Computer Applications',
      field: 'Computer Applications',
      startDate: '2023',
      endDate: '2026',
      grade: '78%',
      achievements: '',
    },
  ],
  projects: [
    {
      name: 'Library Lending API',
      description:
        'A REST API for tracking borrowed books with JWT authentication and two roles. Librarians add titles and mark returns; students see their own borrow history. Integration tests cover every endpoint.',
      technologies: ['Node.js', 'Express', 'MongoDB', 'Jest'],
      projectUrl: 'https://example.com/library',
      githubUrl: 'https://github.com/example/library',
      contributions: 'Designed the schema and wrote the authentication middleware.',
    },
  ],
  experience: [
    {
      role: 'Backend Intern',
      organization: 'Local studio',
      startDate: 'Jun 2025',
      endDate: 'Aug 2025',
      responsibilities: 'Built four Express endpoints for an internal inventory tool.',
      achievements: '',
    },
  ],
  achievements: [{ title: 'Node.js certificate', issuer: 'Course provider', date: '2025', description: '' }],
  socialLinks: { github: 'https://github.com/example', linkedin: '', twitter: '', website: '' },
  theme: { accent: '#1f5c4a', font: 'mono', density: 'comfortable' },
  visibleSections: [
    { id: 'about', label: 'About', visible: true, order: 0 },
    { id: 'skills', label: 'Skills', visible: true, order: 1 },
    { id: 'projects', label: 'Projects', visible: true, order: 2 },
    { id: 'experience', label: 'Experience', visible: true, order: 3 },
    { id: 'education', label: 'Education', visible: true, order: 4 },
    { id: 'achievements', label: 'Achievements', visible: false, order: 5 },
    { id: 'contact', label: 'Contact', visible: true, order: 6 },
  ],
};

const alice = createClient();
const bob = createClient();
const aliceEmail = uniqueEmail('alice');
const bobEmail = uniqueEmail('bob');
let alicePortfolioId = null;
let aliceSlug = null;

/* ------------------------------------------------------------------ */
/* Health                                                              */
/* ------------------------------------------------------------------ */
suite('Health & security headers');

await test('GET /api/health reports a connected database', async () => {
  const res = await alice.get('/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.data.database, 'connected');
  assert.equal(res.body.data.ai, 'configured');
});

await test('unknown API routes return a JSON 404', async () => {
  const res = await alice.get('/does-not-exist');
  assert.equal(res.status, 404);
  assert.equal(res.body.error.code, 'NOT_FOUND');
});

await test('the deployed frontend origin is allowed with credentials', async () => {
  const origin = 'https://portiai-frontend.onrender.com';
  const res = await fetch(`${BASE}/health`, { headers: { Origin: origin } });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('access-control-allow-origin'), origin);
  assert.equal(res.headers.get('access-control-allow-credentials'), 'true');

  // Preflight for a credentialed GET/JSON POST.
  const preflight = await fetch(`${BASE}/auth/me`, {
    method: 'OPTIONS',
    headers: {
      Origin: origin,
      'Access-Control-Request-Method': 'GET',
      'Access-Control-Request-Headers': 'content-type',
    },
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), origin);
  assert.match(preflight.headers.get('access-control-allow-methods') || '', /GET/);
  assert.match(preflight.headers.get('access-control-allow-headers') || '', /Content-Type/i);
});

await test('health reports the browser origins the API accepts', async () => {
  const res = await fetch(`${BASE}/health`);
  assert.equal(res.status, 200);
  const { data } = await res.json();
  assert.ok(Array.isArray(data.allowedOrigins), 'allowedOrigins is an array');
  assert.ok(
    data.allowedOrigins.includes('https://portiai-frontend.onrender.com'),
    'the deployed frontend origin is always allow-listed'
  );
});

await test('the CORS allow-list denies unknown origins in production only', async () => {
  const { isAllowedOrigin } = await import('../src/utils/corsOrigin.js');
  const renderOrigin = 'https://portiai-frontend.onrender.com';
  const production = { clientUrls: [renderOrigin], isProduction: true };

  assert.equal(isAllowedOrigin(renderOrigin, production), true);
  assert.equal(isAllowedOrigin(`${renderOrigin}/`, production), true, 'a trailing slash is tolerated');
  assert.equal(isAllowedOrigin('https://evil.example.com', production), false);
  assert.equal(isAllowedOrigin(undefined, production), true, 'requests without an Origin header are allowed');

  // A configured extra origin keeps working alongside the built-in one.
  const withVercel = { clientUrls: ['https://portiai.vercel.app', renderOrigin], isProduction: true };
  assert.equal(isAllowedOrigin('https://portiai.vercel.app', withVercel), true);
  assert.equal(isAllowedOrigin('https://portiai-git-main-user.vercel.app', withVercel), true, 'preview deployments');
  assert.equal(isAllowedOrigin('https://portiai-git-main-user.vercel.app', production), false, 'no Vercel app configured');

  // Development reflects any origin so tunnels and hosted previews work.
  assert.equal(isAllowedOrigin('https://random-tunnel.example', { clientUrls: [], isProduction: false }), true);
});

await test('security headers are present', async () => {
  const response = await fetch(`${BASE}/health`);
  assert.match(response.headers.get('x-content-type-options') || '', /nosniff/);
  assert.ok(response.headers.get('x-frame-options'), 'x-frame-options missing');
});

/* ------------------------------------------------------------------ */
/* Authentication                                                      */
/* ------------------------------------------------------------------ */
suite('Authentication');

await test('register creates an account and sets an HTTP-only session cookie', async () => {
  const res = await alice.post('/auth/register', { name: 'Alice Student', email: aliceEmail, password: 'Passw0rd123' });
  assert.equal(res.status, 201);
  assert.equal(res.body.data.user.email, aliceEmail);
  assert.ok(!('passwordHash' in res.body.data.user), 'password hash leaked');
  assert.ok(alice.cookie.startsWith('portiai_session='));
});

await test('duplicate email is rejected with 409', async () => {
  const res = await alice.post('/auth/register', { name: 'Alice Again', email: aliceEmail, password: 'Passw0rd123' });
  assert.equal(res.status, 409);
  assert.match(res.body.error.message, /already exists/i);
});

await test('invalid registration input is rejected with field details', async () => {
  const res = await alice.post('/auth/register', { name: 'A', email: 'not-an-email', password: 'short' });
  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, 'VALIDATION_ERROR');
  assert.ok(Array.isArray(res.body.error.details));
});

await test('GET /auth/me returns the session user and real counts', async () => {
  const res = await alice.get('/auth/me');
  assert.equal(res.status, 200);
  assert.equal(res.body.data.user.email, aliceEmail);
  assert.deepEqual(res.body.data.stats, { portfolios: 0, published: 0 });
});

await test('wrong password returns 401 without revealing whether the account exists', async () => {
  const wrong = await createClient().post('/auth/login', { email: aliceEmail, password: 'WrongPass123' });
  const missing = await createClient().post('/auth/login', { email: uniqueEmail('nobody'), password: 'WrongPass123' });
  assert.equal(wrong.status, 401);
  assert.equal(missing.status, 401);
  assert.equal(wrong.body.error.message, missing.body.error.message);
});

await test('logout invalidates the session cookie server-side', async () => {
  // Uses its own account: logging out bumps the account's token version, which
  // would invalidate every other session for that user too.
  const logoutEmail = uniqueEmail('logout');
  const sessionClient = createClient();
  await sessionClient.post('/auth/register', { name: 'Logout User', email: logoutEmail, password: 'Passw0rd123' });
  const stolen = sessionClient.cookie;
  assert.equal((await sessionClient.get('/auth/me')).status, 200);

  const logout = await sessionClient.post('/auth/logout');
  assert.equal(logout.status, 200);
  assert.equal((await sessionClient.get('/auth/me')).status, 401);

  // Replaying the old cookie must fail: logout bumped the token version.
  const replay = createClient();
  replay.cookie = stolen;
  assert.equal((await replay.get('/auth/me')).status, 401);
});

await test('unauthenticated access to private endpoints returns 401', async () => {
  assert.equal((await createClient().get('/portfolios')).status, 401);
  assert.equal((await createClient().post('/portfolios')).status, 401);
});

/* ------------------------------------------------------------------ */
/* Portfolio CRUD                                                      */
/* ------------------------------------------------------------------ */
suite('Portfolio create, read, update, delete');

await test('POST /portfolios creates a draft owned by the caller', async () => {
  const res = await alice.post('/portfolios', {});
  assert.equal(res.status, 201);
  alicePortfolioId = res.body.data.portfolio.id;
  assert.equal(res.body.data.portfolio.published, false);
  assert.ok(res.body.data.portfolio.slug, 'a draft still receives a reserved slug');
  assert.equal(res.body.data.portfolio.profile.contactEmail, aliceEmail);
});

await test('PUT /portfolios/:id persists content and sanitises unsafe input', async () => {
  const payload = {
    ...samplePortfolio,
    profile: {
      ...samplePortfolio.profile,
      bio: `${samplePortfolio.profile.bio} <script>alert('xss')</script>`,
      photoUrl: 'javascript:alert(1)',
    },
    projects: [{ ...samplePortfolio.projects[0], projectUrl: 'javascript:alert(2)' }],
  };
  const res = await alice.put(`/portfolios/${alicePortfolioId}`, payload);
  assert.equal(res.status, 200);
  const saved = res.body.data.portfolio;
  assert.ok(!/<script/i.test(saved.profile.bio), 'HTML was not stripped');
  assert.equal(saved.profile.photoUrl, '', 'javascript: URL should be rejected');
  assert.equal(saved.projects[0].projectUrl, '', 'javascript: URL should be rejected');
  assert.equal(saved.projects[0].githubUrl, 'https://github.com/example/library');
  assert.equal(saved.templateId, 'developer');
  assert.equal(saved.theme.accent, '#1f5c4a');
});

await test('GET /portfolios lists only the caller\'s portfolios with accurate stats', async () => {
  const res = await alice.get('/portfolios');
  assert.equal(res.status, 200);
  assert.equal(res.body.data.portfolios.length, 1);
  assert.equal(res.body.data.stats.total, 1);
  assert.equal(res.body.data.stats.published, 0);
  assert.equal(res.body.data.portfolios[0].projectCount, 1);
});

await test('search and status filters work', async () => {
  const match = await alice.get('/portfolios?search=internship');
  assert.equal(match.body.data.portfolios.length, 1);
  const noMatch = await alice.get('/portfolios?search=zzz-not-there');
  assert.equal(noMatch.body.data.portfolios.length, 0);
  const drafts = await alice.get('/portfolios?status=draft');
  assert.equal(drafts.body.data.portfolios.length, 1);
  const published = await alice.get('/portfolios?status=published');
  assert.equal(published.body.data.portfolios.length, 0);
});

await test('a free account is limited to 1 portfolio until upgraded, while premium can duplicate freely', async () => {
  const blockedDup = await alice.post(`/portfolios/${alicePortfolioId}/duplicate`);
  assert.equal(blockedDup.status, 403);
  assert.equal(blockedDup.body.error.code, 'PREMIUM_REQUIRED');

  const blockedCreate = await alice.post('/portfolios', { title: 'Second free attempt' });
  assert.equal(blockedCreate.status, 403);
  assert.equal(blockedCreate.body.error.code, 'PREMIUM_REQUIRED');

  const { User } = await import('../src/models/User.js');
  await User.updateOne({ email: aliceEmail }, { $set: { plan: 'premium', premiumSince: new Date(), premiumSource: 'grant' } });
  try {
    const res = await alice.post(`/portfolios/${alicePortfolioId}/duplicate`);
    assert.equal(res.status, 201);
    const copy = res.body.data.portfolio;
    assert.match(copy.title, /\(copy\)/);
    assert.equal(copy.published, false);
    assert.notEqual(copy.id, alicePortfolioId);
    assert.notEqual(copy.slug, aliceSlug);

    const list = await alice.get('/portfolios');
    assert.equal(list.body.data.portfolios.length, 2);

    // Editing the copy must not touch the original.
    await alice.put(`/portfolios/${copy.id}`, { title: 'Only the copy' });
    const original = await alice.get(`/portfolios/${alicePortfolioId}`);
    assert.equal(original.body.data.portfolio.title, 'Internship portfolio');

    const removed = await alice.delete(`/portfolios/${copy.id}`);
    assert.equal(removed.status, 200);
    assert.equal((await alice.get(`/portfolios/${copy.id}`)).status, 404);
  } finally {
    await User.updateOne(
      { email: aliceEmail },
      { $set: { plan: 'free', premiumUntil: null, premiumSince: null, premiumSource: 'none' } }
    );
  }
});

await test('template switching keeps content intact', async () => {
  for (const templateId of ['student', 'designer', 'developer', 'dark', 'freelancer', 'executive']) {
    const res = await alice.put(`/portfolios/${alicePortfolioId}`, { templateId });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.portfolio.templateId, templateId);
    assert.equal(res.body.data.portfolio.projects[0].name, 'Library Lending API');
    assert.equal(res.body.data.portfolio.skills.length, 5);
  }
});

await test('template selection regression: creation, normalization, and safe fallback across all templates', async () => {
  const { User } = await import('../src/models/User.js');
  await User.updateOne({ email: aliceEmail }, { $set: { plan: 'premium', premiumSince: new Date(), premiumSource: 'grant' } });
  try {
    // Test creation with explicit registered IDs, each applying its own default accent
    const expectedAccents = {
      developer: '#2563eb',
      dark: '#8ab4f8',
      designer: '#8a4b32',
      student: '#2f6f8f',
      freelancer: '#215b7a',
      executive: '#8a6a3b',
    };
    for (const [templateId, accent] of Object.entries(expectedAccents)) {
      const res = await alice.post('/portfolios', { title: `Test ${templateId}`, templateId });
      assert.equal(res.status, 201);
      assert.equal(res.body.data.portfolio.templateId, templateId);
      assert.equal(res.body.data.portfolio.theme.accent, accent);
      await alice.delete(`/portfolios/${res.body.data.portfolio.id}`);
    }

    // Test aliases and casing
    const devAlias = await alice.post('/portfolios', { templateId: 'developer-portfolio' });
    assert.equal(devAlias.status, 201);
    assert.equal(devAlias.body.data.portfolio.templateId, 'developer');
    await alice.delete(`/portfolios/${devAlias.body.data.portfolio.id}`);

    const edUpper = await alice.post('/portfolios', { templateId: 'DESIGNER' });
    assert.equal(edUpper.status, 201);
    assert.equal(edUpper.body.data.portfolio.templateId, 'designer');
    await alice.delete(`/portfolios/${edUpper.body.data.portfolio.id}`);

    // Test invalid templateId falls back safely to the default without crashing
    const invalidRes = await alice.post('/portfolios', { templateId: 'nonexistent-template-id' });
    assert.equal(invalidRes.status, 201);
    assert.equal(invalidRes.body.data.portfolio.templateId, 'developer');
    await alice.delete(`/portfolios/${invalidRes.body.data.portfolio.id}`);
  } finally {
    await User.updateOne(
      { email: aliceEmail },
      { $set: { plan: 'free', premiumUntil: null, premiumSince: null, premiumSource: 'none' } }
    );
  }

  // Test PUT with invalid templateId does not wipe existing valid templateId
  const setDev = await alice.put(`/portfolios/${alicePortfolioId}`, { templateId: 'developer' });
  assert.equal(setDev.body.data.portfolio.templateId, 'developer');
  const setInvalid = await alice.put(`/portfolios/${alicePortfolioId}`, { title: 'Updated Title', templateId: 'completely-bogus' });
  assert.equal(setInvalid.status, 200);
  assert.equal(setInvalid.body.data.portfolio.templateId, 'developer');
  await alice.put(`/portfolios/${alicePortfolioId}`, { title: 'Internship portfolio' });
});

/* ------------------------------------------------------------------ */
/* Premium entitlement                                                 */
/* ------------------------------------------------------------------ */
suite('Premium templates and entitlements');

await test('a new account is on the free plan and reports the catalogue sizes', async () => {
  const res = await alice.get('/auth/me');
  assert.equal(res.status, 200);
  const { subscription } = res.body.data;
  assert.equal(subscription.plan, 'free');
  assert.equal(subscription.isPremium, false);
  assert.ok(subscription.templates.premium >= 100, 'the premium catalogue has at least 100 templates');
  assert.equal(subscription.templates.free, 6);
  assert.ok(subscription.templates.total >= 106);
  assert.equal(subscription.billing.providerConfigured, false);
  assert.equal(res.body.data.user.plan, 'free');
});

await test('GET /subscription requires authentication and returns the caller\'s plan', async () => {
  assert.equal((await createClient().get('/subscription')).status, 401);
  const res = await alice.get('/subscription');
  assert.equal(res.status, 200);
  assert.equal(res.body.data.subscription.isPremium, false);
  const premiumPlan = res.body.data.plans.find((plan) => plan.id === 'premium');
  assert.ok(premiumPlan, 'the premium plan is described');
  assert.ok(premiumPlan.features.some((feature) => /premium templates/i.test(feature)));
});

await test('a free account cannot create or switch to a premium template', async () => {
  const create = await alice.post('/portfolios', { title: 'Premium attempt', templateId: 'bento-bubble-blocks' });
  assert.equal(create.status, 403);
  assert.equal(create.body.error.code, 'PREMIUM_REQUIRED');

  const before = await alice.get(`/portfolios/${alicePortfolioId}`);
  const update = await alice.put(`/portfolios/${alicePortfolioId}`, { templateId: 'showcase-premiere' });
  assert.equal(update.status, 403);
  assert.equal(update.body.error.code, 'PREMIUM_REQUIRED');
  const after = await alice.get(`/portfolios/${alicePortfolioId}`);
  assert.equal(after.body.data.portfolio.templateId, before.body.data.portfolio.templateId, 'the design was not changed');
});

await test('public pricing exposes the configured amounts without a session', async () => {
  const res = await fetch(`${BASE}/subscription/plans`);
  assert.equal(res.status, 200, 'pricing is readable while signed out');
  const body = await res.json();
  const { pricing, plans, billing } = body.data;

  assert.equal(pricing.plan, 'premium');
  assert.equal(pricing.currency, 'INR');
  assert.ok(pricing.monthly.amount > 0, 'a monthly amount is configured');
  assert.ok(pricing.yearly.amount > 0, 'a yearly amount is configured');
  assert.match(pricing.monthly.display, /₹/);
  assert.equal(pricing.monthly.period, 'month');
  assert.equal(pricing.yearly.period, 'year');
  assert.equal(pricing.monthly.amount * 12 - pricing.yearly.amount, pricing.yearly.savingAmount);
  // Without PREMIUM_PRICE_* in the environment the amounts are marked indicative.
  assert.equal(pricing.source, 'default');
  assert.equal(pricing.confirmed, false);
  assert.match(pricing.note, /PREMIUM_PRICE_MONTHLY/);

  const premiumPlan = plans.find((plan) => plan.id === 'premium');
  assert.equal(premiumPlan.name, 'Premium');
  assert.equal(premiumPlan.price, pricing.monthly.display);
  assert.equal(premiumPlan.amount, pricing.monthly.amount);
  assert.equal(premiumPlan.pricing.yearly.amount, pricing.yearly.amount);
  assert.ok(premiumPlan.features.some((feature) => /premium templates/i.test(feature)));

  assert.equal(billing.checkoutConfigured, false);
  assert.equal(billing.devUpgradeEnabled, true, 'development mode is on outside production');
  assert.equal(billing.upgradePath, 'development');
});

await test('starting a checkout requires a session', async () => {
  assert.equal((await createClient().post('/subscription/checkout', { interval: 'monthly' })).status, 401);
});

await test('with no payment path the upgrade is refused instead of faked', async () => {
  const previous = process.env.BILLING_DEV_UPGRADE;
  process.env.BILLING_DEV_UPGRADE = 'false';
  try {
    const res = await alice.post('/subscription/checkout', { interval: 'monthly' });
    assert.equal(res.status, 503);
    assert.equal(res.body.error.code, 'BILLING_NOT_CONFIGURED');
    assert.match(res.body.error.message, /BILLING_CHECKOUT_URL/);

    const status = await alice.get('/subscription');
    assert.equal(status.body.data.subscription.isPremium, false, 'the plan was not changed');
    assert.equal(status.body.data.billing.upgradePath, 'operator');
    assert.equal(status.body.data.billing.devUpgradeEnabled, false);

    // The protected endpoint still refuses premium designs.
    const blocked = await alice.post('/portfolios', { title: 'No plan', templateId: 'bento-bubble-blocks' });
    assert.equal(blocked.status, 403);
    assert.equal(blocked.body.error.code, 'PREMIUM_REQUIRED');
  } finally {
    if (previous === undefined) delete process.env.BILLING_DEV_UPGRADE;
    else process.env.BILLING_DEV_UPGRADE = previous;
  }
});

await test('the development upgrade activates the plan server-side and unlocks the catalogue immediately', async () => {
  const { User } = await import('../src/models/User.js');
  const before = await alice.get('/auth/me');
  assert.equal(before.body.data.subscription.isPremium, false);

  const res = await alice.post('/subscription/checkout', { interval: 'monthly' });
  assert.equal(res.status, 200);
  assert.equal(res.body.data.mode, 'activated');
  assert.equal(res.body.data.activation, 'development');
  assert.equal(res.body.data.subscription.isPremium, true);

  // The same session, with no new cookie and no client-side flag:
  const after = await alice.get('/auth/me');
  assert.equal(after.body.data.subscription.isPremium, true);
  assert.equal(after.body.data.subscription.plan, 'premium');
  assert.equal(after.body.data.subscription.source, 'dev');
  assert.equal(after.body.data.subscription.templates.accessible, after.body.data.subscription.templates.total);

  const stored = await User.findOne({ email: aliceEmail });
  assert.equal(stored.plan, 'premium');
  assert.equal(stored.premiumSource, 'dev');
  const days = (stored.premiumUntil.getTime() - Date.now()) / 86_400_000;
  assert.ok(days > 27 && days <= 32, `one month of access was granted (got ${days.toFixed(1)} days)`);

  // A premium design can now be created by the same session.
  const created = await alice.post('/portfolios', { title: 'Upgraded design', templateId: 'gallery-frame-wall' });
  assert.equal(created.status, 201);
  assert.equal(created.body.data.portfolio.templateId, 'gallery-frame-wall');
  await alice.delete(`/portfolios/${created.body.data.portfolio.id}`);

  // Yearly renews for twelve months.
  const yearly = await alice.post('/subscription/checkout', { interval: 'yearly' });
  assert.equal(yearly.status, 200);
  const storedYearly = await User.findOne({ email: aliceEmail });
  const months = (storedYearly.premiumUntil.getTime() - Date.now()) / (86_400_000 * 30.4);
  assert.ok(months > 11.5 && months <= 12.5, `one year of access was granted (got ${months.toFixed(1)} months)`);

  // The gallery/plan state survives a fresh sign-in (persisted, not in-memory).
  const fresh = createClient();
  const login = await fresh.post('/auth/login', { email: aliceEmail, password: 'Passw0rd123' });
  assert.equal(login.status, 200);
  assert.equal(login.body.data.subscription.isPremium, true);
  assert.equal((await fresh.get('/auth/me')).body.data.subscription.isPremium, true);

  await User.updateOne(
    { email: aliceEmail },
    { $set: { plan: 'free', premiumUntil: null, premiumSince: null, premiumSource: 'none' } }
  );
  assert.equal((await alice.get('/auth/me')).body.data.subscription.isPremium, false);
});

await test('the billing webhook is disabled until a provider is configured', async () => {
  const res = await fetch(`${BASE}/subscription/webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: aliceEmail, plan: 'premium' }),
  });
  assert.equal(res.status, 501);
  const body = await res.json();
  assert.equal(body.error.code, 'NOT_IMPLEMENTED');
});

await test('a server-side plan change unlocks premium templates for the same session', async () => {
  const { User } = await import('../src/models/User.js');
  await User.updateOne({ email: aliceEmail }, { $set: { plan: 'premium', premiumSince: new Date(), premiumSource: 'grant' } });

  try {
    // No re-login and no new cookie: the same session sees the new entitlement.
    const status = await alice.get('/auth/me');
    assert.equal(status.body.data.subscription.isPremium, true);
    assert.equal(status.body.data.subscription.plan, 'premium');

    const created = await alice.post('/portfolios', { title: 'Premium design', templateId: 'bento-bubble-blocks' });
    assert.equal(created.status, 201);
    assert.equal(created.body.data.portfolio.templateId, 'bento-bubble-blocks');
    assert.equal(created.body.data.portfolio.theme.accent, '#7c3aed');

    const switched = await alice.put(`/portfolios/${created.body.data.portfolio.id}`, { templateId: 'showcase-premiere' });
    assert.equal(switched.status, 200);
    assert.equal(switched.body.data.portfolio.templateId, 'showcase-premiere');

    await alice.delete(`/portfolios/${created.body.data.portfolio.id}`);
  } finally {
    await User.updateOne(
      { email: aliceEmail },
      { $set: { plan: 'free', premiumUntil: null, premiumSince: null, premiumSource: 'none' } }
    );
  }

  const revoked = await alice.post('/portfolios', { title: 'After downgrade', templateId: 'bento-bubble-blocks' });
  assert.equal(revoked.status, 403);
  assert.equal(revoked.body.error.code, 'PREMIUM_REQUIRED');
});

await test('invalid portfolio ids and empty bodies return 400', async () => {
  assert.equal((await alice.get('/portfolios/not-an-id')).status, 400);
  assert.equal((await alice.put(`/portfolios/${alicePortfolioId}`, {})).status, 400);
});

/* ------------------------------------------------------------------ */
/* Ownership                                                           */
/* ------------------------------------------------------------------ */
suite('Ownership authorisation');

await test('a second user cannot read, update, duplicate, publish or delete another user\'s portfolio', async () => {
  await bob.post('/auth/register', { name: 'Bob Other', email: bobEmail, password: 'Passw0rd123' });

  assert.equal((await bob.get(`/portfolios/${alicePortfolioId}`)).status, 404);
  assert.equal((await bob.put(`/portfolios/${alicePortfolioId}`, { title: 'hijacked' })).status, 404);
  assert.equal((await bob.post(`/portfolios/${alicePortfolioId}/duplicate`)).status, 404);
  assert.equal((await bob.patch(`/portfolios/${alicePortfolioId}/publish`, { published: true })).status, 404);
  assert.equal((await bob.delete(`/portfolios/${alicePortfolioId}`)).status, 404);
  assert.equal((await bob.post(`/portfolios/${alicePortfolioId}/analyze`, {})).status, 404);

  const aliceList = await alice.get('/portfolios');
  assert.equal(aliceList.body.data.portfolios[0].title, 'Internship portfolio');
});

/* ------------------------------------------------------------------ */
/* Publishing                                                          */
/* ------------------------------------------------------------------ */
suite('Publishing and the public route');

await test('publishing an incomplete portfolio is refused with a useful message', async () => {
  const empty = await bob.post('/portfolios', {});
  assert.equal(empty.status, 201);
  const res = await bob.patch(`/portfolios/${empty.body.data.portfolio.id}/publish`, { published: true });
  assert.equal(res.status, 400);
  assert.match(res.body.error.message, /Before publishing/i);
  await bob.delete(`/portfolios/${empty.body.data.portfolio.id}`);
});

await test('publish sets status, timestamp and a URL-safe slug', async () => {
  const res = await alice.patch(`/portfolios/${alicePortfolioId}/publish`, { published: true });
  assert.equal(res.status, 200);
  aliceSlug = res.body.data.portfolio.slug;
  assert.match(aliceSlug, /^[a-z0-9-]{3,72}$/);
  assert.equal(res.body.data.portfolio.published, true);
  assert.ok(res.body.data.portfolio.publishedAt);
});

await test('the published portfolio is readable through the public endpoint', async () => {
  const res = await createClient().get(`/public/${aliceSlug}`);
  assert.equal(res.status, 200);
  const portfolio = res.body.data.portfolio;
  assert.equal(portfolio.profile.fullName, 'Test Student');
  assert.equal(portfolio.templateId, 'developer');
  assert.equal(portfolio.publicUrlPath, `/p/${aliceSlug}`);
  assert.ok(!('userId' in portfolio), 'user reference must not be public');
  assert.ok(!('analysis' in portfolio), 'analysis must not be public');
});

await test('unpublishing removes public access immediately', async () => {
  const off = await alice.patch(`/portfolios/${alicePortfolioId}/publish`, { published: false });
  assert.equal(off.status, 200);
  assert.equal((await createClient().get(`/public/${aliceSlug}`)).status, 404);
  await alice.patch(`/portfolios/${alicePortfolioId}/publish`, { published: true });
  assert.equal((await createClient().get(`/public/${aliceSlug}`)).status, 200);
});

await test('slugs stay unique across portfolios', async () => {
  const second = await bob.post('/portfolios', {});
  assert.equal(second.status, 201);
  await bob.put(`/portfolios/${second.body.data.portfolio.id}`, samplePortfolio);
  const res = await bob.patch(`/portfolios/${second.body.data.portfolio.id}/publish`, { published: true });
  assert.equal(res.status, 200);
  assert.notEqual(res.body.data.portfolio.slug, aliceSlug);
  await bob.delete(`/portfolios/${second.body.data.portfolio.id}`);
});

await test('guessing a draft slug does not work', async () => {
  const draft = await bob.post('/portfolios', {});
  assert.equal(draft.status, 201);
  const res = await createClient().get(`/public/${draft.body.data.portfolio.slug}`);
  assert.equal(res.status, 404);
  await bob.delete(`/portfolios/${draft.body.data.portfolio.id}`);
});

/* ------------------------------------------------------------------ */
/* AI generation (Gemini stub)                                         */
/* ------------------------------------------------------------------ */
suite('AI generation against a stub Gemini service');

await test('POST /ai/generate returns validated text', async () => {
  geminiStub.mode = 'ok';
  const res = await alice.post('/ai/generate', {
    kind: 'bio',
    input: { fullName: 'Test Student', title: 'BCA Student', skills: ['Node.js'] },
  });
  assert.equal(res.status, 200);
  assert.ok(res.body.data.result.text.length > 20);
  assert.equal(res.body.data.source, 'ai');
  assert.ok(res.body.data.usage.used >= 1);
});

await test('structured skill output is validated', async () => {
  geminiStub.mode = 'skills';
  const res = await alice.post('/ai/generate', { kind: 'skills', input: { skills: ['node', 'express'] } });
  assert.equal(res.status, 200);
  assert.ok(Array.isArray(res.body.data.result.technical));
  assert.ok(res.body.data.result.technical.includes('Node.js'));
});

await test('generation without facts is refused before calling the provider', async () => {
  const res = await alice.post('/ai/generate', { kind: 'bio', input: {} });
  assert.equal(res.status, 502);
  assert.match(res.body.error.message, /Add a few details/i);
});

await test('quota exhaustion surfaces a clear 429 with retry information', async () => {
  geminiStub.mode = 'quota';
  const res = await alice.post('/ai/generate', { kind: 'bio', input: { title: 'Developer', skills: ['Node.js'] } });
  assert.equal(res.status, 429);
  assert.equal(res.body.error.code, 'QUOTA');
  assert.match(res.body.error.message, /quota/i);
  assert.ok(!/AIza|key=/i.test(res.body.error.message), 'the API key must never appear in an error');
  assert.equal(res.body.error.retryAfterSeconds, 37);
});

await test('an unusable provider response becomes a labelled 502, not a crash', async () => {
  geminiStub.mode = 'empty';
  const res = await alice.post('/ai/generate', { kind: 'bio', input: { title: 'Developer', skills: ['Node.js'] } });
  assert.equal(res.status, 502);
  assert.equal(res.body.error.code, 'BAD_RESPONSE');
});

await test('POST /ai/improve rewrites supplied text and keeps the original', async () => {
  geminiStub.mode = 'ok';
  const res = await alice.post('/ai/improve', {
    kind: 'project',
    text: 'A library api.',
    context: { technologies: ['Node.js'] },
  });
  assert.equal(res.status, 200);
  assert.ok(res.body.data.result.original.includes('library'));
  assert.ok(res.body.data.result.text.length > 10);
});

/* ------------------------------------------------------------------ */
/* Analysis                                                            */
/* ------------------------------------------------------------------ */
suite('Portfolio analysis');

await test('rule-based analysis runs and stores a documented rubric score', async () => {
  geminiStub.mode = 'quota'; // force the app to fall back to rules
  const res = await alice.post(`/portfolios/${alicePortfolioId}/analyze`, { force: true });
  assert.equal(res.status, 200);
  const analysis = res.body.data.analysis;
  assert.equal(analysis.source, 'rule');
  assert.ok(analysis.score >= 0 && analysis.score <= 100);
  assert.equal(analysis.categories.length, 7);
  assert.equal(
    analysis.categories.reduce((sum, category) => sum + category.max, 0),
    100,
    'rubric must total 100 points'
  );
  assert.ok(analysis.issues.length > 0);
  assert.ok(analysis.recommendations.length > 0);
  assert.match(analysis.aiNotice, /rule-based/i);
});

await test('a second run returns the cached result for unchanged content', async () => {
  const res = await alice.post(`/portfolios/${alicePortfolioId}/analyze`, {});
  assert.equal(res.status, 200);
  assert.equal(res.body.data.cached, true);
});

await test('editing content marks the stored analysis as stale', async () => {
  await alice.put(`/portfolios/${alicePortfolioId}`, { ...samplePortfolio, projects: [] });
  const res = await alice.post(`/portfolios/${alicePortfolioId}/analyze`, {});
  assert.equal(res.body.data.cached, false);
  assert.ok(res.body.data.analysis.score < 100);
  assert.ok(
    res.body.data.analysis.issues.some((issue) => issue.id === 'no-projects'),
    'removing all projects should be flagged'
  );
  await alice.put(`/portfolios/${alicePortfolioId}`, samplePortfolio);
});

await test('Free accounts receive basic rule-based analysis while Premium receives AI hybrid + readiness diagnostics', async () => {
  geminiStub.mode = 'analysis';
  const freeRes = await alice.post(`/portfolios/${alicePortfolioId}/analyze`, { force: true, useAi: true });
  assert.equal(freeRes.status, 200);
  assert.equal(freeRes.body.data.analysis.source, 'rule');
  assert.equal(freeRes.body.data.analysis.tier, 'basic');
  assert.equal(freeRes.body.data.aiUsed, false);

  const { User } = await import('../src/models/User.js');
  await User.updateOne({ email: aliceEmail }, { $set: { plan: 'premium', premiumSince: new Date(), premiumSource: 'grant' } });
  try {
    const res = await alice.post(`/portfolios/${alicePortfolioId}/analyze`, { force: true });
    assert.equal(res.status, 200);
    const analysis = res.body.data.analysis;
    assert.equal(analysis.source, 'hybrid');
    assert.equal(analysis.tier, 'advanced');
    assert.ok(analysis.advancedInsights, 'Premium analysis includes advancedInsights');
    assert.ok(typeof analysis.advancedInsights.readinessLabel === 'string');
    assert.ok(typeof analysis.advancedInsights.readinessScore === 'number');
    assert.ok(analysis.issues.some((issue) => issue.fromAi), 'AI issues should be labelled');
    assert.ok(res.body.data.aiUsed);
  } finally {
    await User.updateOne(
      { email: aliceEmail },
      { $set: { plan: 'free', premiumUntil: null, premiumSince: null, premiumSource: 'none' } }
    );
  }
});

await test('malformed AI analysis on Premium falls back cleanly without breaking the response', async () => {
  const { User } = await import('../src/models/User.js');
  await User.updateOne({ email: aliceEmail }, { $set: { plan: 'premium', premiumSince: new Date(), premiumSource: 'grant' } });
  try {
    geminiStub.mode = 'analysis-malformed';
    const res = await alice.post(`/portfolios/${alicePortfolioId}/analyze`, { force: true, useAi: true });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.analysis.source, 'rule');
    assert.ok(res.body.data.notice);
  } finally {
    await User.updateOne(
      { email: aliceEmail },
      { $set: { plan: 'free', premiumUntil: null, premiumSince: null, premiumSource: 'none' } }
    );
  }
});

await test('analysis can be forced to skip AI entirely', async () => {
  geminiStub.mode = 'ok';
  const res = await alice.post(`/portfolios/${alicePortfolioId}/analyze`, { force: true, useAi: false });
  assert.equal(res.status, 200);
  assert.equal(res.body.data.analysis.source, 'rule');
});

await test('GET /ai/status reports configuration and remaining allowance', async () => {
  const res = await alice.get('/ai/status');
  assert.equal(res.status, 200);
  assert.equal(res.body.data.configured, true);
  assert.ok(res.body.data.usage.limit > 0);
  assert.ok(res.body.data.usage.remaining < res.body.data.usage.limit);
});

/* ------------------------------------------------------------------ */
/* Account settings                                                    */
/* ------------------------------------------------------------------ */
suite('Account settings');

await test('name can be updated', async () => {
  const res = await alice.patch('/auth/account', { name: 'Alice Updated', headline: 'BCA final year' });
  assert.equal(res.status, 200);
  assert.equal(res.body.data.user.name, 'Alice Updated');
});

await test('password change requires the current password and signs out other devices', async () => {
  const otherDevice = createClient();
  await otherDevice.post('/auth/login', { email: aliceEmail, password: 'Passw0rd123' });
  assert.equal((await otherDevice.get('/auth/me')).status, 200);

  const wrong = await alice.patch('/auth/account', { currentPassword: 'nope', newPassword: 'NewPassw0rd1' });
  assert.equal(wrong.status, 400);

  const ok = await alice.patch('/auth/account', { currentPassword: 'Passw0rd123', newPassword: 'NewPassw0rd1' });
  assert.equal(ok.status, 200);

  // The other device's session is invalidated, the current one is re-issued.
  assert.equal((await otherDevice.get('/auth/me')).status, 401);
  assert.equal((await alice.get('/auth/me')).status, 200);
  assert.equal((await createClient().post('/auth/login', { email: aliceEmail, password: 'Passw0rd123' })).status, 401);
  assert.equal((await createClient().post('/auth/login', { email: aliceEmail, password: 'NewPassw0rd1' })).status, 200);
});

await test('account deletion removes the user and their portfolios', async () => {
  const doomed = createClient();
  const email = uniqueEmail('delete-me');
  await doomed.post('/auth/register', { name: 'Delete Me', email, password: 'Passw0rd123' });
  const created = await doomed.post('/portfolios', {});
  const id = created.body.data.portfolio.id;

  const wrong = await doomed.delete('/auth/account', { password: 'not-it' });
  assert.equal(wrong.status, 400);

  const ok = await doomed.delete('/auth/account', { password: 'Passw0rd123' });
  assert.equal(ok.status, 200);
  assert.equal((await doomed.get('/auth/me')).status, 401);
  assert.equal((await alice.get(`/portfolios/${id}`)).status, 404);
});

/* ------------------------------------------------------------------ */
/* Template registry (six design systems)                              */
/* ------------------------------------------------------------------ */
suite('Template registry');

// Upgrade alice via dev checkout so multi-portfolio registry & blog tests can create multiple portfolios cleanly
await alice.post('/subscription/checkout', { interval: 'monthly' });

await test('all six template ids are accepted and normalised on create', async () => {
  const ids = ['developer', 'dark', 'designer', 'student', 'freelancer', 'executive'];
  for (const templateId of ids) {
    const created = await alice.post('/portfolios', { templateId, title: `Template ${templateId}` });
    assert.equal(created.status, 201, `create failed for ${templateId}`);
    assert.equal(created.body.data.portfolio.templateId, templateId);
  }
});

await test('legacy template aliases map to canonical ids', async () => {
  const pairs = {
    'neon-terminal': 'dark',
    'obsidian-pro': 'dark',
    'minimal': 'student',
    'minimal-professional': 'student',
    'editorial': 'designer',
    'aurora-gradient': 'designer',
    'swiss-minimal': 'executive',
    'executive-elite': 'executive',
    'developer-portfolio': 'developer',
    'modern-freelancer': 'freelancer',
  };
  for (const [legacy, canonical] of Object.entries(pairs)) {
    const created = await alice.post('/portfolios', { templateId: legacy, title: `Alias ${legacy}` });
    assert.equal(created.status, 201);
    assert.equal(created.body.data.portfolio.templateId, canonical, `${legacy} should map to ${canonical}`);
  }
});

await test('an unknown template id falls back instead of erroring', async () => {
  const created = await alice.post('/portfolios', { templateId: 'not-a-template', title: 'Unknown template' });
  assert.equal(created.status, 201);
  assert.equal(created.body.data.portfolio.templateId, 'developer');
});

/* ------------------------------------------------------------------ */
/* Blog posts                                                          */
/* ------------------------------------------------------------------ */
suite('Blog posts');

const blogPortfolioCreate = await alice.post('/portfolios', { title: 'Blog host portfolio', templateId: 'designer' });
const blogPortfolioId = blogPortfolioCreate.body.data.portfolio.id;
const blogPortfolio = await alice.put(`/portfolios/${blogPortfolioId}`, {
  profile: {
    fullName: 'Blog Author',
    title: 'Backend Developer',
    summary: 'Backend developer writing about API design and testing.',
    contactEmail: 'author@example.com',
  },
  skills: [{ name: 'Node.js', category: 'technical' }],
  blog: { enabled: true, title: 'Notes', intro: 'Short posts about building things.' },
});
let blogPostId = null;
let blogPostSlug = null;

await test('a draft post can be created for an owned portfolio', async () => {
  const created = await alice.post('/blog', {
    portfolioId: blogPortfolioId,
    title: 'How I tested my API',
    excerpt: 'Notes on integration testing an Express API.',
    content: '## Why test\n\nIntegration tests catch wiring bugs.',
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.data.post.published, false);
  assert.match(created.body.data.post.slug, /how-i-tested-my-api/);
  blogPostId = created.body.data.post.id;
  blogPostSlug = created.body.data.post.slug;
});

await test('blog posts are scoped to their owner', async () => {
  assert.equal((await bob.get(`/blog/${blogPostId}`)).status, 404);
  assert.equal((await bob.put(`/blog/${blogPostId}`, { title: 'Hijacked' })).status, 404);
  assert.equal((await bob.delete(`/blog/${blogPostId}`)).status, 404);
  const bobList = await bob.get('/blog');
  assert.equal(bobList.body.data.posts.length, 0);
});

await test('a post cannot be attached to another users portfolio', async () => {
  const attempt = await bob.post('/blog', { portfolioId: blogPortfolioId, title: 'Not mine' });
  assert.equal(attempt.status, 404);
});

await test('titles are required and slugs stay unique', async () => {
  const missing = await alice.post('/blog', { portfolioId: blogPortfolioId, title: '' });
  assert.equal(missing.status, 400);

  const duplicate = await alice.post('/blog', {
    portfolioId: blogPortfolioId,
    title: 'How I tested my API',
  });
  assert.equal(duplicate.status, 201);
  assert.notEqual(duplicate.body.data.post.slug, blogPostSlug);
});

await test('published posts appear on the public blog only when the portfolio is published', async () => {
  const publish = await alice.patch(`/blog/${blogPostId}/publish`, { published: true });
  assert.equal(publish.status, 200);
  assert.equal(publish.body.data.post.published, true);

  const slug = blogPortfolio.body.data.portfolio.slug;
  const unpublished = await fetch(`${BASE}/public/${slug}/blog`);
  assert.equal(unpublished.status, 404);

  const publishPortfolio = await alice.patch(`/portfolios/${blogPortfolioId}/publish`, { published: true });
  assert.equal(publishPortfolio.status, 200, JSON.stringify(publishPortfolio.body));

  const list = await fetch(`${BASE}/public/${slug}/blog`);
  assert.equal(list.status, 200);
  const listBody = await list.json();
  assert.equal(listBody.data.posts.length, 1);
  assert.equal(listBody.data.posts[0].slug, blogPostSlug);
});

await test('a public post is readable by its slug and 404s when unpublished', async () => {
  const slug = blogPortfolio.body.data.portfolio.slug;
  const post = await fetch(`${BASE}/public/${slug}/blog/${blogPostSlug}`);
  assert.equal(post.status, 200);
  const body = await post.json();
  assert.equal(body.data.post.title, 'How I tested my API');

  await alice.patch(`/blog/${blogPostId}/publish`, { published: false });
  const hidden = await fetch(`${BASE}/public/${slug}/blog/${blogPostSlug}`);
  assert.equal(hidden.status, 404);
  await alice.patch(`/blog/${blogPostId}/publish`, { published: true });
});

await test('deleting a post removes it from the public blog', async () => {
  const created = await alice.post('/blog', { portfolioId: blogPortfolioId, title: 'Temporary post' });
  const id = created.body.data.post.id;
  const removed = await alice.delete(`/blog/${id}`);
  assert.equal(removed.status, 200);
  assert.equal((await alice.get(`/blog/${id}`)).status, 404);
});

/* ------------------------------------------------------------------ */
/* Website analyser                                                    */
/* ------------------------------------------------------------------ */
suite('Website analyser');

const GOOD_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Aditi Sharma — Backend Developer</title>
    <meta name="description" content="Backend developer building tested Node.js and Express APIs, with project write-ups and contact details." />
    <link rel="canonical" href="https://example.com/" />
    <meta property="og:title" content="Aditi Sharma" />
    <meta property="og:description" content="Backend developer portfolio." />
    <meta property="og:image" content="https://example.com/og.png" />
  </head>
  <body>
    <header><nav aria-label="Main"><a href="#about">About</a></nav></header>
    <main>
      <h1>Aditi Sharma</h1>
      <section id="about"><h2>About</h2><p>Backend developer with two years of experience building REST APIs.</p></section>
      <section><h2>Projects</h2>
        <article><h3>Campus events API</h3><p>A registration API with JWT authentication and CSV export.</p></article>
      </section>
      <img src="/me.png" alt="Portrait of Aditi Sharma" />
      <a href="#contact">Contact me</a>
    </main>
    <footer><p>Email: aditi@example.com</p></footer>
  </body>
</html>`;

await test('uploaded HTML is scored across all six categories', async () => {
  const scan = await alice.post('/analyze/html', { html: GOOD_HTML, filename: 'portfolio.html' });
  assert.equal(scan.status, 200);
  const analysis = scan.body.data.analysis;
  assert.equal(typeof analysis.score, 'number');
  assert.ok(analysis.score > 0 && analysis.score <= 100);
  assert.equal(analysis.categories.length, 6);
  assert.deepEqual(
    analysis.categories.map((category) => category.id),
    ['seo', 'accessibility', 'performance', 'responsive', 'code', 'design']
  );
  analysis.categories.forEach((category) => {
    assert.ok(category.score >= 0 && category.score <= category.max, `${category.id} within its maximum`);
  });
  assert.ok(analysis.notes.length > 0, 'scan limitations are disclosed');
  assert.equal(analysis.stats.images, 1);
});

await test('a weak page scores lower and reports concrete findings', async () => {
  const weak = '<html><body><div><h1>Hi</h1><img src="a.png"><a href="#">click here</a></div></body></html>';
  const scan = await alice.post('/analyze/html', { html: weak });
  assert.equal(scan.status, 200);
  const analysis = scan.body.data.analysis;
  assert.ok(analysis.score < 70, `expected a low score, got ${analysis.score}`);
  assert.ok(analysis.issues.length > 0);
  analysis.issues.forEach((issue) => {
    assert.ok(['high', 'medium', 'low'].includes(issue.severity));
    assert.ok(issue.message && issue.recommendation);
  });
});

await test('only requested categories are scored, and empty files are rejected', async () => {
  const focused = await alice.post('/analyze/html', { html: GOOD_HTML, categories: ['seo'] });
  assert.equal(focused.status, 200);
  assert.equal(focused.body.data.analysis.categories.length, 1);

  const empty = await alice.post('/analyze/html', { html: '' });
  assert.equal(empty.status, 400);
});

await test('internal and loopback scan targets are refused', async () => {
  for (const url of ['http://127.0.0.1:3000/', 'http://localhost:5000/', 'http://169.254.169.254/latest/meta-data/', 'file:///etc/passwd']) {
    const blocked = await alice.post('/analyze/url', { url });
    assert.ok(blocked.status >= 400 && blocked.status < 500, `${url} should be rejected, got ${blocked.status}`);
  }
});

/* ------------------------------------------------------------------ */
/* Image uploads                                                       */
/* ------------------------------------------------------------------ */
suite('Image uploads');

// Smallest valid 1x1 PNG, used as the upload payload.
const PNG_1PX =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

await test('a signed-in user can upload a PNG and read it back', async () => {
  const created = await alice.post('/uploads', { dataUrl: `data:image/png;base64,${PNG_1PX}` });
  assert.equal(created.status, 201);
  assert.equal(created.body.data.upload.mimeType, 'image/png');
  assert.match(created.body.data.url, /^http:\/\/\S+\/api\/uploads\/[a-f0-9]{24}$/i);
  assert.ok(!('data' in created.body.data.upload), 'image bytes must not be returned in the metadata');

  // The stored URL is accepted by the portfolio validator when saved as the photo.
  const saved = await alice.put(`/portfolios/${alicePortfolioId}`, { profile: { photoUrl: created.body.data.url } });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.data.portfolio.profile.photoUrl, created.body.data.url);

  const image = await fetch(created.body.data.url);
  assert.equal(image.status, 200);
  assert.equal(image.headers.get('content-type'), 'image/png');
  assert.ok((await image.arrayBuffer()).byteLength > 50);

  // Anonymous visitors can read the image because public portfolios use it.
  const anon = await createClient().get(created.body.data.path.replace('/api', ''));
  assert.equal(anon.status, 200);
});

await test('uploads require a session', async () => {
  const response = await createClient().post('/uploads', { dataUrl: `data:image/png;base64,${PNG_1PX}` });
  assert.equal(response.status, 401);
});

await test('non-image payloads and oversized uploads are rejected', async () => {
  const notImage = await alice.post('/uploads', { dataUrl: 'data:text/plain;base64,aGVsbG8=' });
  assert.equal(notImage.status, 400);

  const wrongType = await alice.post('/uploads', { dataUrl: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' });
  assert.equal(wrongType.status, 400);

  // Correct MIME label but text bytes: the signature check refuses it.
  const fakePng = await alice.post('/uploads', { dataUrl: `data:image/png;base64,${Buffer.from('not a real png').toString('base64')}` });
  assert.equal(fakePng.status, 400);

  const huge = Buffer.alloc(520 * 1024, 7);
  huge.write('\x89PNG', 0, 'latin1');
  const tooBig = await alice.post('/uploads', { dataUrl: `data:image/png;base64,${huge.toString('base64')}` });
  assert.ok(tooBig.status === 400 || tooBig.status === 413, `oversized upload should be rejected, got ${tooBig.status}`);
});

/* ------------------------------------------------------------------ */
/* AI chat builder                                                     */
/* ------------------------------------------------------------------ */
suite('AI chat builder');

await test('the builder returns validated structured content from supplied facts', async () => {
  geminiStub.mode = 'builder';
  try {
    const response = await alice.post('/ai/builder', {
      facts: {
        fullName: 'Test Student',
        role: 'Backend developer',
        about: 'I build small, tested REST APIs.',
        skills: ['Node.js', 'Express'],
        projects: [{ name: 'Campus events portal', description: 'A registration portal.' }],
      },
    });
    assert.equal(response.status, 200);
    assert.equal(typeof response.body.data.result.summary, 'string');
    assert.ok(response.body.data.result.skills.length >= 1);
    assert.equal(response.body.data.result.projects.length, 1);
    assert.equal(response.body.data.source, 'ai');
  } finally {
    geminiStub.mode = 'ok';
  }
});

await test('the builder requires authentication and some facts', async () => {
  const anonymous = await fetch(`${BASE}/ai/builder`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ facts: { fullName: 'Nobody' } }),
  });
  assert.equal(anonymous.status, 401);

  const empty = await alice.post('/ai/builder', { facts: {} });
  assert.equal(empty.status, 400);
});

/* ------------------------------------------------------------------ */
/* AI not configured (production safety)                               */
/* ------------------------------------------------------------------ */
suite('AI unavailable fallback');

await test('without GEMINI_API_KEY the API reports 503 and analysis still works', async () => {
  const { env } = await import('../src/config/env.js');
  const original = env.gemini.apiKey;
  env.gemini.apiKey = '';
  try {
    const generate = await alice.post('/ai/generate', { kind: 'bio', input: { skills: ['Node.js'] } });
    assert.equal(generate.status, 503);
    assert.equal(generate.body.error.code, 'NOT_CONFIGURED');
    assert.equal(generate.body.error.aiAvailable, false);

    const analyze = await alice.post(`/portfolios/${alicePortfolioId}/analyze`, { force: true });
    assert.equal(analyze.status, 200);
    assert.equal(analyze.body.data.analysis.source, 'rule');
    assert.match(analyze.body.data.notice, /not configured/i);

    const health = await alice.get('/health');
    assert.equal(health.body.data.ai, 'not_configured');
  } finally {
    env.gemini.apiKey = original;
  }
});

/* ------------------------------------------------------------------ */
/* Phase 5–11 Comprehensive Suites:                                    */
/*   - Advanced Customization & AI Tone Restrictions                   */
/*   - Razorpay HMAC Verification, Consent, Idempotency & Webhooks     */
/*   - Subscription Cancellation & Expiration Preservation             */
/*   - AI Project Builder (Premium-Only + Add to Portfolio)            */
/*   - Multi-page A4 Selectable-Text PDF Generation                    */
/* ------------------------------------------------------------------ */
suite('Free vs Premium customization & AI tone restrictions');

const freeClient = createClient();
const freeEmail = uniqueEmail('free-tier');
await freeClient.post('/auth/register', { name: 'Free Builder', email: freeEmail, password: 'Passw0rd123' });
const freePortfolioCreate = await freeClient.post('/portfolios', { title: 'Free Portfolio', templateId: 'developer' });
const freePortfolioId = freePortfolioCreate.body.data.portfolio.id;
await freeClient.put(`/portfolios/${freePortfolioId}`, samplePortfolio);
const freePublish = await freeClient.patch(`/portfolios/${freePortfolioId}/publish`, { published: true });
const freeSlug = freePublish.body.data.portfolio.slug;

await test('Free user can customize accent colour and toggle section visibility, but compact density and custom section order require Premium', async () => {
  // Allowed on Free: accent colour + hiding a section without changing order
  const okUpdate = await freeClient.put(`/portfolios/${freePortfolioId}`, {
    theme: { accent: '#6d28d9', font: 'sans', density: 'comfortable' },
    visibleSections: samplePortfolio.visibleSections.map((s) =>
      s.id === 'education' ? { ...s, visible: false } : s
    ),
  });
  assert.equal(okUpdate.status, 200);

  // Blocked on Free: compact density
  const compactBlocked = await freeClient.put(`/portfolios/${freePortfolioId}`, {
    theme: { accent: '#6d28d9', font: 'sans', density: 'compact' },
  });
  assert.equal(compactBlocked.status, 403);
  assert.equal(compactBlocked.body.error.code, 'PREMIUM_REQUIRED');

  // Blocked on Free: reordering sections
  const reordered = [...samplePortfolio.visibleSections];
  [reordered[0], reordered[2]] = [{ ...reordered[2], order: 0 }, { ...reordered[0], order: 2 }];
  const orderBlocked = await freeClient.put(`/portfolios/${freePortfolioId}`, {
    visibleSections: reordered,
  });
  assert.equal(orderBlocked.status, 403);
  assert.equal(orderBlocked.body.error.code, 'PREMIUM_REQUIRED');
});

await test('Free user is blocked from executive/storytelling AI tones while Premium user can use them', async () => {
  geminiStub.mode = 'ok';
  const blockedTone = await freeClient.post('/ai/generate', {
    kind: 'summary',
    tone: 'executive',
    input: { fullName: 'Free Builder', title: 'Developer', skills: ['React'] },
  });
  assert.equal(blockedTone.status, 403);
  assert.equal(blockedTone.body.error.code, 'PREMIUM_REQUIRED');

  const allowedPremiumTone = await alice.post('/ai/generate', {
    kind: 'summary',
    tone: 'executive',
    input: { fullName: 'Alice Updated', title: 'Developer', skills: ['Node.js'] },
  });
  assert.equal(allowedPremiumTone.status, 200);
});

suite('Razorpay HMAC verification, consent, idempotency, webhooks & cancellation');

await test('₹9 Introductory Offer requires explicit upfront consent', async () => {
  const noConsent = await freeClient.post('/subscription/checkout', {
    interval: 'intro',
    consentAccepted: false,
  });
  assert.equal(noConsent.status, 400);
  assert.equal(noConsent.body.error.code, 'INTRO_CONSENT_REQUIRED');
});

await test('Razorpay HMAC signature verification rejects forged signatures, activates Premium on valid HMAC, and prevents duplicate crediting', async () => {
  const { Payment } = await import('../src/models/Payment.js');
  const { User } = await import('../src/models/User.js');
  const { env } = await import('../src/config/env.js');

  const payer = createClient();
  const payerEmail = uniqueEmail('razorpay-buyer');
  await payer.post('/auth/register', { name: 'Riya Sharma', email: payerEmail, password: 'Passw0rd123' });
  const payerDoc = await User.findOne({ email: payerEmail });

  const prevKeyId = process.env.RAZORPAY_KEY_ID;
  const prevSecret = process.env.RAZORPAY_KEY_SECRET;
  const prevWebhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  process.env.RAZORPAY_KEY_ID = 'rzp_test_unitkey123';
  process.env.RAZORPAY_KEY_SECRET = 'rzp_test_super_secret_hmac_key_999';
  process.env.RAZORPAY_WEBHOOK_SECRET = 'whsec_test_razorpay_webhook_secret_888';

  try {
    // Seed a pending Razorpay order record (as created by /subscription/checkout)
    const orderId = `order_test_${Date.now()}`;
    const paymentId = `pay_test_${Date.now()}`;
    await Payment.create({
      userId: payerDoc._id,
      provider: 'razorpay',
      mode: 'order',
      interval: 'intro',
      amount: 9,
      amountPaise: 900,
      currency: 'INR',
      status: 'created',
      receipt: `rcpt_${Date.now()}`,
      razorpayOrderId: orderId,
      autoRenew: false,
      consentAccepted: true,
      consentTimestamp: new Date(),
    });

    // 1. Forged signature must be rejected with 400 INVALID_PAYMENT_SIGNATURE and NEVER grant Premium
    const forged = await payer.post('/subscription/verify', {
      razorpay_order_id: orderId,
      razorpay_payment_id: paymentId,
      razorpay_signature: 'deadbeef'.repeat(8),
      interval: 'intro',
    });
    assert.equal(forged.status, 400);
    assert.equal(forged.body.error.code, 'INVALID_PAYMENT_SIGNATURE');
    assert.equal((await payer.get('/auth/me')).body.data.subscription.isPremium, false);

    // Reset status to created to test valid verification
    await Payment.updateOne({ razorpayOrderId: orderId }, { $set: { status: 'created' } });

    // 2. Valid HMAC-SHA256 signature activates 10-day Intro Premium
    const validSignature = crypto
      .createHmac('sha256', env.razorpay.keySecret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    const verified = await payer.post('/subscription/verify', {
      razorpay_order_id: orderId,
      razorpay_payment_id: paymentId,
      razorpay_signature: validSignature,
      interval: 'intro',
    });
    assert.equal(verified.status, 200);
    assert.equal(verified.body.data.verified, true);
    assert.equal(verified.body.data.idempotent, false);
    assert.equal(verified.body.data.subscription.isPremium, true);
    assert.equal(verified.body.data.subscription.subscriptionPlan, 'intro');

    // 3. Replaying the exact same paymentId is idempotent and does NOT double-extend
    const untilBeforeReplay = verified.body.data.subscription.premiumUntil;
    const replay = await payer.post('/subscription/verify', {
      razorpay_order_id: orderId,
      razorpay_payment_id: paymentId,
      razorpay_signature: validSignature,
    });
    assert.equal(replay.status, 200);
    assert.equal(replay.body.data.idempotent, true);
    assert.equal(replay.body.data.subscription.premiumUntil, untilBeforeReplay);

    // 4. Payment history endpoint returns the verified transaction
    const history = await payer.get('/subscription/payments');
    assert.equal(history.status, 200);
    assert.equal(history.body.data.payments.length, 1);
    assert.equal(history.body.data.payments[0].status, 'verified');
    assert.equal(history.body.data.payments[0].amount, 9);

    // 5. Signed Razorpay webhook (subscription.charged) + idempotent event deduplication
    const webhookPayload = JSON.stringify({
      event: 'subscription.charged',
      payload: {
        subscription: {
          entity: {
            id: 'sub_test_98765',
            notes: { userId: payerDoc._id.toString(), interval: 'monthly' },
          },
        },
        payment: {
          entity: {
            id: `pay_webhook_${Date.now()}`,
            amount: 29900,
            currency: 'INR',
          },
        },
      },
    });
    const webhookEventId = `evt_unique_${Date.now()}_${Math.random().toString(16).slice(2, 6)}`;
    const badWebhook = await fetch(`${BASE}/subscription/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': 'invalid_sig',
        'x-razorpay-event-id': webhookEventId,
      },
      body: webhookPayload,
    });
    assert.equal(badWebhook.status, 401);

    const validWebhookSig = crypto
      .createHmac('sha256', env.razorpay.webhookSecret)
      .update(webhookPayload)
      .digest('hex');

    const okWebhook = await fetch(`${BASE}/subscription/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': validWebhookSig,
        'x-razorpay-event-id': webhookEventId,
      },
      body: webhookPayload,
    });
    assert.equal(okWebhook.status, 200);
    const okWebhookJson = await okWebhook.json();
    assert.equal(okWebhookJson.data.matchedUser, true);
    assert.equal(okWebhookJson.data.subscription.autoRenew, true);

    // Duplicate webhook delivery with same x-razorpay-event-id is ignored idempotently
    const dupWebhook = await fetch(`${BASE}/subscription/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': validWebhookSig,
        'x-razorpay-event-id': webhookEventId,
      },
      body: webhookPayload,
    });
    assert.equal(dupWebhook.status, 200);
    assert.equal((await dupWebhook.json()).data.idempotent, true);

    // 6. Cancelling subscription disables auto-renewal while preserving Premium until period end
    const cancelRes = await payer.post('/subscription/cancel', {});
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.body.data.subscription.autoRenew, false);
    assert.equal(cancelRes.body.data.subscription.status, 'cancelled');
    assert.equal(cancelRes.body.data.subscription.isPremium, true, 'still active through paid period');
  } finally {
    if (prevKeyId === undefined) delete process.env.RAZORPAY_KEY_ID;
    else process.env.RAZORPAY_KEY_ID = prevKeyId;
    if (prevSecret === undefined) delete process.env.RAZORPAY_KEY_SECRET;
    else process.env.RAZORPAY_KEY_SECRET = prevSecret;
    if (prevWebhookSecret === undefined) delete process.env.RAZORPAY_WEBHOOK_SECRET;
    else process.env.RAZORPAY_WEBHOOK_SECRET = prevWebhookSecret;
  }
});

suite('AI Project Builder (Premium-only + Portfolio integration + Expiry preservation)');

let generatedProjectId = null;

await test('Free user is blocked from generating or saving in AI Project Builder with 403 PREMIUM_REQUIRED', async () => {
  const gen = await freeClient.post('/ai-projects/generate', {
    idea: 'Campus Attendance Tracker',
    category: 'Full-Stack Web App',
    technologies: ['React', 'Node.js'],
  });
  assert.equal(gen.status, 403);
  assert.equal(gen.body.error.code, 'PREMIUM_REQUIRED');

  const list = await freeClient.get('/ai-projects');
  assert.equal(list.status, 200);
  assert.equal(list.body.data.readOnly, true);
});

await test('Premium user can generate, edit, list, and add an AI Project directly into a portfolio', async () => {
  geminiStub.mode = 'project-builder';
  try {
    const gen = await alice.post('/ai-projects/generate', {
      idea: 'Realtime Incident Status Hub',
      description: 'Self-hosted status page and webhook notifier.',
      category: 'DevOps & Cloud',
      technologies: ['React', 'Node.js', 'Express', 'MongoDB'],
      save: true,
    });
    assert.equal(gen.status, 201);
    assert.equal(gen.body.data.source, 'ai');
    const project = gen.body.data.project;
    generatedProjectId = project.id;
    assert.equal(project.title, 'Realtime Incident Status Hub');
    assert.ok(project.features.length >= 2);
    assert.ok(project.documentation.includes('# Realtime Incident Status Hub'));

    // Edit title, GitHub URL, live URL & features
    const updated = await alice.put(`/ai-projects/${generatedProjectId}`, {
      title: 'PulseStatus — Incident Hub',
      githubUrl: 'https://github.com/example/pulsestatus',
      projectUrl: 'https://status.example.com',
      features: [
        'Component health timelines',
        'Signed webhook notifications',
        'Public status badge endpoint',
      ],
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.data.project.title, 'PulseStatus — Incident Hub');

    // Add to Alice's published portfolio
    const attached = await alice.post(`/ai-projects/${generatedProjectId}/add-to-portfolio`, {
      portfolioId: alicePortfolioId,
    });
    assert.equal(attached.status, 200);
    const portfolioProjects = attached.body.data.portfolio.projects;
    const addedEntry = portfolioProjects.find((p) => p.name === 'PulseStatus — Incident Hub');
    assert.ok(addedEntry, 'AI project was added to portfolio projects array');
    assert.equal(addedEntry.githubUrl, 'https://github.com/example/pulsestatus');
    assert.equal(addedEntry.features.length, 3);

    // Public portfolio immediately reflects the added AI project
    const pub = await createClient().get(`/public/${aliceSlug}`);
    assert.equal(pub.status, 200);
    assert.ok(pub.body.data.portfolio.projects.some((p) => p.name === 'PulseStatus — Incident Hub'));
  } finally {
    geminiStub.mode = 'ok';
  }
});

await test('when a Premium subscription expires, all portfolios and saved AI projects remain preserved', async () => {
  const { User } = await import('../src/models/User.js');
  const pastDate = new Date(Date.now() - 48 * 3600 * 1000);
  await User.updateOne(
    { email: aliceEmail },
    { $set: { plan: 'premium', subscriptionStatus: 'active', premiumUntil: pastDate } }
  );

  try {
    const me = await alice.get('/auth/me');
    assert.equal(me.body.data.subscription.isPremium, false);
    assert.equal(me.body.data.subscription.status, 'expired');

    // Saved AI projects remain readable in read-only mode (not deleted!)
    const projectsRes = await alice.get('/ai-projects');
    assert.equal(projectsRes.status, 200);
    assert.equal(projectsRes.body.data.readOnly, true);
    assert.ok(projectsRes.body.data.projects.some((p) => p.id === generatedProjectId));

    // Existing portfolios remain intact and publicly readable
    const portfoliosRes = await alice.get('/portfolios');
    assert.equal(portfoliosRes.status, 200);
    assert.ok(portfoliosRes.body.data.portfolios.length >= 2);
    assert.equal((await createClient().get(`/public/${aliceSlug}`)).status, 200);
  } finally {
    await User.updateOne(
      { email: aliceEmail },
      { $set: { plan: 'premium', subscriptionStatus: 'active', premiumUntil: new Date(Date.now() + 30 * 86_400_000) } }
    );
  }
});

suite('Multi-page A4 selectable-text PDF generation');

await test('both Free and Premium users can download genuine A4 PDFs, and public published PDFs resolve while drafts 404', async () => {
  // 1. Free user owner PDF download
  const freePdfRes = await fetch(`${BASE}/portfolios/${freePortfolioId}/pdf`, {
    headers: { Cookie: freeClient.cookie },
  });
  assert.equal(freePdfRes.status, 200);
  assert.equal(freePdfRes.headers.get('content-type'), 'application/pdf');
  assert.match(freePdfRes.headers.get('content-disposition') || '', /Test_Student_Portfolio\.pdf/);
  const freePdfBytes = Buffer.from(await freePdfRes.arrayBuffer());
  assert.equal(freePdfBytes.subarray(0, 5).toString('ascii'), '%PDF-');
  assert.ok(freePdfBytes.length > 1500, `expected substantial vector PDF, got ${freePdfBytes.length} bytes`);

  // 2. Premium user owner PDF download (includes uploaded PNG avatar + added PulseStatus AI project)
  const premiumPdfRes = await fetch(`${BASE}/portfolios/${alicePortfolioId}/pdf`, {
    headers: { Cookie: alice.cookie },
  });
  assert.equal(premiumPdfRes.status, 200);
  assert.equal(premiumPdfRes.headers.get('content-type'), 'application/pdf');
  const premiumPdfBytes = Buffer.from(await premiumPdfRes.arrayBuffer());
  assert.equal(premiumPdfBytes.subarray(0, 5).toString('ascii'), '%PDF-');
  assert.ok(premiumPdfBytes.length > 2000);

  // 3. Public visitor PDF download for published portfolio
  const pubPdfRes = await fetch(`${BASE}/public/${aliceSlug}/pdf`);
  assert.equal(pubPdfRes.status, 200);
  assert.equal(pubPdfRes.headers.get('content-type'), 'application/pdf');

  // 4. Other user cannot download private owner endpoint, and unpublished draft public PDF returns 404
  const unauthorizedPdf = await fetch(`${BASE}/portfolios/${alicePortfolioId}/pdf`, {
    headers: { Cookie: bob.cookie },
  });
  assert.equal(unauthorizedPdf.status, 404);

  await freeClient.patch(`/portfolios/${freePortfolioId}/publish`, { published: false });
  const draftPubPdf = await fetch(`${BASE}/public/${freeSlug}/pdf`);
  assert.equal(draftPubPdf.status, 404);
});

await test('Portfolio PDF preserves template style, clickable links, and renders complete portfolio sections', async () => {
  const created = await alice.post('/portfolios', {
    title: 'Alice Complete Portfolio',
    templateId: 'stack-obsidian-column',
  });
  assert.equal(created.status, 201);
  const pdfPortfolioId = created.body.data.portfolio.id;

  await alice.put(`/portfolios/${pdfPortfolioId}`, {
    title: 'Alice Complete Portfolio',
    profile: {
      fullName: 'Alice Sharma',
      title: 'Full Stack Software Engineer',
      summary: 'Builds scalable cloud-native web applications with clean UX.',
      bio: 'Passionate full-stack engineer experienced with React, Node.js, and MongoDB.',
      location: 'Pune, India',
      contactEmail: 'alice@example.com',
      links: [{ label: 'LeetCode', url: 'https://leetcode.com/alicesharma' }],
    },
    skills: [
      { name: 'React', category: 'technical' },
      { name: 'Node.js', category: 'technical' },
      { name: 'Team Leadership', category: 'soft' },
    ],
    projects: [
      {
        name: 'CloudDeploy Studio',
        category: 'DevOps SaaS',
        shortDescription: 'Zero-downtime deployment dashboard.',
        description: 'Automated preview deployments, rollback pipelines, and live telemetry.',
        technologies: ['React', 'Express', 'MongoDB'],
        features: ['Instant preview URLs', 'Webhook audit trail'],
        projectUrl: 'https://clouddeploy.example.com',
        githubUrl: 'https://github.com/alice/clouddeploy',
      },
    ],
    experience: [
      {
        role: 'Software Engineering Intern',
        organization: 'TechNova Labs',
        startDate: 'Jan 2026',
        endDate: 'Jun 2026',
        responsibilities: 'Built REST APIs and interactive analytics charts.',
        achievements: 'Reduced dashboard query latency by 38%.',
      },
    ],
    education: [
      {
        institution: 'COEP Technological University',
        degree: 'B.Tech',
        field: 'Computer Engineering',
        startDate: '2022',
        endDate: '2026',
        grade: '8.9 CGPA',
        achievements: 'Dean Merit List & Coding Club Lead.',
      },
    ],
    achievements: [
      {
        title: 'AWS Certified Cloud Practitioner',
        issuer: 'Amazon Web Services',
        date: '2026',
        description: 'Validated cloud architecture, IAM security, and billing fundamentals.',
      },
    ],
    socialLinks: {
      github: 'https://github.com/alicesharma',
      linkedin: 'https://linkedin.com/in/alicesharma',
      website: 'https://alicesharma.example.com',
      twitter: '',
    },
  });

  const pdfRes = await fetch(`${BASE}/portfolios/${pdfPortfolioId}/pdf`, {
    headers: { Cookie: alice.cookie },
  });
  assert.equal(pdfRes.status, 200);
  assert.equal(pdfRes.headers.get('content-type'), 'application/pdf');
  const buf = Buffer.from(await pdfRes.arrayBuffer());
  const ascii = buf.toString('latin1');
  assert.ok(ascii.startsWith('%PDF-1.'), 'Must be a genuine PDF document, never renamed HTML/ZIP');
  assert.ok(ascii.includes('%%EOF'), 'PDF ends with valid %%EOF trailer');
  assert.ok(ascii.includes('/Subtype /Link') && ascii.includes('/URI'), 'PDF contains clickable link annotations');
  assert.ok(ascii.includes('https://github.com/alice/clouddeploy'), 'PDF embeds project GitHub URI');
  assert.ok(ascii.includes('mailto:alice@example.com'), 'PDF embeds clickable mailto contact URI');

  await alice.delete(`/portfolios/${pdfPortfolioId}`);
});

/* ------------------------------------------------------------------ */
/* Admin Panel, RBAC Security & User Data Privacy                      */
/* ------------------------------------------------------------------ */
suite('Admin RBAC, Admin Console APIs & User Data Privacy');

const { ensureConfiguredAdminBootstrap } = await import('../src/services/adminBootstrapService.js');

await test('public registration never assigns ADMIN role even if role=ADMIN is injected', async () => {
  const attacker = createClient();
  const res = await attacker.post('/auth/register', {
    name: 'Role Escalation Attempt',
    email: uniqueEmail('escalation'),
    password: 'Password1234',
    role: 'ADMIN',
  });
  // Either rejected by strict validator or created strictly as USER
  if (res.status === 201) {
    assert.equal(res.body.data.user.role, 'USER');
    const adminCheck = await attacker.get('/admin/overview');
    assert.equal(adminCheck.status, 403);
    assert.equal(adminCheck.body.error.code, 'ADMIN_REQUIRED');
  } else {
    assert.equal(res.status, 400);
  }
});

await test('unauthenticated and standard USER accounts are blocked from all /api/admin endpoints', async () => {
  const anon = createClient();
  for (const endpoint of [
    '/admin/overview',
    '/admin/users',
    '/admin/portfolios',
    '/admin/subscriptions',
    '/admin/payments',
    '/admin/templates',
    '/admin/ai-projects',
    '/admin/audit-logs',
  ]) {
    const anonRes = await anon.get(endpoint);
    assert.equal(anonRes.status, 401, `expected 401 for anonymous ${endpoint}`);

    const userRes = await bob.get(endpoint);
    assert.equal(userRes.status, 403, `expected 403 for USER on ${endpoint}`);
    assert.equal(userRes.body.error.code, 'ADMIN_REQUIRED');
  }
});

const adminEmail = uniqueEmail('platform-admin');
const adminPassword = 'StrongAdminPassword2026';
const adminClient = createClient();

await test('secure admin bootstrap refuses weak passwords and provisions ADMIN with strong env credentials', async () => {
  process.env.ADMIN_BOOTSTRAP_EMAIL = uniqueEmail('weak-admin');
  process.env.ADMIN_BOOTSTRAP_PASSWORD = 'short';
  const weakResult = await ensureConfiguredAdminBootstrap();
  assert.equal(weakResult.status, 'weak_password');

  process.env.ADMIN_BOOTSTRAP_EMAIL = adminEmail;
  process.env.ADMIN_BOOTSTRAP_PASSWORD = adminPassword;
  process.env.ADMIN_BOOTSTRAP_NAME = 'Security Administrator';
  const createdResult = await ensureConfiguredAdminBootstrap();
  assert.equal(createdResult.status, 'created');

  delete process.env.ADMIN_BOOTSTRAP_EMAIL;
  delete process.env.ADMIN_BOOTSTRAP_PASSWORD;
  delete process.env.ADMIN_BOOTSTRAP_NAME;

  const loginRes = await adminClient.post('/auth/login', {
    email: adminEmail,
    password: adminPassword,
  });
  assert.equal(loginRes.status, 200);
  assert.equal(loginRes.body.data.user.role, 'ADMIN');
});

await test('Admin Overview, Users, Subscriptions & Payments return real database metrics and redact secrets', async () => {
  const overview = await adminClient.get('/admin/overview');
  assert.equal(overview.status, 200);
  assert.ok(overview.body.data.metrics.users.total >= 3);
  assert.ok(overview.body.data.metrics.portfolios.total >= 2);
  assert.ok(Array.isArray(overview.body.data.recentAuditLogs));
  assert.ok(
    overview.body.data.recentAuditLogs.some((l) => l.action === 'ADMIN_LOGIN'),
    'ADMIN_LOGIN event recorded in audit trail'
  );

  const usersRes = await adminClient.get('/admin/users?role=ADMIN');
  assert.equal(usersRes.status, 200);
  const serialized = JSON.stringify(usersRes.body);
  assert.ok(!serialized.includes('passwordHash'), 'passwordHash never exposed');
  assert.ok(!serialized.includes('tokenVersion'), 'tokenVersion never exposed');

  const paymentsRes = await adminClient.get('/admin/payments');
  assert.equal(paymentsRes.status, 200);
  const paymentsJson = JSON.stringify(paymentsRes.body);
  assert.ok(!paymentsJson.includes('webhookSecret'));
  assert.ok(!paymentsJson.includes('keySecret'));
});

await test('Admin cannot demote or suspend their own active account, and suspending a user revokes sessions and hides public links', async () => {
  const meRes = await adminClient.get('/auth/me');
  const adminId = meRes.body.data.user.id;

  const selfDemote = await adminClient.patch(`/admin/users/${adminId}`, { role: 'USER' });
  assert.equal(selfDemote.status, 400);

  const selfSuspend = await adminClient.patch(`/admin/users/${adminId}`, { accountStatus: 'suspended' });
  assert.equal(selfSuspend.status, 400);

  // Create a normal user with a published portfolio, then suspend and verify isolation
  const tempUser = createClient();
  const tempEmail = uniqueEmail('suspend-target');
  const regRes = await tempUser.post('/auth/register', {
    name: 'Suspend Target',
    email: tempEmail,
    password: 'Password1234',
  });
  const tempUserId = regRes.body.data.user.id;

  const pCreate = await tempUser.post('/portfolios', { title: 'Target Public Site', templateId: 'developer' });
  const pId = pCreate.body.data.portfolio.id;
  await tempUser.put(`/portfolios/${pId}`, {
    profile: {
      fullName: 'Suspend Target',
      title: 'Engineer',
      summary: 'Testing public visibility on account suspension.',
      contactEmail: tempEmail,
    },
    skills: [{ name: 'Node.js', category: 'technical' }],
  });
  const pubRes = await tempUser.patch(`/portfolios/${pId}/publish`, { published: true });
  assert.equal(pubRes.status, 200);
  const pubSlug = pubRes.body.data.portfolio.slug;

  assert.equal((await createClient().get(`/public/${pubSlug}`)).status, 200);

  // Suspend user via Admin Panel API
  const suspendRes = await adminClient.patch(`/admin/users/${tempUserId}`, {
    accountStatus: 'suspended',
    suspendedReason: 'Policy test suspension',
  });
  assert.equal(suspendRes.status, 200);

  // Existing session cookie is immediately invalidated and login is blocked
  assert.equal((await tempUser.get('/auth/me')).status, 401);
  const blockedLogin = await createClient().post('/auth/login', {
    email: tempEmail,
    password: 'Password1234',
  });
  assert.equal(blockedLogin.status, 403);
  assert.equal(blockedLogin.body.error.code, 'ACCOUNT_SUSPENDED');

  // Public portfolio disappears while owner is suspended
  assert.equal((await createClient().get(`/public/${pubSlug}`)).status, 404);

  // Reactivating restores public portfolio and login
  const reactivateRes = await adminClient.patch(`/admin/users/${tempUserId}`, {
    accountStatus: 'active',
  });
  assert.equal(reactivateRes.status, 200);
  assert.equal((await createClient().get(`/public/${pubSlug}`)).status, 200);
});

await test('User Data Privacy: hidden sections are stripped from public JSON, and private AI projects/payments are isolated per owner', async () => {
  // Hide contact and education on Alice's published portfolio
  const currentAlice = await alice.get(`/portfolios/${alicePortfolioId}`);
  const sectionsWithHidden = currentAlice.body.data.portfolio.visibleSections.map((sec) =>
    sec.id === 'contact' || sec.id === 'education' ? { ...sec, visible: false } : sec
  );
  await alice.put(`/portfolios/${alicePortfolioId}`, {
    profile: {
      ...currentAlice.body.data.portfolio.profile,
      contactEmail: 'private-unpublished@example.com',
    },
    education: [{ institution: 'Hidden University', degree: 'B.Tech', field: 'CS' }],
    visibleSections: sectionsWithHidden,
  });

  const publicFetch = await createClient().get(`/public/${aliceSlug}`);
  assert.equal(publicFetch.status, 200);
  assert.equal(publicFetch.body.data.portfolio.profile.contactEmail, '', 'hidden contact email stripped server-side');
  assert.deepEqual(publicFetch.body.data.portfolio.education, [], 'hidden education stripped server-side');
  assert.equal(publicFetch.body.data.portfolio.analysis, undefined, 'private analyzer data stripped');

  // Bob cannot see Alice's payments or AI projects
  const bobPayments = await bob.get('/subscription/payments');
  assert.equal(bobPayments.status, 200);
  const alicePayments = await alice.get('/subscription/payments');
  assert.equal(alicePayments.status, 200);
  assert.ok(alicePayments.body.data.payments.length >= 1);
  const alicePaymentIds = new Set(alicePayments.body.data.payments.map((p) => p.id));
  for (const bp of bobPayments.body.data.payments) {
    assert.ok(!alicePaymentIds.has(bp.id), 'Bob must never receive Alice payment records');
  }

  const aliceProjects = await alice.get('/ai-projects');
  const aliceProjId = aliceProjects.body.data.projects[0]?.id;
  assert.ok(aliceProjId);
  assert.equal((await bob.get(`/ai-projects/${aliceProjId}`)).status, 404);
  assert.equal((await bob.post(`/ai-projects/${aliceProjId}/report-issue`, { reason: 'snooping' })).status, 404);
});

await test('Admin Template Management disables/enables templates dynamically and AI Project Issue triage logs to audit trail', async () => {
  // Disable 'freelancer' template
  const disableRes = await adminClient.patch('/admin/templates/freelancer', {
    enabled: false,
    notes: 'Maintenance window',
  });
  assert.equal(disableRes.status, 200);
  assert.equal(disableRes.body.data.template.enabled, false);

  const pubConfig = await createClient().get('/public/templates/config');
  assert.equal(pubConfig.status, 200);
  assert.ok(pubConfig.body.data.overrides.some((o) => o.templateId === 'freelancer' && o.enabled === false));

  const blockedCreate = await alice.post('/portfolios', {
    title: 'Disabled Template Check',
    templateId: 'freelancer',
  });
  assert.equal(blockedCreate.status, 403);

  // Re-enable 'freelancer' template
  const enableRes = await adminClient.patch('/admin/templates/freelancer', {
    enabled: true,
    tierOverride: 'default',
  });
  assert.equal(enableRes.status, 200);
  assert.equal(enableRes.body.data.template.enabled, true);

  // Alice reports an issue on her AI project -> Admin resolves it
  const aliceProjects = await alice.get('/ai-projects');
  const targetProjId = aliceProjects.body.data.projects[0].id;
  const reportRes = await alice.post(`/ai-projects/${targetProjId}/report-issue`, {
    reason: 'Architecture section needs WebSocket fallback details.',
  });
  assert.equal(reportRes.status, 200);
  assert.equal(reportRes.body.data.project.issueReport.status, 'open');

  const adminQueue = await adminClient.get('/admin/ai-projects?issueStatus=open');
  assert.equal(adminQueue.status, 200);
  assert.ok(adminQueue.body.data.projects.some((p) => p.id === targetProjId));

  const resolveRes = await adminClient.patch(`/admin/ai-projects/${targetProjId}/issue`, {
    status: 'resolved',
    adminNote: 'Verified blueprint fallback notes and resolved.',
  });
  assert.equal(resolveRes.status, 200);
  assert.equal(resolveRes.body.data.project.issueReport.status, 'resolved');

  const logsRes = await adminClient.get('/admin/audit-logs?targetType=ai_project');
  assert.equal(logsRes.status, 200);
  assert.ok(logsRes.body.data.logs.some((l) => l.action === 'AI_PROJECT_ISSUE_UPDATED'));
});

/* ------------------------------------------------------------------ */
/* Media Library, Project/Blog Galleries, Real Views, Alexa & Charts   */
/* ------------------------------------------------------------------ */
suite('Media Library, Galleries, Real Views, Alexa Copilot & Admin Charts');

await test('Media Library supports upload metadata, listing, search, project & blog gallery reuse, and reference-safe deletion', async () => {
  const up1 = await alice.post('/uploads', {
    dataUrl: `data:image/png;base64,${PNG_1PX}`,
    filename: 'dashboard-shot.png',
    category: 'project',
    alt: 'Observability dashboard',
    caption: 'Live latency telemetry',
    width: 1280,
    height: 800,
  });
  assert.equal(up1.status, 201);
  const up1Id = up1.body.data.upload.id;
  const up1Path = up1.body.data.path;
  assert.equal(up1.body.data.upload.category, 'project');

  const up2 = await alice.post('/uploads', {
    dataUrl: `data:image/png;base64,${PNG_1PX}`,
    filename: 'unused-draft.png',
    category: 'blog',
  });
  assert.equal(up2.status, 201);
  const up2Id = up2.body.data.upload.id;

  // Update metadata
  const patched = await alice.patch(`/uploads/${up1Id}`, {
    caption: 'Updated system metrics caption',
  });
  assert.equal(patched.status, 200);
  assert.equal(patched.body.data.upload.caption, 'Updated system metrics caption');

  // Attach up1Path to Alice's project gallery & coverUrl
  const portUpdate = await alice.put(`/portfolios/${alicePortfolioId}`, {
    ...samplePortfolio,
    blog: { enabled: true, title: 'Alice Engineering Notes', intro: 'Architecture deep dives.' },
    projects: [
      {
        ...samplePortfolio.projects[0],
        shortDescription: 'Real-time observability dashboard.',
        coverUrl: up1Path,
        gallery: [{ url: up1Path, alt: 'Observability dashboard', caption: 'Live metrics' }],
      },
    ],
  });
  assert.equal(portUpdate.status, 200);
  assert.equal(portUpdate.body.data.portfolio.projects[0].coverUrl, up1Path);
  assert.equal(portUpdate.body.data.portfolio.projects[0].gallery.length, 1);

  // Also attach up1Path to a BlogPost gallery
  const blogCreate = await alice.post('/blog', {
    portfolioId: alicePortfolioId,
    title: 'Gallery Architecture Walkthrough',
    excerpt: 'Visualizing distributed traces.',
    content: `## Overview\n\n![Architecture](${up1Path} "System overview")`,
    coverUrl: up1Path,
    gallery: [{ url: up1Path, alt: 'Trace view', caption: 'Span waterfall' }],
    tags: ['architecture'],
  });
  assert.equal(blogCreate.status, 201);
  assert.equal(blogCreate.body.data.post.gallery.length, 1);

  // List Media Library -> up1 is inUse: true, up2 is inUse: false
  const library = await alice.get('/uploads?q=dashboard');
  assert.equal(library.status, 200);
  const foundUp1 = library.body.data.uploads.find((u) => u.id === up1Id);
  assert.ok(foundUp1, 'Search finds uploaded image by filename/alt');
  assert.equal(foundUp1.inUse, true);
  assert.ok(foundUp1.usageCount >= 2, 'Counts references across portfolio & blog');

  // Deleting an in-use upload without force is blocked with 409
  const blockedDelete = await alice.delete(`/uploads/${up1Id}`);
  assert.equal(blockedDelete.status, 409);
  assert.equal(blockedDelete.body.error.code, 'UPLOAD_IN_USE');

  // Deleting an unused upload succeeds cleanly
  const cleanDelete = await alice.delete(`/uploads/${up2Id}`);
  assert.equal(cleanDelete.status, 200);
});

await test('Public portfolio visits increment real owner viewCount and 14-day viewsTimeline without leaking view analytics publicly', async () => {
  await alice.patch(`/portfolios/${alicePortfolioId}/publish`, { published: true });
  const beforeList = await alice.get('/portfolios');
  const beforeViews = beforeList.body.data.stats.totalViews || 0;

  const anonVisitor = createClient();
  const pub1 = await anonVisitor.get(`/public/${aliceSlug}`);
  assert.equal(pub1.status, 200);
  assert.equal(pub1.body.data.portfolio.viewCount, undefined, 'Public JSON hides owner viewCount');

  const pub2 = await anonVisitor.get(`/public/${aliceSlug}`);
  assert.equal(pub2.status, 200);

  const afterList = await alice.get('/portfolios');
  assert.equal(afterList.status, 200);
  assert.ok(
    afterList.body.data.stats.totalViews >= beforeViews + 2,
    `Expected totalViews to increase by >= 2 (was ${beforeViews}, now ${afterList.body.data.stats.totalViews})`
  );
  assert.equal(afterList.body.data.viewsTimeline.length, 14);
});

await test('Alexa PortiAI Copilot supports guided prompts, Hinglish-to-English grounded drafting, and writing refinements', async () => {
  const { env } = await import('../src/config/env.js');
  const originalKey = env.gemini.apiKey;
  env.gemini.apiKey = '';
  try {
    // 1. Guided prompt when user asks what to write without providing facts
    const guided = await alice.post('/ai/copilot', {
      message: "I don't know what to write in About Me",
      action: 'chat',
      portfolioId: alicePortfolioId,
      section: 'profile',
      field: 'bio',
      fieldLabel: 'About Me (Bio)',
    });
    assert.equal(guided.status, 200);
    assert.equal(guided.body.data.assistantName, 'Alexa');
    assert.equal(guided.body.data.followUpNeeded, true);
    assert.equal(guided.body.data.generatedText, '');

    // 1b. Hinglish conversational guidance ("Mujhe samajh nahi aa raha About Me mein kya likhna hai.")
    const hinglishGuided = await alice.post('/ai/copilot', {
      message: 'Mujhe samajh nahi aa raha About Me mein kya likhna hai.',
      action: 'chat',
      portfolioId: alicePortfolioId,
      section: 'about',
      field: 'bio',
      fieldLabel: 'About Me (Bio)',
    });
    assert.equal(hinglishGuided.status, 200);
    assert.equal(hinglishGuided.body.data.followUpNeeded, true);
    assert.match(hinglishGuided.body.data.reply, /Koi baat nahi/i);
    assert.match(hinglishGuided.body.data.reply, /target role|skills|projects/i);

    // 2. Hinglish factual input -> strictly grounded English output
    const hinglish = await alice.post('/ai/copilot', {
      message: 'Main BCA student hoon aur mujhe React, JavaScript aur Node.js aata hai',
      action: 'chat',
      portfolioId: alicePortfolioId,
      section: 'profile',
      field: 'bio',
      fieldLabel: 'About Me (Bio)',
    });
    assert.equal(hinglish.status, 200);
    assert.equal(hinglish.body.data.assistantName, 'Alexa');
    assert.match(hinglish.body.data.generatedText, /BCA/);
    assert.match(hinglish.body.data.generatedText, /React/);
    assert.match(hinglish.body.data.generatedText, /JavaScript/);
    assert.match(hinglish.body.data.generatedText, /Node\.js/);

    // 3. Writing action: shorter
    const shorter = await alice.post('/ai/copilot', {
      message: hinglish.body.data.generatedText,
      action: 'shorter',
      previousDraft: hinglish.body.data.generatedText,
      portfolioId: alicePortfolioId,
      section: 'profile',
      field: 'bio',
    });
    assert.equal(shorter.status, 200);
    assert.ok(shorter.body.data.generatedText.length > 0);
  } finally {
    env.gemini.apiKey = originalKey;
  }
});

await test('Admin Overview returns real time-series analytics across 7d/30d/90d/12m ranges and 5 categorized feeds', async () => {
  for (const range of ['7d', '30d', '90d', '12m']) {
    const res = await adminClient.get(`/admin/overview?range=${range}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.data.range, range);
    assert.ok(typeof res.body.data.metrics.users.active === 'number');
    assert.ok(res.body.data.metrics.trends?.users);
    assert.ok(Array.isArray(res.body.data.analytics.userGrowth));
    assert.ok(Array.isArray(res.body.data.analytics.portfolioCreation));
    assert.ok(Array.isArray(res.body.data.analytics.revenueSeries));
    assert.ok(typeof res.body.data.analytics.planDistribution.free === 'number');
    assert.ok(Array.isArray(res.body.data.analytics.subscriptionGrowth));
    assert.ok(Array.isArray(res.body.data.recentFeeds.registrations));
    assert.ok(Array.isArray(res.body.data.recentFeeds.publications));
    assert.ok(Array.isArray(res.body.data.recentFeeds.payments));
    assert.ok(Array.isArray(res.body.data.recentFeeds.subscriptions));
    assert.ok(Array.isArray(res.body.data.recentFeeds.adminActions));
  }
});

/* ------------------------------------------------------------------ */
/* Template Switching Preservation, Custom Slug, Website ZIP & Alexa   */
/* ------------------------------------------------------------------ */
suite('Template Content Preservation, Custom URL Slug, Static Website ZIP/HTML Export & Global Alexa');

await test('PATCH /portfolios/:id/template switches templates across Free & Premium while preserving 100% of user content', async () => {
  const beforeRes = await alice.get(`/portfolios/${alicePortfolioId}`);
  assert.equal(beforeRes.status, 200);
  const before = beforeRes.body.data.portfolio;

  // Switch Alice (Premium) to a Premium layout×style template ('stack-obsidian-column')
  const switched = await alice.patch(`/portfolios/${alicePortfolioId}/template`, {
    templateId: 'stack-obsidian-column',
  });
  assert.equal(switched.status, 200);
  const after = switched.body.data.portfolio;
  assert.equal(after.templateId, 'stack-obsidian-column');
  assert.equal(after.profile.fullName, before.profile.fullName);
  assert.equal(after.profile.bio, before.profile.bio);
  assert.equal(after.profile.photoUrl, before.profile.photoUrl);
  assert.equal(after.projects.length, before.projects.length);
  assert.equal(after.skills.length, before.skills.length);
  assert.equal(after.experience.length, before.experience.length);
  assert.equal(after.education.length, before.education.length);

  // Switch back to 'developer' and confirm content still 100% intact
  const restored = await alice.patch(`/portfolios/${alicePortfolioId}/template`, {
    templateId: 'developer',
  });
  assert.equal(restored.status, 200);
  assert.equal(restored.body.data.portfolio.templateId, 'developer');
  assert.equal(restored.body.data.portfolio.projects.length, before.projects.length);
});

await test('PATCH /portfolios/:id/slug updates public URL slug, enforces uniqueness, and returns canonical publicUrl', async () => {
  const customSlug = `alice-dev-${Date.now().toString(36).slice(-4)}`;
  const res = await alice.patch(`/portfolios/${alicePortfolioId}/slug`, { slug: customSlug });
  assert.equal(res.status, 200);
  assert.equal(res.body.data.portfolio.slug, customSlug);
  assert.equal(res.body.data.publicUrlPath, `/p/${customSlug}`);
  assert.ok(res.body.data.publicUrl.endsWith(`/p/${customSlug}`));

  // Ensure published portfolio is reachable at the new custom slug
  await alice.patch(`/portfolios/${alicePortfolioId}/publish`, { published: true });
  const pubCheck = await createClient().get(`/public/${customSlug}`);
  assert.equal(pubCheck.status, 200);
  assert.equal(pubCheck.body.data.portfolio.slug, customSlug);

  // Bob cannot claim Alice's custom slug
  const bobDraft = await bob.post('/portfolios', {});
  assert.equal(bobDraft.status, 201);
  const conflict = await bob.patch(`/portfolios/${bobDraft.body.data.portfolio.id}/slug`, {
    slug: customSlug,
  });
  assert.equal(conflict.status, 409);
  await bob.delete(`/portfolios/${bobDraft.body.data.portfolio.id}`);

  aliceSlug = customSlug;
});

await test('GET /portfolios/:id/export/zip and /export/html generate valid static website archives with CSS, JS, and binary images', async () => {
  const { execFileSync } = await import('node:child_process');
  const { mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');

  const zipRes = await fetch(`${BASE}/portfolios/${alicePortfolioId}/export/zip`, {
    headers: { Cookie: alice.cookie },
  });
  assert.equal(zipRes.status, 200);
  assert.equal(zipRes.headers.get('content-type'), 'application/zip');
  assert.match(zipRes.headers.get('content-disposition') || '', /-Website\.zip"/i);

  const zipBytes = Buffer.from(await zipRes.arrayBuffer());
  assert.equal(zipBytes.subarray(0, 4).toString('binary'), 'PK\x03\x04', 'Valid PKZIP local header');

  const tempDir = mkdtempSync(join(tmpdir(), 'portiai-zip-test-'));
  try {
    const zipFile = join(tempDir, 'site.zip');
    const extractDir = join(tempDir, 'out');
    writeFileSync(zipFile, zipBytes);

    // Verify CRC-32 & archive integrity and extract via Python's stdlib zipfile module
    execFileSync('python3', [
      '-c',
      `import zipfile, sys; z = zipfile.ZipFile(sys.argv[1]); bad = z.testzip(); assert bad is None, f"Corrupt entry: {bad}"; z.extractall(sys.argv[2])`,
      zipFile,
      extractDir,
    ]);

    assert.ok(existsSync(join(extractDir, 'index.html')), 'index.html exists in Website ZIP');
    assert.ok(existsSync(join(extractDir, 'assets', 'styles.css')), 'assets/styles.css exists in Website ZIP');
    assert.ok(existsSync(join(extractDir, 'assets', 'main.js')), 'assets/main.js exists in Website ZIP');
    assert.ok(existsSync(join(extractDir, 'README.txt')), 'README.txt exists in Website ZIP');

    const indexHtml = readFileSync(join(extractDir, 'index.html'), 'utf8');
    assert.match(indexHtml, /<!DOCTYPE html>/i);
    assert.match(indexHtml, /assets\/styles\.css/);
    assert.match(indexHtml, /assets\/main\.js/);
    assert.match(indexHtml, /Test Student/);
    assert.ok(!indexHtml.includes('GEMINI_API_KEY'), 'Never leaks backend secrets');
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }

  // Verify standalone single-file HTML export
  const htmlRes = await fetch(`${BASE}/portfolios/${alicePortfolioId}/export/html`, {
    headers: { Cookie: alice.cookie },
  });
  assert.equal(htmlRes.status, 200);
  assert.match(htmlRes.headers.get('content-type') || '', /text\/html/);
  const htmlText = await htmlRes.text();
  assert.match(htmlText, /<!DOCTYPE html>/i);
  assert.match(htmlText, /<style>/i);
  assert.match(htmlText, /Test Student/);

  // Verify Bob cannot export Alice's private portfolio ZIP or HTML
  const bobZip = await fetch(`${BASE}/portfolios/${alicePortfolioId}/export/zip`, {
    headers: { Cookie: bob.cookie },
  });
  assert.equal(bobZip.status, 404);
});

await test('Global Alexa (/ai/copilot) works on public pages, supports General Chat + Translate/Grammar, and enforces user isolation', async () => {
  const { env } = await import('../src/config/env.js');
  const originalKey = env.gemini.apiKey;
  env.gemini.apiKey = '';
  try {
    // 1. Anonymous visitor on Template Gallery asking template recommendation
    const anonClient = createClient();
    const pubTemplateHelp = await anonClient.post('/ai/copilot', {
      message: 'Which template is suitable for a Full Stack Developer?',
      mode: 'context',
      page: 'templates',
    });
    assert.equal(pubTemplateHelp.status, 200);
    assert.equal(pubTemplateHelp.body.data.assistantName, 'Alexa');
    assert.match(pubTemplateHelp.body.data.reply, /Minimal Developer|Dark Professional|Obsidian/i);

    // 2. General Chat Mode career/resume help
    const resumeHelp = await alice.post('/ai/copilot', {
      message: 'Explain how to create a professional resume.',
      mode: 'general',
      page: 'dashboard',
    });
    assert.equal(resumeHelp.status, 200);
    assert.match(resumeHelp.body.data.reply, /Resume/i);

    // 3. Hinglish-to-English translate action
    const translated = await alice.post('/ai/copilot', {
      message: 'Translate into professional English',
      action: 'translate',
      previousDraft: 'Main BCA student hoon aur mujhe React aur Node.js aata hai',
      section: 'about',
      field: 'bio',
    });
    assert.equal(translated.status, 200);
    assert.match(translated.body.data.generatedText, /BCA/);
    assert.match(translated.body.data.generatedText, /React/);

    // 4. Privacy isolation: anonymous cannot query portfolioId (401) and Bob cannot query Alice's portfolioId (404)
    const anonSpoof = await anonClient.post('/ai/copilot', {
      message: 'What should I do next?',
      portfolioId: alicePortfolioId,
    });
    assert.equal(anonSpoof.status, 401);

    const bobSpoof = await bob.post('/ai/copilot', {
      message: 'What should I do next?',
      portfolioId: alicePortfolioId,
    });
    assert.equal(bobSpoof.status, 404);
  } finally {
    env.gemini.apiKey = originalKey;
  }
});

/* ------------------------------------------------------------------ */
/* Demo Payment System & Razorpay Test Mode Switchover                 */
/* ------------------------------------------------------------------ */
suite('Demo Payment System & Razorpay Architecture Preservation');

await test('demo checkout prevents frontend price manipulation, blocks Premium on failure, stores backend plan amounts, and keeps Razorpay ready', async () => {
  const { Payment } = await import('../src/models/Payment.js');
  const { getPricing } = await import('../src/config/pricing.js');
  const pricing = getPricing();

  const demoBuyer = createClient();
  const demoEmail = uniqueEmail('demo-payment-check');
  await demoBuyer.post('/auth/register', {
    name: 'Demo Checkout Tester',
    email: demoEmail,
    password: 'Passw0rd123',
  });

  // 1. Simulated failure MUST NOT activate Premium and MUST record failed simulated payment with real backend amount
  const failedAttempt = await demoBuyer.post('/subscription/checkout', {
    interval: 'monthly',
    simulateFailure: true,
    amount: 0,
    amountPaise: 0,
    currency: 'USD',
  });
  assert.equal(failedAttempt.status, 402);
  assert.equal(failedAttempt.body.error.code, 'DEMO_PAYMENT_FAILED');

  const afterFail = await demoBuyer.get('/subscription');
  assert.equal(afterFail.body.data.subscription.isPremium, false, 'Premium MUST NOT activate when demo payment fails');
  assert.equal(afterFail.body.data.subscription.plan, 'free');

  // 2. Frontend amount/currency tampering (`amount: 1`, `currency: 'USD'`) is stripped; backend stores ₹9 INR for intro
  const introRes = await demoBuyer.post('/subscription/checkout', {
    interval: 'intro',
    consentAccepted: true,
    amount: 1,
    amountPaise: 100,
    price: 0,
    currency: 'USD',
  });
  assert.equal(introRes.status, 200);
  assert.equal(introRes.body.data.mode, 'activated');
  assert.equal(introRes.body.data.simulated, true);
  assert.equal(introRes.body.data.provider, 'dev');
  assert.equal(introRes.body.data.amount, pricing.intro.amount);
  assert.equal(introRes.body.data.amountPaise, pricing.intro.amountPaise);
  assert.equal(introRes.body.data.currency, pricing.currency);
  assert.ok(introRes.body.data.amount > 0, 'Demo payment amount is never stored as zero');

  // 3. Yearly upgrade stores exact backend Yearly price (₹2,499 INR) and updates Subscription Details
  const yearlyRes = await demoBuyer.post('/subscription/checkout', {
    interval: 'yearly',
    amount: 0,
  });
  assert.equal(yearlyRes.status, 200);
  assert.equal(yearlyRes.body.data.amount, pricing.yearly.amount);
  assert.equal(yearlyRes.body.data.amountPaise, pricing.yearly.amountPaise);
  assert.equal(yearlyRes.body.data.currency, 'INR');
  assert.equal(yearlyRes.body.data.subscription.isPremium, true);
  assert.equal(yearlyRes.body.data.subscription.isSimulated, true);
  assert.equal(yearlyRes.body.data.subscription.planAmount, pricing.yearly.amount);
  assert.equal(yearlyRes.body.data.subscription.planCurrency, 'INR');

  // 4. Payment History returns accurate non-zero amounts, currency, and `isSimulated: true`
  const historyRes = await demoBuyer.get('/subscription/payments');
  assert.equal(historyRes.status, 200);
  assert.equal(historyRes.body.data.payments.length, 3);
  const [latestPay, secondPay, firstFailedPay] = historyRes.body.data.payments;
  assert.equal(latestPay.interval, 'yearly');
  assert.equal(latestPay.amount, pricing.yearly.amount);
  assert.equal(latestPay.currency, 'INR');
  assert.equal(latestPay.isSimulated, true);
  assert.equal(latestPay.status, 'verified');

  assert.equal(secondPay.interval, 'intro');
  assert.equal(secondPay.amount, pricing.intro.amount);
  assert.equal(secondPay.isSimulated, true);

  assert.equal(firstFailedPay.interval, 'monthly');
  assert.equal(firstFailedPay.amount, pricing.monthly.amount);
  assert.equal(firstFailedPay.status, 'failed');
  assert.equal(firstFailedPay.isSimulated, true);

  // Verify MongoDB document directly
  const dbDoc = await Payment.findById(latestPay.id).lean();
  assert.equal(dbDoc.amount, pricing.yearly.amount);
  assert.equal(dbDoc.amountPaise, pricing.yearly.amountPaise);
  assert.equal(dbDoc.currency, 'INR');
  assert.equal(dbDoc.provider, 'dev');
  assert.equal(dbDoc.razorpaySignatureVerified, false, 'Simulated payment never fakes Razorpay signature verification');

  // 5. Switching to Razorpay Test Mode works purely via environment variables without rebuilding anything
  const prevKey = process.env.RAZORPAY_KEY_ID;
  const prevSec = process.env.RAZORPAY_KEY_SECRET;
  process.env.RAZORPAY_KEY_ID = 'rzp_test_switchover_check';
  process.env.RAZORPAY_KEY_SECRET = 'rzp_test_switchover_secret_key';
  try {
    const plansInRazorpayMode = await (await fetch(`${BASE}/subscription/plans`)).json();
    assert.equal(plansInRazorpayMode.data.billing.razorpayConfigured, true);
    assert.equal(plansInRazorpayMode.data.billing.devUpgradeEnabled, false);
    assert.equal(plansInRazorpayMode.data.billing.upgradePath, 'razorpay');
  } finally {
    if (prevKey === undefined) delete process.env.RAZORPAY_KEY_ID;
    else process.env.RAZORPAY_KEY_ID = prevKey;
    if (prevSec === undefined) delete process.env.RAZORPAY_KEY_SECRET;
    else process.env.RAZORPAY_KEY_SECRET = prevSec;
  }
});

/* ------------------------------------------------------------------ */
/* Teardown                                                            */
/* ------------------------------------------------------------------ */
const failed = results.filter((result) => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) {
  console.log('\nFailures:');
  failed.forEach((failure) => console.log(`  - [${failure.suite}] ${failure.name}: ${failure.error.message}`));
}

server.close();
stub.close();
await disconnectDatabase();
await mongod.stop();
process.exit(failed.length ? 1 : 0);
