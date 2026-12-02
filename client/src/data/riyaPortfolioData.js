/**
 * Centralized sample portfolio data for the Homepage Live Portfolio Preview.
 *
 * Uses a single, consistent professional identity ("Riya Mahra — Full Stack Developer")
 * and portrait asset (`/images/riya-mahra.jpg`) across all 7 portfolio sections.
 */
export const RIYA_PORTFOLIO = {
  name: 'Riya Mahra',
  title: 'Full Stack Developer',
  location: 'Bengaluru, India',
  availability: 'Available for Full-Stack Engineering Roles',
  url: 'portiai.app/p/riya-mahra',
  email: 'riya.mahra@devmail.in',
  photo: '/images/riya-mahra.jpg',
  intro:
    'I design and engineer fast, accessible full-stack web applications with React, JavaScript, Node.js, and MongoDB — turning complex workflows into reliable software.',
  socials: [
    { label: 'GitHub', handle: 'github.com/riyamahra' },
    { label: 'LinkedIn', handle: 'linkedin.com/in/riyamahra' },
    { label: 'X', handle: '@riyamahra_dev' },
  ],
  about: {
    headline: 'Engineering thoughtful interfaces backed by resilient backend systems.',
    paragraphs: [
      'I am a Full Stack Developer with 3+ years of hands-on experience building customer-facing SaaS dashboards, e-commerce engines, and developer tooling from database schema design to responsive frontend polish.',
      'My work focuses on clean API contracts, predictable state management, web accessibility, and measurable runtime performance.',
    ],
    metrics: [
      { value: '3+ yrs', label: 'Full-Stack Experience' },
      { value: '14', label: 'Production Releases' },
      { value: '99.9%', label: 'API Service Uptime' },
    ],
    interests: [
      'Distributed REST & Event APIs',
      'Accessible Design Systems',
      'Database Query Optimization',
      'Cloud-Native CI/CD Pipelines',
    ],
  },
  skillGroups: [
    {
      category: 'Frontend Engineering',
      skills: [
        { name: 'React 18', level: 95 },
        { name: 'JavaScript (ES2024)', level: 94 },
        { name: 'TypeScript', level: 90 },
        { name: 'HTML5 & CSS3 / Tailwind', level: 95 },
      ],
    },
    {
      category: 'Backend & Databases',
      skills: [
        { name: 'Node.js & Express', level: 92 },
        { name: 'MongoDB & Mongoose', level: 91 },
        { name: 'PostgreSQL & Redis', level: 85 },
        { name: 'REST APIs, JWT & Docker', level: 88 },
      ],
    },
  ],
  coreTags: [
    'React',
    'JavaScript',
    'TypeScript',
    'Node.js',
    'Express',
    'MongoDB',
    'HTML5',
    'CSS3',
    'Tailwind CSS',
    'PostgreSQL',
    'Redis',
    'Docker',
    'Git & GitHub Actions',
  ],
  projects: [
    {
      id: 'logitrace',
      name: 'LogiTrace — API Observability Platform',
      role: 'Lead Full Stack Developer',
      thumbnail: '/images/riya-project-analytics.jpg',
      description:
        'Real-time developer analytics dashboard tracking p95 endpoint latency, request throughput, error budgets, and automated incident alerts across microservices.',
      tags: ['React', 'Node.js', 'MongoDB', 'WebSockets', 'Tailwind CSS'],
      liveUrl: 'logitrace.riyamahra.dev',
      repoUrl: 'github.com/riyamahra/logitrace',
    },
    {
      id: 'urbangoods',
      name: 'Urban Goods — Headless Commerce Engine',
      role: 'Full Stack Engineer',
      thumbnail: '/images/riya-project-commerce.jpg',
      description:
        'End-to-end storefront, inventory indexing, live order management, and idempotent payment webhook pipeline with sub-120ms catalog filtering.',
      tags: ['React', 'JavaScript', 'Express', 'MongoDB', 'Redis'],
      liveUrl: 'urbangoods.riyamahra.dev',
      repoUrl: 'github.com/riyamahra/urban-goods',
    },
  ],
  blogPosts: [
    {
      id: 'webhooks',
      title: 'Designing Idempotent Webhook Pipelines in Node.js & MongoDB',
      date: 'Oct 18, 2026',
      readTime: '6 min read',
      category: 'Backend Architecture',
      thumbnail: '/images/riya-project-analytics.jpg',
      excerpt:
        'How cryptographic signature verification, compound unique indexes, and atomic upserts eliminate duplicate payment mutations under concurrent retries.',
    },
    {
      id: 'react-perf',
      title: 'Keeping Real-Time React Dashboards Smooth at 60fps',
      date: 'Sep 06, 2026',
      readTime: '5 min read',
      category: 'Frontend Performance',
      thumbnail: '/images/riya-project-commerce.jpg',
      excerpt:
        'Practical lessons from profiling high-frequency chart updates, memoizing derived selectors, and eliminating layout thrash in production SaaS apps.',
    },
  ],
  timeline: [
    {
      type: 'Experience',
      role: 'Full Stack Developer',
      org: 'Veloce Cloud Systems · Bengaluru',
      period: '2025 — Present',
      detail:
        'Architected customer analytics dashboards in React and Node.js, reducing p95 API latency by 38% and shipping multi-tenant RBAC.',
    },
    {
      type: 'Experience',
      role: 'Software Engineering Intern',
      org: 'StackCraft Labs · Hybrid',
      period: '2024 — 2025',
      detail:
        'Built MongoDB aggregation pipelines, automated REST integration test suites, and accessible React form primitives.',
    },
    {
      type: 'Education',
      role: 'B.Tech in Computer Science & Engineering',
      org: 'National Institute of Technology · 8.92 CGPA',
      period: '2020 — 2024',
      detail:
        'Graduated with First Class Distinction · Winner, National Smart Campus Hackathon & Open-Source Club Maintainer.',
    },
  ],
  achievements: [
    '1st Place — National Full-Stack Product Hackathon (180+ teams)',
    'Maintainer of open-source Express + MongoDB starter kit (1.2k+ GitHub stars)',
  ],
};

export const RIYA_SCENES = [
  { id: 'profile', label: 'Intro', fullLabel: 'Profile' },
  { id: 'about', label: 'About', fullLabel: 'About Me' },
  { id: 'skills', label: 'Skills', fullLabel: 'Skills' },
  { id: 'projects', label: 'Projects', fullLabel: 'Projects' },
  { id: 'blog', label: 'Blog', fullLabel: 'Blog' },
  { id: 'experience', label: 'Timeline', fullLabel: 'Experience & Education' },
  { id: 'contact', label: 'Contact', fullLabel: 'Contact' },
];
