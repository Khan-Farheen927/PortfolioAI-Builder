import { z } from 'zod';
import { callGemini, parseJsonFromText, isAiEnabled, AiUnavailableError } from './geminiService.js';
import { sanitizeText } from '../utils/sanitize.js';

const copilotOutputSchema = z.object({
  reply: z.string().min(1).max(2200),
  generatedText: z.string().max(3000).optional().default(''),
  followUpNeeded: z.boolean().optional().default(false),
  suggestedPrompts: z.array(z.string().max(120)).max(5).optional().default([]),
});

export const SECTION_SMART_PROMPTS = {
  profile: [
    'What should I write in Basic Information?',
    'Help me craft a strong professional headline.',
    'Suggest what contact details recruiters expect.',
  ],
  about: [
    'What should I write in About Me?',
    'Give me a professional introduction.',
    'Translate my Hinglish notes into professional English.',
  ],
  skills: [
    'How should I categorize my skills?',
    'Help me describe my technical abilities.',
    'Suggest missing technical vs soft skill groupings.',
  ],
  projects: [
    'Help me describe this project.',
    'What features should I mention?',
    'Help me write a recruiter-ready case study.',
  ],
  experience: [
    'Help me describe my responsibilities.',
    'How should I write my achievements?',
    'Turn my internship tasks into clear bullet points.',
  ],
  education: [
    'What academic details should I highlight?',
    'Help me summarize my coursework and achievements.',
    'Format my degree and CGPA professionally.',
  ],
  blog: [
    'Suggest blog titles.',
    'Help me write an introduction.',
    'Help me write a technical blog about React.',
  ],
  social: [
    'Which social profiles matter most for hiring?',
    'How should I label custom portfolio links?',
  ],
  design: [
    'Which template suits a Full Stack Developer?',
    'Recommend a clean accent colour strategy.',
  ],
  sections: [
    'What section order works best for recruiters?',
    'Which sections should appear near the top?',
  ],
  settings: [
    'What makes a clean public portfolio URL slug?',
    'How do I download my Portfolio PDF and share my link?',
  ],
};

export const PAGE_SMART_PROMPTS = {
  landing: [
    'How does PortiAI work from start to publish?',
    'Which template is suitable for a Full Stack Developer?',
    'Explain what skills a frontend developer needs.',
  ],
  features: [
    'How does Download Portfolio PDF work?',
    'How does Alexa help me write my portfolio?',
    'What is included in PortiAI Free vs Premium?',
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
    'Compare this design with Minimal Developer.',
  ],
  'project-builder': [
    'Help me create a professional case study for my e-commerce project.',
    'What architecture details impress engineering managers?',
    'Give me strong full-stack project ideas.',
  ],
  blog: [
    'Help me write a technical blog about React.',
    'Suggest 3 developer blog titles.',
    'Help me write an engaging article introduction.',
  ],
  analyzer: [
    'How can I improve my portfolio score?',
    'What do recruiters check in the first 30 seconds?',
    'Help me strengthen weak project descriptions.',
  ],
  premium: [
    'What extra features does Premium unlock?',
    'What happens to my portfolios if Premium expires?',
  ],
  settings: [
    'How do I manage my account and billing?',
    'Explain how to create a professional resume.',
  ],
  general: [
    'Explain how to create a professional resume.',
    'Help me improve my English introduction.',
    'Explain what skills a frontend developer needs.',
    'Help me prepare for an interview.',
  ],
};

const SYSTEM_PROMPT = `You are Alexa, the global personal AI assistant across the entire PortiAI platform.
You assist users on every page (Landing, Dashboard, Portfolio Builder, Template Gallery, AI Project Builder, Blog Studio, Portfolio Analyzer, Pricing, Settings) AND in General Chat mode for career, resume, English, interview, and technical questions.

STRICT NON-HALLUCINATION & PRIVACY RULES:
1. NEVER invent personal degrees, universities, employers, job titles, internships, dates, awards, metrics, or skills that the user did not state or already have in their own portfolio context.
2. Never expose or fabricate another user's data.
3. In Portfolio Builder field writing: if the user asks what to write without supplying facts, set "generatedText" to "" and ask 2-3 friendly guiding questions in "reply". Match the user's conversational language in "reply" — if the user writes in Hinglish (e.g. "Mujhe samajh nahi aa raha About Me mein kya likhna hai."), reply naturally in Hinglish (e.g. "Koi baat nahi. Aapka target role kya hai, aap kaunse skills use karte ho, aur aapne kaunse projects banaye hain? Main aapke liye professional About section likh dungi.").
4. If the user shares facts in English, Hindi, or Hinglish (e.g. "Main BCA student hoon aur mujhe React, JavaScript aur Node.js aata hai"), convert ONLY those exact facts into natural, professional English in "generatedText", and reply warmly in the user's conversational tone in "reply".
5. For writing actions ("rewrite", "professional", "shorter", "expand", "grammar", "translate", "regenerate"), transform ONLY the provided text while preserving 100% of factual claims.
6. In General Assistant mode or general career/technical questions (resumes, interviews, skill roadmaps, technical concepts, template comparisons, dashboard next steps), give clear, structured, helpful guidance in "reply".
7. Output valid JSON only matching:
{
  "reply": "Conversational response from Alexa",
  "generatedText": "Ready-to-insert text when drafting/rewriting a field or blog snippet, otherwise empty string",
  "followUpNeeded": boolean,
  "suggestedPrompts": ["up to 3 short relevant follow-up prompts"]
}`;

const KNOWN_TECH = [
  ['react.js', 'React'],
  ['reactjs', 'React'],
  ['react', 'React'],
  ['next.js', 'Next.js'],
  ['nextjs', 'Next.js'],
  ['node.js', 'Node.js'],
  ['nodejs', 'Node.js'],
  ['node', 'Node.js'],
  ['express.js', 'Express'],
  ['express', 'Express'],
  ['javascript', 'JavaScript'],
  ['typescript', 'TypeScript'],
  ['python', 'Python'],
  ['java', 'Java'],
  ['c++', 'C++'],
  ['c#', 'C#'],
  ['mongodb', 'MongoDB'],
  ['mysql', 'MySQL'],
  ['postgresql', 'PostgreSQL'],
  ['postgres', 'PostgreSQL'],
  ['sql', 'SQL'],
  ['tailwind css', 'Tailwind CSS'],
  ['tailwind', 'Tailwind CSS'],
  ['html5', 'HTML5'],
  ['html', 'HTML'],
  ['css3', 'CSS3'],
  ['css', 'CSS'],
  ['redux', 'Redux'],
  ['docker', 'Docker'],
  ['aws', 'AWS'],
  ['git', 'Git'],
  ['github', 'GitHub'],
  ['figma', 'Figma'],
  ['flutter', 'Flutter'],
  ['django', 'Django'],
  ['flask', 'Flask'],
  ['spring boot', 'Spring Boot'],
  ['php', 'PHP'],
  ['firebase', 'Firebase'],
  ['rest api', 'REST APIs'],
];

const DEGREE_PATTERNS = [
  [/\bb\.?\s*tech\b/i, 'B.Tech'],
  [/\bm\.?\s*tech\b/i, 'M.Tech'],
  [/\bbca\b/i, 'BCA'],
  [/\bmca\b/i, 'MCA'],
  [/\bb\.?\s*sc\b/i, 'B.Sc'],
  [/\bm\.?\s*sc\b/i, 'M.Sc'],
  [/\bb\.?\s*e\b/i, 'B.E.'],
  [/\bbba\b/i, 'BBA'],
  [/\bmba\b/i, 'MBA'],
  [/\bdiploma\b/i, 'Diploma'],
];

const ROLE_PATTERNS = [
  [/full[\s-]*stack\s+developer/i, 'full-stack development'],
  [/frontend\s+developer|front[\s-]*end/i, 'frontend development'],
  [/backend\s+developer|back[\s-]*end/i, 'backend development'],
  [/web\s+developer|web\s+development/i, 'web development'],
  [/software\s+engineer|software\s+developer/i, 'software development'],
  [/data\s+analyst|data\s+science/i, 'data analytics and software engineering'],
  [/ui\s*\/?\s*ux\s+designer/i, 'UI/UX design'],
  [/mobile\s+developer|app\s+developer/i, 'mobile application development'],
];

const joinNatural = (items = []) => {
  const list = [...new Set(items.filter(Boolean))];
  if (list.length === 0) return '';
  if (list.length === 1) return list[0];
  if (list.length === 2) return `${list[0]} and ${list[1]}`;
  return `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
};

/** Extracts only explicitly mentioned skills/degrees/roles from English/Hindi/Hinglish text. */
const extractExplicitFacts = (rawText = '', context = {}) => {
  const lower = String(rawText || '').toLowerCase();
  const foundSkills = [];

  for (const [needle, canonical] of KNOWN_TECH) {
    const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rx = new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`, 'i');
    if (rx.test(lower) && !foundSkills.includes(canonical)) {
      foundSkills.push(canonical);
    }
  }

  let degree = '';
  for (const [rx, label] of DEGREE_PATTERNS) {
    if (rx.test(rawText)) {
      degree = label;
      break;
    }
  }

  const isStudent = /\b(student|padh|studying|final[\s-]*year|undergraduate|college|pursuing|छात्र)\b/i.test(rawText);
  const isIntern = /\b(intern|internship)\b/i.test(rawText);

  let careerInterest = '';
  for (const [rx, label] of ROLE_PATTERNS) {
    if (rx.test(rawText)) {
      careerInterest = label;
      break;
    }
  }

  if (!careerInterest && foundSkills.length >= 2) {
    const hasFront = foundSkills.some((s) => ['React', 'Next.js', 'HTML', 'HTML5', 'CSS', 'CSS3', 'Tailwind CSS'].includes(s));
    const hasBack = foundSkills.some((s) => ['Node.js', 'Express', 'MongoDB', 'PostgreSQL', 'MySQL', 'Django', 'Flask', 'Spring Boot'].includes(s));
    if (hasFront && hasBack) careerInterest = 'full-stack development';
    else if (hasFront) careerInterest = 'frontend web development';
    else if (hasBack) careerInterest = 'backend development';
  }

  const contextSkills = Array.isArray(context.skills) ? context.skills.filter(Boolean).slice(0, 8) : [];
  const mergedSkills = foundSkills.length > 0 ? foundSkills : contextSkills;

  return {
    skills: mergedSkills,
    ExplicitSkillsCount: foundSkills.length,
    degree: degree || (context.education?.[0]?.degree || '').trim(),
    isStudent,
    isIntern,
    careerInterest,
    roleTitle: (context.title || '').trim(),
    fullName: (context.fullName || '').trim(),
  };
};

const isHinglishMessage = (msg = '') => {
  const text = String(msg || '').trim();
  if (/[\u0900-\u097F]/.test(text)) return true;
  return /\b(mujhe|samajh|nahi|kya|likhna|likhu|likhoon|kaise|batao|batayein|mera|meri|maine|humne|banaya|banaye|aata|aati|karna|karu|chahiye|madad|daalu|hoon|hu|apna|apne|kaunse|kaunsi)\b/i.test(
    text
  );
};

const inferSectionFromMessage = (msg = '', fallback = 'profile') => {
  const text = String(msg || '').toLowerCase();
  if (/\babout(\s+me)?\b|\bbio\b|\bsummary\b|\bintro(duction)?\b/.test(text)) return 'profile';
  if (/\bskills?\b|\btech\s*stack\b/.test(text)) return 'skills';
  if (/\bprojects?\b|\bcase\s+stud(y|ies)\b/.test(text)) return 'projects';
  if (/\bexperience\b|\binternship\b|\bwork\b/.test(text)) return 'experience';
  if (/\beducation\b|\bcollege\b|\bdegree\b/.test(text)) return 'education';
  if (/\bblog\b|\barticle\b/.test(text)) return 'blog';
  return fallback === 'about' ? 'profile' : fallback;
};

const isGuidanceQuestion = (msg = '') => {
  const text = msg.trim().toLowerCase();
  if (text.length > 160) return false;
  return (
    /don'?t\s+know\s+what\s+to\s+write/i.test(text) ||
    /what\s+should\s+i\s+(write|mention|include|put|add)/i.test(text) ||
    /how\s+(should|do)\s+i\s+(write|categorize|describe|structure)/i.test(text) ||
    /kya\s+(likh(u|oon|na)|daal(u|oon|na)|add\s+karu)/i.test(text) ||
    /kaise\s+(likh(u|oon|na)|describe\s+karu|banau)/i.test(text) ||
    /samajh\s+nahi(\s+aa)?/i.test(text) ||
    /^help\s+me(\s+write|\s+with)?/i.test(text) ||
    /^suggest\s+blog\s+titles/i.test(text)
  );
};

const transformExistingDraft = (baseText = '', action = 'rewrite', context = {}) => {
  const clean = sanitizeText(baseText, 2500);
  if (!clean) return '';

  const sentences = clean
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (action === 'shorter') {
    if (sentences.length <= 1) {
      const words = clean.split(/\s+/);
      return words.length > 26 ? `${words.slice(0, 24).join(' ').replace(/[,;:]$/, '')}.` : clean;
    }
    return sentences.slice(0, Math.max(1, Math.ceil(sentences.length * 0.6))).join(' ');
  }

  if (action === 'expand') {
    const extraSkills = Array.isArray(context.skills) && context.skills.length
      ? ` My core technical toolkit includes ${joinNatural(context.skills.slice(0, 6))}.`
      : '';
    const extraProject = context.projects?.[0]?.name
      ? ` Representative work includes ${context.projects[0].name}${
          context.projects[0].technologies?.length
            ? `, built with ${joinNatural(context.projects[0].technologies.slice(0, 4))}`
            : ''
        }.`
      : '';
    const additions = [
      !clean.toLowerCase().includes((context.skills?.[0] || '__none__').toLowerCase()) ? extraSkills : '',
      !clean.toLowerCase().includes((context.projects?.[0]?.name || '__none__').toLowerCase()) ? extraProject : '',
    ]
      .filter(Boolean)
      .join('');
    return additions ? `${clean.replace(/\s+$/, '')}${additions}` : `${clean} Focused on writing maintainable, reliable software and clear documentation.`;
  }

  if (action === 'grammar') {
    const fixed = clean
      .replace(/\bi\b/g, 'I')
      .replace(/\bim\b/gi, 'I am')
      .replace(/\bdont\b/gi, 'do not')
      .replace(/\bive\b/gi, 'I have')
      .replace(/\s{2,}/g, ' ')
      .trim();
    return fixed ? fixed.charAt(0).toUpperCase() + fixed.slice(1) : '';
  }

  if (action === 'translate') {
    const facts = extractExplicitFacts(clean, context);
    if (facts.ExplicitSkillsCount > 0 || facts.degree || /\b(main|mujhe|mera|meri|hoon|hu|aata|kaam|padh)\b/i.test(clean)) {
      const parts = [];
      if (facts.degree && facts.isStudent) {
        parts.push(`I am a ${facts.degree} student${facts.careerInterest ? ` focused on ${facts.careerInterest}` : ''}.`);
      } else if (facts.degree) {
        parts.push(`I hold a background in ${facts.degree}${facts.careerInterest ? ` with a focus on ${facts.careerInterest}` : ''}.`);
      } else if (facts.roleTitle) {
        parts.push(`I work as ${facts.roleTitle}.`);
      }
      if (facts.skills.length) {
        parts.push(`I have practical experience working with ${joinNatural(facts.skills)}.`);
      }
      if (parts.length) return parts.join(' ');
    }
    return clean
      .replace(/\bI'm\b/g, 'I am')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  if (action === 'professional') {
    return clean
      .replace(/\bI'm\b/g, 'I am')
      .replace(/\bI've\b/g, 'I have')
      .replace(/\breally\s+/gi, '')
      .replace(/\ba lot of\b/gi, 'practical')
      .replace(/\bworking with\b/gi, 'building solutions with');
  }

  if (action === 'regenerate') {
    if (sentences.length >= 2) {
      return `${sentences[0]} ${sentences.slice(1).join(' ')}`.replace(/\bexperience working with\b/i, 'hands-on experience building with');
    }
    return clean.replace(/\bstrong interest in\b/i, 'focus on');
  }

  // default 'rewrite'
  return clean
    .replace(/\bI'm\b/g, 'I am')
    .replace(/\s{2,}/g, ' ')
    .trim();
};

const FIELD_EXPLANATIONS = {
  summary: 'The **Headline / Short Summary** (1–2 sentences) appears near the top of your portfolio hero. It tells recruiters who you are, your core stack, and what roles you are targeting.',
  bio: 'The **About Me (Biography)** section gives 1–2 short paragraphs about your academic or professional background, the technologies you build with, and the engineering or design problems you enjoy solving.',
  skills: 'The **Skills** section groups your tools into Technical Skills (languages, frameworks, databases) and Collaboration/Soft Skills so hiring managers can scan your stack in seconds.',
  projects: 'The **Projects** section proves how you ship. Include what problem each project solves, the architecture/stack used, your personal contribution, screenshots, and live/GitHub links.',
  experience: 'The **Experience** section highlights internships, freelance engagements, or full-time roles using clear action-oriented bullet points.',
  education: 'The **Education** section lists your degree, institution, graduation timeline, and relevant coursework or academic distinctions.',
  'blog.intro': 'The **Blog Intro** welcomes readers to your technical articles and explains what topics you write about.',
};

const answerPlatformOrGeneralQuery = ({
  message = '',
  mode = 'context',
  page = 'editor',
  section = 'profile',
  field = '',
  fieldLabel = '',
  pageContext = {},
  context = {},
}) => {
  const q = message.trim().toLowerCase();

  // 1. General Career / Resume / Interview / Skill Roadmap / Concept queries (works everywhere!)
  if (/\bresume\b|\bcv\b/.test(q)) {
    return {
      reply:
        `Here is how to create a clean, recruiter-ready **Resume**:\n\n` +
        `1. **Header**: Full name, target role title, email, phone, location, LinkedIn, GitHub, and your live PortiAI \`/p/your-name\` URL.\n` +
        `2. **Focused Summary (2–3 lines)**: Your current role or degree, 3–5 core technologies, and the role you are seeking.\n` +
        `3. **Projects / Experience**: Lead with strong action verbs (*Built, Designed, Optimized, Automated*), name the exact tech stack, and include concrete scope or outcomes.\n` +
        `4. **Skills**: Group into Languages, Frameworks, Databases, and Developer Tools.\n` +
        `5. **Education**: Degree, institution, graduation year, and key coursework.\n\n` +
        `Tip: Once your PortiAI portfolio is complete, click **Publish Portfolio** to get your shareable link and **Download Portfolio PDF** for a clean, template-styled A4 PDF!`,
      generatedText: '',
      followUpNeeded: false,
      suggestedPrompts: [
        'Help me improve my English introduction.',
        'Help me prepare for an interview.',
        'Explain what skills a frontend developer needs.',
      ],
    };
  }

  if (/english\s+intro|introduce\s+myself|self[\s-]*introduction/.test(q)) {
    const nameHint = context.fullName ? `Hi, I am ${context.fullName}. ` : '';
    const roleHint = context.title ? `I focus on ${context.title}` : 'I am a software developer';
    const skillsHint = context.skills?.length
      ? ` working primarily with ${joinNatural(context.skills.slice(0, 4))}.`
      : '.';
    const sample = context.fullName || context.skills?.length ? `${nameHint}${roleHint}${skillsHint}` : '';
    return {
      reply:
        `Use this crisp **3-part structure** for a professional English introduction:\n\n` +
        `1. **Present**: Your name and current role or degree (*"Hi, I am [Name], a final-year CS student / Full Stack Developer..."*).\n` +
        `2. **Proof**: Your core stack and 1 concrete project or internship you have completed.\n` +
        `3. **Goal**: The kind of engineering or design opportunity you are excited to contribute to next.\n\n` +
        `Share a rough draft in English, Hindi, or Hinglish and I will polish it for you!`,
      generatedText: sample,
      followUpNeeded: !sample,
      suggestedPrompts: [
        'Translate my Hinglish notes into professional English.',
        'Help me prepare for an interview.',
        'What should I write in About Me?',
      ],
    };
  }

  if (/skills?\s+.*(frontend|front-end|backend|back-end|full[\s-]*stack|developer)\s+need|roadmap/.test(q)) {
    const isBack = /backend|back-end/.test(q);
    const isFull = /full[\s-]*stack/.test(q);
    const track = isFull ? 'Full Stack Developer' : isBack ? 'Backend Developer' : 'Frontend Developer';
    const body = isFull
      ? `- **Frontend**: HTML5, semantic CSS / Tailwind CSS, modern JavaScript (ES6+), TypeScript, and React.\n- **Backend**: Node.js + Express (or Python/Java), REST API design, authentication (JWT/cookies), and validation.\n- **Databases**: PostgreSQL/MySQL + MongoDB, schema modeling, and indexing.\n- **Shipping & Tooling**: Git/GitHub, automated API tests, Docker basics, and cloud deployment.`
      : isBack
        ? `- **Core Runtime**: Node.js (Express), Python (FastAPI/Django), or Java (Spring Boot).\n- **Databases**: SQL (PostgreSQL/MySQL) + NoSQL (MongoDB/Redis), indexing, and transactions.\n- **API Engineering**: RESTful design, authentication & RBAC, input validation, rate limiting, and testing.\n- **Deployment**: Git, Linux basics, environment configuration, and Docker.`
        : `- **Foundations**: Semantic HTML5, modern CSS (Flexbox, Grid, responsive design), and JavaScript (ES6+, async/await, DOM).\n- **Framework & Types**: React (hooks, state management, routing) and TypeScript.\n- **UI Quality**: Accessibility (WCAG, keyboard navigation), performance optimization, and Tailwind CSS.\n- **Workflow**: Git/GitHub, REST API integration, browser DevTools, and component testing.`;
    return {
      reply: `Key skills recruiters look for in a **${track}**:\n\n${body}\n\nTip: Pair every skill on your portfolio with at least one real project that demonstrates it!`,
      generatedText: '',
      followUpNeeded: false,
      suggestedPrompts: [
        'Give me project ideas.',
        'Which template is suitable for a Full Stack Developer?',
        'Help me prepare for an interview.',
      ],
    };
  }

  if (/\binterview\b/.test(q)) {
    return {
      reply:
        `Here is a practical **Interview Preparation Checklist**:\n\n` +
        `1. **60-Second Walkthrough**: Practice a concise summary of your background, core stack, and top project.\n` +
        `2. **Deep-Dive on 2 Portfolio Projects**: Be ready to explain *why* you chose your database/framework, one tricky bug you debugged, and what you would improve next.\n` +
        `3. **STAR Behavioral Stories**: Prepare 2–3 real examples (Situation, Task, Action, Result) around teamwork, deadlines, and learning a new tool.\n` +
        `4. **Core Fundamentals**: Review HTTP/REST, JavaScript closures/promises, React rendering, SQL/MongoDB queries, and clean problem-solving communication.\n\n` +
        `Tell me the role you are interviewing for and I can run mock questions with you!`,
      generatedText: '',
      followUpNeeded: false,
      suggestedPrompts: [
        'Help me improve my English introduction.',
        'Explain how REST APIs and JWT authentication work.',
        'How can I improve my portfolio score?',
      ],
    };
  }

  if (/project\s+ideas?/.test(q)) {
    return {
      reply:
        `Here are **4 standout portfolio project ideas** that demonstrate real engineering depth:\n\n` +
        `1. **Multi-Tenant Issue & Sprint Tracker**: Role-based auth, drag-and-drop kanban board, activity audit log, and REST API tests.\n` +
        `2. **Personal Finance & Subscription Analytics Dashboard**: CSV import, category rules, interactive SVG/canvas charts, and PDF/CSV export.\n` +
        `3. **Collaborative Markdown Documentation Hub**: Version history, full-text search, media uploads, and public share links.\n` +
        `4. **API Uptime & Latency Monitor**: Scheduled health checks, status page, webhook alerts, and historical response-time charts.\n\n` +
        `Tip: Use PortiAI’s **AI Project Builder** to turn any of these into a structured case study blueprint!`,
      generatedText: '',
      followUpNeeded: false,
      suggestedPrompts: [
        'Help me create a professional case study for my e-commerce project.',
        'Which template is suitable for a Full Stack Developer?',
      ],
    };
  }

  if (/explain\s+.*(rest\s*api|jwt|react|hook|closure|mongodb|sql|docker|async)/.test(q)) {
    return {
      reply:
        `Here is a clear breakdown:\n\n` +
        `- **Core Concept**: Modern web apps separate client UI (React) from server logic (REST APIs over HTTP) using stateless JSON payloads.\n` +
        `- **Authentication (JWT / HTTP-Only Cookies)**: After verifying credentials, the server signs a token so subsequent requests prove identity without storing plain passwords.\n` +
        `- **React Hooks (` + '`useState`, `useEffect`, `useMemo`' + `)**: Let functional components manage state, synchronize side effects cleanly, and avoid unnecessary recalculations.\n\n` +
        `Ask me about any specific concept (e.g., *closures*, *MongoDB indexing*, *Docker*, or *CSS Grid*) and I will explain it with a practical example!`,
      generatedText: '',
      followUpNeeded: false,
      suggestedPrompts: [
        'Explain what skills a frontend developer needs.',
        'Help me prepare for an interview.',
      ],
    };
  }

  // 2. Template Recommendation queries (Template Gallery, Preview, or anywhere)
  if (/\btemplate\b|suitable\s+for|which\s+design/.test(q)) {
    if (/design|ui\/?ux|creative|figma/.test(q)) {
      return {
        reply:
          `Top template recommendations for **UI/UX & Product Designers**:\n\n` +
          `1. **Creative Designer** (*Free*): Warm editorial typography with an image-led asymmetric project grid.\n` +
          `2. **Studio Split** (*Premium · Split + Paper*): Sticky left profile rail beside scrolling visual case studies.\n` +
          `3. **Bubble Blocks** (*Premium · Bento + Glass*): Frosted bento tiles ideal for showcasing Figma prototypes and design systems.\n\n` +
          `Switching templates in PortiAI **always preserves 100% of your existing content, photos, and projects**.`,
        generatedText: '',
        followUpNeeded: false,
        suggestedPrompts: [
          'Will switching templates keep my existing content?',
          'Which template is suitable for a Full Stack Developer?',
        ],
      };
    }
    if (/student|fresher|intern|graduate|campus/.test(q)) {
      return {
        reply:
          `Best templates for **Students & Freshers**:\n\n` +
          `1. **Student Portfolio** (*Free*): Education-first single-column layout tailored for internships and campus placements.\n` +
          `2. **Minimal Developer** (*Free*): Clean project rows with stack tags and GitHub/demo links.\n` +
          `3. **Soft Tiles** (*Premium · Bento + Neumorph*): Approachable modular cards for coursework, skills, and capstone builds.\n\n` +
          `You can start with any Free template today and switch designs anytime without losing a single word!`,
        generatedText: '',
        followUpNeeded: false,
        suggestedPrompts: [
          'What should I write in About Me?',
          'Give me project ideas.',
        ],
      };
    }
    return {
      reply:
        `Recommended templates for a **Full Stack / Software Developer**:\n\n` +
        `1. **Minimal Developer** (*Free*): Crisp engineering layout that puts project architecture, stack chips, and GitHub/Live links front and center.\n` +
        `2. **Dark Professional** (*Free*): High-contrast dark workspace aesthetic with a sticky details column.\n` +
        `3. **Obsidian Column** (*Premium · Stack + Obsidian*): Sleek violet-lit dark glass cards matching PortiAI’s signature aesthetic.\n` +
        `4. **Midnight Ledger / Grid Ledger** (*Premium*): Structured release-note rows or modular bento tiles for multi-project portfolios.\n\n` +
        `Good news: Selecting any template **preserves all your existing portfolio content, photos, and projects**.`,
      generatedText: '',
      followUpNeeded: false,
      suggestedPrompts: [
        'Recommend a template for a UI/UX Designer.',
        'Which free template is best for students and freshers?',
      ],
    };
  }

  // 3. Dashboard "What should I do next?" advisor
  if (/what\s+should\s+i\s+do\s+next|next\s+step|where\s+do\s+i\s+start/.test(q) || (page === 'dashboard' && /help|status|next/.test(q))) {
    const total = Number(pageContext.portfolioCount ?? 0);
    const pub = Number(pageContext.publishedCount ?? 0);
    const score = pageContext.analyzerScore;

    if (total === 0) {
      return {
        reply:
          `Welcome to PortiAI! Here is your fastest path to a live portfolio:\n\n` +
          `1. Click **Create New Portfolio** on your Dashboard (or pick one of the 6 Free templates).\n` +
          `2. Fill in **Basic Information**, **About Me**, **Skills**, and **2–3 Projects** (ask me to draft any section!).\n` +
          `3. Click **Publish Portfolio** to generate your unique \`/p/your-name\` link and **Download Portfolio PDF** anytime!`,
        generatedText: '',
        followUpNeeded: false,
        suggestedPrompts: [
          'Which template is suitable for a Full Stack Developer?',
          'What should I write in About Me?',
        ],
      };
    }

    if (pub === 0 || pageContext.currentPublished === false) {
      return {
        reply:
          `Your portfolio is currently saved as a **Draft** and is not published yet.\n\n` +
          `Recommended next steps:\n` +
          `1. Open the **Portfolio Builder** and verify your **About Me**, **Skills**, and **Projects** (with screenshots & GitHub/live links).\n` +
          `2. Run the **Portfolio Analyzer**${score != null ? ` (current score: **${score}/100**)` : ''} to catch any missing contact or project details.\n` +
          `3. Click **Publish Portfolio** to generate your unique \`/p/your-name\` link, or click **Download Portfolio PDF** to export your styled PDF document!`,
        generatedText: '',
        followUpNeeded: false,
        suggestedPrompts: [
          'How can I improve my portfolio score?',
          'What should I write in About Me?',
          'How do I download my Portfolio PDF?',
        ],
      };
    }

    return {
      reply:
        `Great progress — you have **${pub} published portfolio${pub === 1 ? '' : 's'}** live!\n\n` +
        `Here is how to level it up further:\n` +
        `1. Add **multi-image screenshots** to your top projects via the Media Library.\n` +
        `2. Publish a short technical retrospective in **Blog Studio** explaining how you built your flagship project.\n` +
        `3. Run **Portfolio Analyzer**${score != null ? ` (latest score: **${score}/100**)` : ''}, copy your shareable portfolio link, and click **Download Portfolio PDF** for job applications.`,
      generatedText: '',
      followUpNeeded: false,
      suggestedPrompts: [
        'Help me write a technical blog about React.',
        'How can I improve my portfolio score?',
      ],
    };
  }

  // 4. Portfolio Analyzer score coach
  if (/portfolio\s+score|improve.*score|analyzer|rubric/.test(q) || page === 'analyzer') {
    const score = pageContext.analyzerScore;
    const findings = Array.isArray(pageContext.analyzerFindings) ? pageContext.analyzerFindings.filter(Boolean) : [];
    return {
      reply:
        `${score != null ? `Your current Portfolio Analyzer score is **${score}/100**.\n\n` : ''}` +
        `${
          findings.length
            ? `Priority improvements from your analysis:\n${findings.slice(0, 4).map((f, i) => `${i + 1}. ${f}`).join('\n')}\n\n`
            : `PortiAI scores 7 areas (100 pts total):\n` +
              `1. **Completeness (25 pts)**: Fill Profile, Summary/Bio, Skills, Projects, and Experience/Education.\n` +
              `2. **Project Quality (20 pts)**: Include problem statement, tech tags, screenshots, and live/GitHub URLs.\n` +
              `3. **Summary Clarity (15 pts)** & **Experience/Education Depth (15 pts)**.\n` +
              `4. **Skills Coverage (10 pts)**, **Contact Links (10 pts)**, and **Consistency (5 pts)**.\n\n`
        }` +
        `Open any weak section in the Portfolio Builder and click **Ask Alexa** — I will help strengthen it using your real facts!`,
      generatedText: '',
      followUpNeeded: false,
      suggestedPrompts: [
        'Help me describe this project.',
        'What should I write in About Me?',
      ],
    };
  }

  // 5. AI Project Builder / Case Study coach
  if (/case\s+study|e-?commerce\s+project/.test(q) || (page === 'project-builder' && mode === 'context')) {
    return {
      reply:
        `Let's structure a strong **Engineering Case Study** (for example, an E-Commerce or SaaS build):\n\n` +
        `1. **Problem & Goal**: Who uses it and what bottleneck does it solve (e.g., fast product filtering, cart checkout, inventory sync)?\n` +
        `2. **Architecture & Tech Stack**: Frontend (React/Tailwind), Backend API (Node.js/Express), Database (MongoDB/PostgreSQL), and Auth/Payments.\n` +
        `3. **Key Technical Implementation**: Mention 2–3 real features *you* built (e.g., server-side pagination, JWT/cookie sessions, webhook verification).\n` +
        `4. **Visuals & Proof**: Attach 2–4 UI screenshots + Live Demo & GitHub repository links.\n\n` +
        `Share your project's name, stack, and features — I will write the complete case study description for you!`,
      generatedText: '',
      followUpNeeded: true,
      suggestedPrompts: [
        'Give me project ideas.',
        'What features should I mention?',
      ],
    };
  }

  // 6. Blog Studio technical blog coach
  if (/technical\s+blog|blog\s+about\s+([a-z0-9.+-]+)/i.test(q) || (page === 'blog' && /react|node|javascript|write|blog/i.test(q))) {
    const topicMatch = message.match(/about\s+([A-Za-z0-9.+ -]{2,35})/i);
    const topic = topicMatch ? topicMatch[1].trim() : context.skills?.[0] || 'React';
    const introDraft = `Modern web applications demand predictable state, clean component boundaries, and fast user feedback. In this article, I share practical lessons from building with ${topic}, including architecture patterns, common pitfalls to avoid, and actionable takeaways you can apply in your next project.`;
    return {
      reply:
        `Here is a strong structure for your technical blog post on **${topic}**:\n\n` +
        `- **Suggested Titles**:\n` +
        `  1. *Practical Lessons Learned Building Real Interfaces with ${topic}*\n` +
        `  2. *Structuring Clean, Maintainable ${topic} Components*\n` +
        `  3. *Common ${topic} Pitfalls and How to Avoid Them*\n` +
        `- **Recommended Outline**: 1) Hook & Context → 2) Core Pattern with a Concrete Example → 3) Trade-offs & Edge Cases → 4) Key Takeaways.\n\n` +
        `I also drafted an opening paragraph below that you can copy or insert directly!`,
      generatedText: introDraft,
      followUpNeeded: false,
      suggestedPrompts: [
        'Make it shorter',
        'Expand content',
        'Suggest blog titles.',
      ],
    };
  }

  // 7. Portfolio PDF / Publishing / Sharing questions
  if (/portfolio\s+pdf|download.*pdf|publish.*portfolio|publish.*url|share.*link|copy.*link/.test(q)) {
    return {
      reply:
        `PortiAI makes publishing, downloading, and sharing your portfolio effortless:\n\n` +
        `1. **Publish Portfolio (\`/p/your-slug\`)**: Click **Publish Portfolio** in the Builder, Portfolio Preview, or My Portfolios to generate a unique public URL.\n` +
        `2. **Copy Portfolio Link & View Published Portfolio**: Share your live URL in one click across LinkedIn, resumes, and job applications.\n` +
        `3. **Download Portfolio PDF**: Generates a genuine, multi-page A4 vector PDF preserving your selected template's colors and typography — including About, Skills, Projects, Experience, Education, Certifications, Achievements, and Contact links.`,
      generatedText: '',
      followUpNeeded: false,
      suggestedPrompts: [
        'Alexa, what should I do next?',
        'Which template is suitable for a Full Stack Developer?',
      ],
    };
  }

  if (mode === 'general') {
    return {
      reply:
        `I am **Alexa**, your personal AI assistant across PortiAI! In General Mode, you can ask me to:\n\n` +
        `- Explain how to build a strong **resume** or **self-introduction**\n` +
        `- Share **Frontend / Backend / Full-Stack skill roadmaps**\n` +
        `- Help you prepare for **technical & behavioral interviews**\n` +
        `- Suggest **portfolio project ideas** or explain programming concepts\n` +
        `- Translate **Hindi / Hinglish** notes into crisp professional English\n\n` +
        `What would you like to work on right now?`,
      generatedText: '',
      followUpNeeded: false,
      suggestedPrompts: PAGE_SMART_PROMPTS.general,
    };
  }

  return null;
};

const GUIDED_RESPONSES = {
  profile: `No problem! I'll help you create a professional About Me section.\n\nTell me:\n1. What are you currently studying or working as?\n2. Which technologies or skills do you know?\n3. What kind of career are you interested in?\n\n(You can reply in English, Hindi, or Hinglish!)`,
  skills: `Happy to help organize your Skills section!\n\nHere is a clean approach:\n1. **Technical Skills**: List your programming languages, frameworks, databases, and tools (e.g., React, JavaScript, Node.js, SQL, Git).\n2. **Soft Skills**: Add 2–3 collaboration strengths backed by your projects or roles (e.g., Technical Writing, Code Review, Problem Solving).\n\nTell me the tools and languages you have used, and I will organize them for you!`,
  projects: `Let's write a strong, recruiter-friendly project description!\n\nShare 2–3 quick facts with me:\n1. What is the project called and what problem does it solve?\n2. Which technologies did you use to build it?\n3. What key features did you implement yourself?`,
  experience: `I can help turn your work or internship into clear, impactful responsibilities!\n\nTell me:\n1. Your role title and organization name\n2. What you built, fixed, or maintained day-to-day\n3. Any concrete outcome or improvement you delivered`,
  education: `For your Education section, recruiters look for clarity and relevant highlights:\n\n1. Your degree and field of study (e.g., BCA, B.Tech in CSE)\n2. Institution name and graduation year (or expected year)\n3. Key coursework, CGPA/percentage, or academic societies/hackathons\n\nShare your course details and I'll format a crisp academic highlight for you!`,
  blog: `Let's craft a compelling technical blog post!\n\nTell me:\n1. Which project, bug fix, or technology do you want to write about?\n2. Who is the target reader (students, frontend devs, hiring managers)?\n\nShare your topic and I will suggest titles or draft an engaging introduction!`,
};

const HINGLISH_GUIDED_RESPONSES = {
  profile: `Koi baat nahi. Aapka target role kya hai, aap kaunse skills use karte ho, aur aapne kaunse projects banaye hain? Main aapke liye professional About section likh dungi.`,
  skills: `Koi baat nahi! Aap kaunsi programming languages, frameworks (jaise React, Node.js, Python), aur tools use karte ho? Naam batayein — main aapke Skills section ko Technical aur Soft skills mein clean tarike se organize kar dungi.`,
  projects: `Bilkul! Project ka naam kya hai, woh kya problem solve karta hai, aur aapne usme kaunse technologies aur features banaye hain? Yeh batayein, main aapke liye strong project description likh dungi.`,
  experience: `Koi baat nahi! Aapka role ya internship title, company ka naam, aur aapne wahan kya kaam kiya — yeh 2–3 points mein batayein. Main aapke liye professional Experience points likh dungi.`,
  education: `Zaroor! Aapki degree (jaise B.Tech, BCA, MCA), college ka naam, passing year, aur relevant coursework ya achievements batayein — main aapke liye clean Education summary likh dungi.`,
  blog: `Chaliye ek badhiya technical blog likhte hain! Aap kis topic ya project ke baare mein likhna chahte ho? Main aapke liye titles aur engaging introduction draft kar dungi.`,
};

/**
 * Grounded deterministic Copilot engine used whenever Gemini is not configured
 * on the server or temporarily unreachable. Understands English, Hindi & Hinglish
 * and strictly uses only user-provided facts.
 */
export const runDeterministicCopilot = ({
  message = '',
  mode = 'context',
  page = 'editor',
  action = 'chat',
  section = 'profile',
  field = '',
  fieldLabel = '',
  currentValue = '',
  previousDraft = '',
  history = [],
  pageContext = {},
  context = {},
}) => {
  const smartPrompts =
    mode === 'general'
      ? PAGE_SMART_PROMPTS.general
      : page && page !== 'editor' && PAGE_SMART_PROMPTS[page]
        ? PAGE_SMART_PROMPTS[page]
        : SECTION_SMART_PROMPTS[section] || SECTION_SMART_PROMPTS.profile;

  // 1a. Explain field or Suggest what to add
  if (action === 'explain') {
    const key = field || section;
    const explanation =
      FIELD_EXPLANATIONS[key] ||
      FIELD_EXPLANATIONS[section] ||
      `The **${fieldLabel || section}** area helps visitors quickly understand your verified background, technical capabilities, and real project outcomes.`;
    return {
      reply: `${explanation}\n\nShare 2–3 real facts about yourself and I will draft this field for you!`,
      generatedText: '',
      followUpNeeded: true,
      suggestedPrompts: smartPrompts.slice(0, 3),
    };
  }

  if (action === 'suggest') {
    const missing = [];
    if (!context.title) missing.push('your target role title (e.g., Full Stack Developer)');
    if (!context.skills?.length) missing.push('4–8 core technical skills');
    if (!context.projects?.length) missing.push('at least 2 real projects with tech tags and live/GitHub links');
    if (!context.education?.length && !context.experience?.length) {
      missing.push('your degree/institution or internship experience');
    }
    return {
      reply: missing.length
        ? `Based on your current draft, here is what will strengthen your portfolio most:\n\n${missing.map((m, i) => `${i + 1}. Add ${m}`).join('\n')}\n\nTell me any of these details and I will write them cleanly for you!`
        : `Your core sections look well-populated! Consider adding measurable scope to your project descriptions, uploading gallery screenshots, or publishing a technical post in Blog Studio.`,
      generatedText: '',
      followUpNeeded: false,
      suggestedPrompts: smartPrompts.slice(0, 3),
    };
  }

  // 1b. Handle explicit writing actions (Rewrite, Professional, Shorter, Expand, Grammar, Translate, Regenerate)
  if (action !== 'chat') {
    const sourceText = previousDraft || currentValue || message;
    const transformed = transformExistingDraft(sourceText, action, context);
    const labelMap = {
      rewrite: 'rewritten',
      professional: 'more formal and professional',
      shorter: 'more concise',
      expand: 'expanded with your portfolio context',
      grammar: 'grammar-checked and polished',
      translate: 'translated into professional English',
      regenerate: 'freshly phrased',
    };
    return {
      reply: transformed
        ? `Here is a ${labelMap[action] || 'refined'} version grounded strictly in your details. Review it below before inserting.`
        : `Share a short draft or a few facts first so I can ${action} it accurately without inventing details.`,
      generatedText: transformed,
      followUpNeeded: !transformed,
      suggestedPrompts: smartPrompts.slice(0, 3),
    };
  }

  // 1c. Platform-wide page context & General Personal Assistant queries
  const platformReply = answerPlatformOrGeneralQuery({
    message,
    mode,
    page,
    section,
    field,
    fieldLabel,
    pageContext,
    context,
  });
  if (platformReply) {
    return platformReply;
  }

  // Combine recent user messages in history if the user is answering a guided prompt
  const recentUserFacts = [
    ...history.filter((h) => h.role === 'user').slice(-2).map((h) => h.content),
    message,
  ].join(' ');

  const facts = extractExplicitFacts(message, context);
  const combinedFacts = extractExplicitFacts(recentUserFacts, context);
  const hasUserSuppliedDetails =
    facts.ExplicitSkillsCount > 0 ||
    Boolean(facts.degree && /\b(student|studying|pursuing|graduat|year|bca|mca|b\.?tech|b\.?sc|hoon|hu|हूँ)\b/i.test(message)) ||
    (!isGuidanceQuestion(message) && message.trim().split(/\s+/).length >= 12);

  // 2. Guided follow-up questions when the user asks "what should I write?" without facts
  const hinglishTone = isHinglishMessage(message);
  if (isGuidanceQuestion(message) && !hasUserSuppliedDetails) {
    if (section === 'blog' && /title/i.test(message)) {
      const skillTopic = context.skills?.slice(0, 2).join(' & ') || 'Full-Stack Web Development';
      const projTopic = context.projects?.[0]?.name || 'My Portfolio Project';
      const titles = [
        `Lessons Learned While Building ${projTopic}`,
        `Practical Notes on Working with ${skillTopic}`,
        `How I Structured My ${context.title || 'Developer'} Workflow`,
      ];
      return {
        reply: `Here are blog title ideas tailored to your current portfolio context:`,
        generatedText: titles[0],
        followUpNeeded: false,
        suggestedPrompts: ['Help me write an introduction.', 'Outline 3 sections for this post.'],
      };
    }

    const guidedKey = inferSectionFromMessage(message, section === 'about' ? 'profile' : section);
    const bank = hinglishTone ? HINGLISH_GUIDED_RESPONSES : GUIDED_RESPONSES;
    return {
      reply: bank[guidedKey] || bank.profile,
      generatedText: '',
      followUpNeeded: true,
      suggestedPrompts: hinglishTone
        ? [
            'Main Full Stack Developer hoon aur React, Node.js, MongoDB use karti hoon',
            'Main BCA student hoon aur mujhe React aur JavaScript aata hai',
            ...smartPrompts.slice(0, 1),
          ]
        : smartPrompts.slice(0, 3),
    };
  }

  // 3. Draft content strictly from English / Hindi / Hinglish facts supplied by the user
  const activeFacts = facts.skills.length || facts.degree ? facts : combinedFacts;
  const skillPhrase = joinNatural(activeFacts.skills);

  if (section === 'profile' || section === 'about' || field === 'bio' || field === 'summary') {
    const sentences = [];
    if (activeFacts.degree && (activeFacts.isStudent || /\b(hoon|hu|am a|studying|student)\b/i.test(recentUserFacts))) {
      const interestClause = activeFacts.careerInterest
        ? ` with a strong interest in ${activeFacts.careerInterest}`
        : '';
      sentences.push(`I am a ${activeFacts.degree} student${interestClause}.`);
    } else if (activeFacts.degree) {
      sentences.push(
        `I hold a background in ${activeFacts.degree}${
          activeFacts.careerInterest ? ` and focus on ${activeFacts.careerInterest}` : ''
        }.`
      );
    } else if (activeFacts.careerInterest && /\b(developer|engineer|designer|analyst)\b/i.test(message)) {
      sentences.push(`I am a software professional focused on ${activeFacts.careerInterest}.`);
    } else if (activeFacts.roleTitle) {
      sentences.push(`I work in ${activeFacts.roleTitle}.`);
    } else if (activeFacts.isStudent) {
      sentences.push(
        `I am a student${activeFacts.careerInterest ? ` focused on ${activeFacts.careerInterest}` : ''}.`
      );
    }

    if (skillPhrase) {
      sentences.push(`I have experience working with ${skillPhrase}.`);
    }

    if (context.projects?.[0]?.name && field === 'bio') {
      sentences.push(
        `My project work includes ${context.projects[0].name}, where I applied practical software engineering principles to build clean, reliable features.`
      );
    }

    if (sentences.length === 0) {
      // If user typed custom English sentences directly, polish them without adding claims
      if (currentValue || message.length > 20) {
        const cleaned = transformExistingDraft(currentValue || message, 'professional', context);
        return {
          reply: `I polished your note into a clean ${fieldLabel || 'profile'} draft while keeping every detail factual. Review it below before inserting.`,
          generatedText: cleaned,
          followUpNeeded: false,
          suggestedPrompts: ['Make it shorter', 'Expand content', 'Make it more professional'],
        };
      }
      return {
        reply: hinglishTone ? HINGLISH_GUIDED_RESPONSES.profile : GUIDED_RESPONSES.profile,
        generatedText: '',
        followUpNeeded: true,
        suggestedPrompts: smartPrompts.slice(0, 3),
      };
    }

    const draftText = sentences.join(' ');
    const sectionLabel = field === 'summary' ? 'Professional Summary' : 'About Me';
    return {
      reply: hinglishTone
        ? `Bahut badhiya! Aapke bataye gaye details ke basis par maine yeh professional **${sectionLabel}** draft taiyaar kiya hai. Aap isse copy kar sakte hain ya seedha field mein insert kar sakte hain:`
        : `Great details! Based strictly on what you shared, I drafted a clean ${sectionLabel} introduction for you. You can copy it, refine it, or insert it into the field after reviewing.`,
      generatedText: draftText,
      followUpNeeded: false,
      suggestedPrompts: ['Make it shorter', 'Make it more professional', 'Expand content'],
    };
  }

  if (section === 'projects') {
    const projectName = context.projects?.[0]?.name || 'this project';
    if (skillPhrase || message.split(/\s+/).length >= 6) {
      const cleanedMsg = message
        .replace(/\b(main|maine|humne|banaya|hai|aur|isme|kiya|tha)\b/gi, ' ')
        .replace(/\s{2,}/g, ' ')
        .trim();
      const base = currentValue
        ? transformExistingDraft(currentValue, 'professional', context)
        : skillPhrase
          ? `Built ${projectName} using ${skillPhrase}, focusing on responsive user workflows, clean component structure, and reliable data handling.`
          : transformExistingDraft(cleanedMsg, 'professional', context);

      return {
        reply: `Here is a clear, structured project description using only your stated stack and details:`,
        generatedText: base,
        followUpNeeded: false,
        suggestedPrompts: ['What features should I mention?', 'Make it shorter', 'Make it more professional'],
      };
    }
    return {
      reply: GUIDED_RESPONSES.projects,
      generatedText: '',
      followUpNeeded: true,
      suggestedPrompts: smartPrompts.slice(0, 3),
    };
  }

  if (section === 'skills') {
    if (skillPhrase) {
      return {
        reply: `I identified these technical skills from your message: **${skillPhrase}**.\n\nGroup languages & frameworks under **Technical** and collaboration skills under **Soft** for maximum clarity.`,
        generatedText: activeFacts.skills.join(', '),
        followUpNeeded: false,
        suggestedPrompts: smartPrompts.slice(0, 3),
      };
    }
    return {
      reply: GUIDED_RESPONSES.skills,
      generatedText: '',
      followUpNeeded: true,
      suggestedPrompts: smartPrompts.slice(0, 3),
    };
  }

  if (section === 'experience') {
    const baseSource = currentValue || message;
    if (baseSource.trim().split(/\s+/).length >= 5) {
      const drafted = skillPhrase && !currentValue
        ? `Contributed to software development workflows using ${skillPhrase}, collaborating on maintainable implementation and testing.`
        : transformExistingDraft(baseSource, 'professional', context);
      return {
        reply: `Here is a polished responsibility statement based strictly on your input:`,
        generatedText: drafted,
        followUpNeeded: false,
        suggestedPrompts: ['Make it more professional', 'Make it shorter', 'How should I write my achievements?'],
      };
    }
    return {
      reply: GUIDED_RESPONSES.experience,
      generatedText: '',
      followUpNeeded: true,
      suggestedPrompts: smartPrompts.slice(0, 3),
    };
  }

  if (section === 'education') {
    if (activeFacts.degree || currentValue) {
      const drafted = activeFacts.degree
        ? `Pursuing ${activeFacts.degree}${
            skillPhrase ? `, with practical coursework and project work in ${skillPhrase}` : ''
          }.`
        : transformExistingDraft(currentValue || message, 'professional', context);
      return {
        reply: `Here is a concise academic summary grounded in your education details:`,
        generatedText: drafted,
        followUpNeeded: false,
        suggestedPrompts: smartPrompts.slice(0, 3),
      };
    }
    return {
      reply: GUIDED_RESPONSES.education,
      generatedText: '',
      followUpNeeded: true,
      suggestedPrompts: smartPrompts.slice(0, 3),
    };
  }

  if (section === 'blog') {
    const topic = context.blogTitle || message.trim();
    const drafted = currentValue
      ? transformExistingDraft(currentValue, 'professional', context)
      : `In this article, I share practical lessons and implementation notes on ${sanitizeText(topic, 140)}${
          skillPhrase ? ` using ${skillPhrase}` : ''
        }, focusing on clean architecture and real-world trade-offs.`;
    return {
      reply: `Here is a clear blog draft snippet you can review and insert into your article:`,
      generatedText: drafted,
      followUpNeeded: false,
      suggestedPrompts: smartPrompts.slice(0, 3),
    };
  }

  return {
    reply: GUIDED_RESPONSES[section] || GUIDED_RESPONSES.profile,
    generatedText: '',
    followUpNeeded: true,
    suggestedPrompts: smartPrompts.slice(0, 3),
  };
};

/**
 * Runs Alexa (PortiAI Copilot) using Gemini when configured, or falls back cleanly
 * to the deterministic grounded engine when the external AI provider is unavailable.
 */
export async function runAlexaCopilot(payload = {}) {
  const cleanContext = {
    fullName: sanitizeText(payload.context?.fullName, 100),
    title: sanitizeText(payload.context?.title, 140),
    location: sanitizeText(payload.context?.location, 100),
    summary: sanitizeText(payload.context?.summary, 800),
    skills: Array.isArray(payload.context?.skills)
      ? payload.context.skills.slice(0, 30).map((s) => sanitizeText(s, 60)).filter(Boolean)
      : [],
    projects: Array.isArray(payload.context?.projects)
      ? payload.context.projects.slice(0, 5).map((p) => ({
          name: sanitizeText(p?.name, 120),
          description: sanitizeText(p?.description || p?.shortDescription, 600),
          technologies: (p?.technologies || []).slice(0, 12).map((t) => sanitizeText(t, 40)),
        }))
      : [],
    experience: Array.isArray(payload.context?.experience)
      ? payload.context.experience.slice(0, 4).map((e) => ({
          role: sanitizeText(e?.role, 120),
          organization: sanitizeText(e?.organization, 120),
          responsibilities: sanitizeText(e?.responsibilities, 500),
        }))
      : [],
    education: Array.isArray(payload.context?.education)
      ? payload.context.education.slice(0, 4).map((ed) => ({
          institution: sanitizeText(ed?.institution, 120),
          degree: sanitizeText(ed?.degree, 120),
          field: sanitizeText(ed?.field, 120),
        }))
      : [],
    blogTitle: sanitizeText(payload.context?.blogTitle, 140),
  };

  const cleanPageContext = {
    templateId: sanitizeText(payload.pageContext?.templateId, 80),
    templateName: sanitizeText(payload.pageContext?.templateName, 120),
    templateCategory: sanitizeText(payload.pageContext?.templateCategory, 80),
    portfolioCount: Number.isFinite(Number(payload.pageContext?.portfolioCount))
      ? Number(payload.pageContext.portfolioCount)
      : undefined,
    publishedCount: Number.isFinite(Number(payload.pageContext?.publishedCount))
      ? Number(payload.pageContext.publishedCount)
      : undefined,
    draftCount: Number.isFinite(Number(payload.pageContext?.draftCount))
      ? Number(payload.pageContext.draftCount)
      : undefined,
    currentPublished:
      typeof payload.pageContext?.currentPublished === 'boolean'
        ? payload.pageContext.currentPublished
        : undefined,
    publicUrl: sanitizeText(payload.pageContext?.publicUrl, 240),
    analyzerScore:
      payload.pageContext?.analyzerScore != null && Number.isFinite(Number(payload.pageContext.analyzerScore))
        ? Number(payload.pageContext.analyzerScore)
        : null,
    analyzerFindings: Array.isArray(payload.pageContext?.analyzerFindings)
      ? payload.pageContext.analyzerFindings.slice(0, 8).map((f) => sanitizeText(f, 200)).filter(Boolean)
      : [],
    projectTitle: sanitizeText(payload.pageContext?.projectTitle, 140),
    blogTitle: sanitizeText(payload.pageContext?.blogTitle, 140),
  };

  const normalizedArgs = {
    message: sanitizeText(payload.message, 2500),
    mode: payload.mode === 'general' ? 'general' : 'context',
    page: sanitizeText(payload.page || 'editor', 60) || 'editor',
    action: payload.action || 'chat',
    section: payload.section || 'profile',
    field: sanitizeText(payload.field, 80),
    fieldLabel: sanitizeText(payload.fieldLabel, 120),
    currentValue: sanitizeText(payload.currentValue, 2500),
    previousDraft: sanitizeText(payload.previousDraft, 2500),
    history: Array.isArray(payload.history)
      ? payload.history.slice(-8).map((h) => ({
          role: h.role === 'assistant' ? 'assistant' : 'user',
          content: sanitizeText(h.content, 1500),
        }))
      : [],
    pageContext: cleanPageContext,
    context: cleanContext,
  };

  if (!isAiEnabled()) {
    const fallback = runDeterministicCopilot(normalizedArgs);
    return {
      ...fallback,
      assistantName: 'Alexa',
      source: 'fallback',
      model: 'alexa-grounded-assistant',
      aiConfigured: false,
    };
  }

  try {
    const prompt = [
      `Assistant mode: ${normalizedArgs.mode} (current page: ${normalizedArgs.page})`,
      `Active editor section: ${normalizedArgs.section}`,
      `Active field: ${normalizedArgs.fieldLabel || normalizedArgs.field || 'General section'}`,
      `Requested action: ${normalizedArgs.action}`,
      `Page context: ${JSON.stringify(cleanPageContext)}`,
      normalizedArgs.currentValue ? `Current field value:\n"""\n${normalizedArgs.currentValue}\n"""` : '',
      normalizedArgs.previousDraft ? `Previous AI draft:\n"""\n${normalizedArgs.previousDraft}\n"""` : '',
      `User portfolio context (JSON — never invent beyond this + user message):\n${JSON.stringify(cleanContext, null, 2)}`,
      normalizedArgs.history.length
        ? `Recent conversation:\n${normalizedArgs.history.map((m) => `${m.role.toUpperCase()}: ${m.content}`).join('\n')}`
        : '',
      `Latest user message / instruction:\n"""\n${normalizedArgs.message}\n"""`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const { text, model } = await callGemini({
      prompt,
      system: SYSTEM_PROMPT,
      json: true,
      temperature: 0.55,
      maxOutputTokens: 950,
    });

    const parsed = parseJsonFromText(text);
    const validated = copilotOutputSchema.safeParse(parsed);
    if (!validated.success) {
      throw new AiUnavailableError('BAD_RESPONSE', 'Malformed Copilot JSON response');
    }

    return {
      reply: sanitizeText(validated.data.reply, 2200),
      generatedText: sanitizeText(validated.data.generatedText, 3000),
      followUpNeeded: Boolean(validated.data.followUpNeeded),
      suggestedPrompts:
        validated.data.suggestedPrompts.length > 0
          ? validated.data.suggestedPrompts.map((s) => sanitizeText(s, 120))
          : (SECTION_SMART_PROMPTS[normalizedArgs.section] || SECTION_SMART_PROMPTS.profile).slice(0, 3),
      assistantName: 'Alexa',
      source: 'ai',
      model,
      aiConfigured: true,
    };
  } catch {
    const fallback = runDeterministicCopilot(normalizedArgs);
    return {
      ...fallback,
      assistantName: 'Alexa',
      source: 'fallback',
      model: 'alexa-grounded-assistant',
      aiConfigured: isAiEnabled(),
      fallbackNotice:
        'External AI provider was temporarily unavailable — Alexa generated this response using PortiAI’s grounded assistant.',
    };
  }
}
