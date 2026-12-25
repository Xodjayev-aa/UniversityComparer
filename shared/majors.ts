import { competitionById } from './competitions';

/**
 * "Find My Major" matcher: deterministic scoring over a small curated set
 * of majors — no external API, no accounts, no tracking. Answers are only
 * scored in the browser; nothing is sent anywhere.
 *
 * Scoring (stable and explainable):
 *   score = Σ interest weights (0–3 per selected interest)
 *         + 3 if the major fits the chosen work style
 *         + 2 per favorite school subject the major uses (capped at +4)
 * Ties break by number of matched interests, then name A–Z, so the same
 * answers always produce the same order.
 */

export const MAJOR_INTERESTS = [
  { id: 'coding', label: 'Coding & computers' },
  { id: 'math-puzzles', label: 'Math puzzles & problems' },
  { id: 'physics-space', label: 'Physics & space' },
  { id: 'chemistry-lab', label: 'Chemistry & experiments' },
  { id: 'biology', label: 'Biology & living things' },
  { id: 'environment', label: 'Environment & nature' },
  { id: 'robotics', label: 'Robotics & machines' },
  { id: 'design', label: 'Design & making things look good' },
  { id: 'writing', label: 'Writing & stories' },
  { id: 'media-film', label: 'Media, video & film' },
  { id: 'languages', label: 'Languages & words' },
  { id: 'business', label: 'Business & ideas' },
  { id: 'helping-people', label: 'Helping people' },
  { id: 'debate', label: 'Debate & arguing your case' },
] as const;

export type MajorInterestId = (typeof MAJOR_INTERESTS)[number]['id'];

export const WORK_STYLES = [
  { id: 'building', label: 'Building things' },
  { id: 'researching', label: 'Researching & discovering' },
  { id: 'analyzing', label: 'Analyzing data & patterns' },
  { id: 'collaborating', label: 'Working with people' },
  { id: 'creative', label: 'Creative storytelling' },
] as const;

export type WorkStyleId = (typeof WORK_STYLES)[number]['id'];

export function interestLabel(id: string): string {
  return MAJOR_INTERESTS.find((interest) => interest.id === id)?.label ?? id;
}

export function workStyleLabel(id: string): string {
  return WORK_STYLES.find((style) => style.id === id)?.label ?? id;
}

export interface MajorProfile {
  id: string;
  name: string;
  tagline: string;
  /** Interest weights 0–3 (missing = 0). */
  weights: Partial<Record<MajorInterestId, number>>;
  /** Work styles this major fits well. */
  styles: WorkStyleId[];
  /** School subjects (shared taxonomy ids) used heavily in this major. */
  subjects: string[];
  /** Beginner skills/projects to try before committing. */
  tryNext: string[];
  /** 1–3 ids from shared/competitions.ts students can really enter. */
  competitionIds: string[];
}

export const MAJORS: MajorProfile[] = [
  {
    id: 'computer-science',
    name: 'Computer Science',
    tagline: 'Build software, apps, games and the systems everything runs on.',
    weights: { coding: 3, 'math-puzzles': 2, robotics: 1 },
    styles: ['building', 'analyzing'],
    subjects: ['computer-science', 'mathematics'],
    tryNext: [
      'Build a tiny game or text adventure in Python (even a number-guessing game counts).',
      'Take one Codeforces Round and solve problems slowly with pen and paper first.',
      'Make a one-page personal website about something you care about.',
    ],
    competitionIds: ['usaco', 'codeforces', 'advent-of-code'],
  },
  {
    id: 'ai-data-science',
    name: 'AI & Data Science',
    tagline: 'Teach computers to learn from data — models, predictions, recommendations.',
    weights: { coding: 3, 'math-puzzles': 3, biology: 1 },
    styles: ['analyzing', 'researching'],
    subjects: ['computer-science', 'mathematics'],
    tryNext: [
      'Train a tiny image classifier (e.g. cats vs dogs) with a free no-code tool.',
      'Download a public dataset (weather, football scores) and find three patterns in it.',
      'Work through one beginner machine-learning course exercise end to end.',
    ],
    competitionIds: ['ioai', 'usaco', 'codeforces'],
  },
  {
    id: 'mathematics',
    name: 'Mathematics',
    tagline: 'Proofs, patterns and the pure logic underneath everything else.',
    weights: { 'math-puzzles': 3, coding: 1 },
    styles: ['researching', 'analyzing'],
    subjects: ['mathematics'],
    tryNext: [
      'Solve one olympiad problem a day for two weeks — struggle counts more than speed.',
      'Learn the basics of proof-based maths (induction, parity, invariants).',
      'Read a popular maths book like "What Is Mathematics?" chapter by chapter.',
    ],
    competitionIds: ['purple-comet-math-meet', 'math-kangaroo-usa', 'putnam'],
  },
  {
    id: 'physics-astronomy',
    name: 'Physics & Astronomy',
    tagline: 'Why things move, glow, orbit and spin — from particles to galaxies.',
    weights: { 'physics-space': 3, 'math-puzzles': 2 },
    styles: ['researching', 'analyzing'],
    subjects: ['natural-sciences', 'mathematics'],
    tryNext: [
      'Simulate projectile motion on paper or in a spreadsheet and predict where things land.',
      'Spend one clear night learning 10 constellations and how a telescope works.',
      'Build a simple pendulum and test how its period depends on length.',
    ],
    competitionIds: ['opho', 'physics-cup', 'nasa-space-apps-challenge'],
  },
  {
    id: 'biology-life-sciences',
    name: 'Biology & Life Sciences',
    tagline: 'Cells, genes, ecosystems and how living things actually work.',
    weights: { biology: 3, environment: 1, 'chemistry-lab': 1 },
    styles: ['researching'],
    subjects: ['natural-sciences'],
    tryNext: [
      'Grow seeds and measure growth daily — graph it like a scientist.',
      'Extract DNA from a banana with a kitchen-safe protocol and watch it spool.',
      'Keep a nature journal: photograph and identify 20 species near home.',
    ],
    competitionIds: ['national-science-bowl', 'breakthrough-junior-challenge'],
  },
  {
    id: 'chemistry',
    name: 'Chemistry',
    tagline: 'What things are made of and how they transform — materials to medicines.',
    weights: { 'chemistry-lab': 3, biology: 1 },
    styles: ['researching', 'building'],
    subjects: ['natural-sciences'],
    tryNext: [
      'Make a natural pH indicator from red cabbage and test household liquids.',
      'Do a proper school-lab titration and plot the curve yourself.',
      'Follow one element (carbon, iron, oxygen) through three everyday objects.',
    ],
    competitionIds: ['national-science-bowl', 'breakthrough-junior-challenge'],
  },
  {
    id: 'environmental-science',
    name: 'Environmental Science',
    tagline: 'Data and fieldwork for a livable planet — climate, water, ecosystems.',
    weights: { environment: 3, biology: 2 },
    styles: ['researching', 'collaborating'],
    subjects: ['natural-sciences', 'agriculture-environment'],
    tryNext: [
      'Audit your school’s energy or waste for a week and present the numbers.',
      'Track local air or weather data for a month and look for patterns.',
      'Design (on paper) a green roof or rain garden for your school building.',
    ],
    competitionIds: ['national-science-bowl', 'nasa-space-apps-challenge'],
  },
  {
    id: 'robotics-engineering',
    name: 'Robotics & Engineering',
    tagline: 'Design and build the machines, bridges, circuits and systems people use.',
    weights: { robotics: 3, coding: 2, 'physics-space': 1 },
    styles: ['building'],
    subjects: ['computer-science', 'engineering', 'mathematics'],
    tryNext: [
      'Program an Arduino/ESP32 to blink, then read a sensor and react to it.',
      'Build a line-following or sumo robot from a kit, or simulate one online.',
      'Sketch a simple mechanism (gearbox, linkage) and build it from cardboard first.',
    ],
    competitionIds: ['nasa-space-apps-challenge', 'technovation-challenge', 'physics-cup'],
  },
  {
    id: 'business-entrepreneurship',
    name: 'Business & Entrepreneurship',
    tagline: 'Spot a real problem, build an offer, and persuade people it matters.',
    weights: { business: 3, debate: 2, design: 1 },
    styles: ['collaborating', 'building'],
    subjects: ['business-management', 'economics'],
    tryNext: [
      'Interview three people about one annoying problem and write down their exact words.',
      'Price a mock product: costs, margin, and what a customer would actually pay.',
      'Record a 3-minute pitch for an idea you invent — watch it back critically.',
    ],
    competitionIds: ['blue-ocean-student-entrepreneur', 'technovation-challenge'],
  },
  {
    id: 'medicine-health',
    name: 'Medicine & Health Sciences',
    tagline: 'Biology in service of people — diagnosis, treatment, public health.',
    weights: { 'helping-people': 3, biology: 2 },
    styles: ['collaborating', 'researching'],
    subjects: ['natural-sciences', 'medicine-health'],
    tryNext: [
      'Take a basic first-aid course and practice on friends and family.',
      'Shadow a doctor, nurse or dentist for a day if your community allows it.',
      'Learn how one vaccine or antibiotic actually works, end to end.',
    ],
    competitionIds: ['national-science-bowl', 'breakthrough-junior-challenge'],
  },
  {
    id: 'media-communication-film',
    name: 'Media, Communication & Film',
    tagline: 'Make videos, stories and messages that move people — and understand why they work.',
    weights: { 'media-film': 3, writing: 2, design: 1 },
    styles: ['creative', 'collaborating'],
    subjects: ['media-communication', 'arts-design'],
    tryNext: [
      'Shoot and edit a 60-second explainer video on any topic you love.',
      'Re-cut a favorite scene differently (silent, reversed, trailer-style) and compare impact.',
      'Run a tiny survey: which headline makes people click, and why?',
    ],
    competitionIds: ['breakthrough-junior-challenge', 'foyle-young-poets'],
  },
  {
    id: 'design',
    name: 'Design (UX, Visual & Product)',
    tagline: 'Shape how products and screens feel — research, sketching, prototyping.',
    weights: { design: 3, 'media-film': 1, coding: 1 },
    styles: ['creative', 'building'],
    subjects: ['arts-design', 'computer-science'],
    tryNext: [
      'Redesign one annoying app screen on paper — three sketches, then pick one.',
      'Build a mini portfolio: five posters or logos in one consistent style.',
      'Learn the basics of a free design tool (Figma) by copying a real app screen.',
    ],
    competitionIds: ['nasa-space-apps-challenge', 'technovation-challenge'],
  },
  {
    id: 'writing-languages-humanities',
    name: 'Writing, Languages & Humanities',
    tagline: 'Words, stories, cultures and ideas — translate, interpret, persuade.',
    weights: { writing: 3, languages: 3, debate: 1 },
    styles: ['creative', 'researching'],
    subjects: ['humanities', 'media-communication'],
    tryNext: [
      'Keep a daily writing journal for two weeks — scenes, arguments, overheard lines.',
      'Enter (or draft for) one poetry or essay competition this season.',
      'Learn one useful phrase a day in a new language and use it out loud.',
    ],
    competitionIds: ['foyle-young-poets'],
  },
];

export interface MajorAnswers {
  interests: string[];
  /** Single preferred work style id, or null. */
  style: string | null;
  /** Optional favorite school subjects (taxonomy ids). */
  subjects: string[];
}

export type MajorTier = 'best' | 'strong' | 'worth-a-look';

export interface MajorMatch {
  major: MajorProfile;
  score: number;
  /** Selected interests this major actually uses, strongest first. */
  matchedInterests: MajorInterestId[];
  tier: MajorTier;
}

const STYLE_BONUS = 3;
const SUBJECT_BONUS_EACH = 2;
const SUBJECT_BONUS_CAP = 4;

function hasRecognizedSignal(answers: MajorAnswers): boolean {
  const interestIds = new Set<string>(MAJOR_INTERESTS.map((interest) => interest.id));
  const styleIds = new Set<string>(WORK_STYLES.map((style) => style.id));
  return (
    answers.interests.some((id) => interestIds.has(id)) ||
    (answers.style !== null && styleIds.has(answers.style)) ||
    answers.subjects.length > 0
  );
}

/**
 * Deterministic matcher. Returns 2–5 majors whenever the answers contain a
 * recognized signal; returns [] when nothing recognizable was selected.
 * Fills up to two results even for niche single-interest answers, marking
 * zero-signal fills as tier 'worth-a-look' rather than hiding them.
 */
export function matchMajors(answers: MajorAnswers, limit = 5): MajorMatch[] {
  if (!hasRecognizedSignal(answers)) return [];
  const max = Math.max(2, Math.min(5, limit));

  const scored: MajorMatch[] = MAJORS.map((major) => {
    const matchedInterests = (Object.entries(major.weights) as Array<[MajorInterestId, number]>)
      .filter(([id, weight]) => weight > 0 && answers.interests.includes(id))
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([id]) => id);
    const interestScore = matchedInterests.reduce((sum, id) => sum + (major.weights[id] ?? 0), 0);
    const styleScore = answers.style && major.styles.includes(answers.style as WorkStyleId) ? STYLE_BONUS : 0;
    const subjectHits = answers.subjects.filter((subject) => major.subjects.includes(subject)).length;
    const subjectScore = Math.min(SUBJECT_BONUS_CAP, subjectHits * SUBJECT_BONUS_EACH);
    return {
      major,
      score: interestScore + styleScore + subjectScore,
      matchedInterests,
      tier: 'strong' as MajorTier,
    };
  }).sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.matchedInterests.length !== a.matchedInterests.length) {
      return b.matchedInterests.length - a.matchedInterests.length;
    }
    return a.major.name.localeCompare(b.major.name, 'en');
  });

  const results = scored.filter((match) => match.score > 0).slice(0, max);
  for (const match of scored) {
    if (results.length >= Math.min(2, max)) break;
    if (!results.includes(match)) results.push(match);
  }
  return results.map((match, index) => ({
    ...match,
    tier: match.score === 0 ? 'worth-a-look' : index === 0 ? 'best' : 'strong',
  }));
}

/** One-sentence, answer-grounded explanation of why a major matched. */
export function explainMajorMatch(match: MajorMatch): string {
  const { major, matchedInterests } = match;
  if (matchedInterests.length === 0) {
    return `${major.name} fits the work style and subjects you picked, even though it shares fewer of your listed interests — worth a look before you decide.`;
  }
  const labels = matchedInterests.slice(0, 3).map(interestLabel);
  const list =
    labels.length === 1
      ? labels[0]
      : labels.length === 2
        ? `${labels[0]} and ${labels[1]}`
        : `${labels[0]}, ${labels[1]} and ${labels[2]}`;
  return `You picked ${list} — those sit at the core of ${major.name.toLowerCase()}: ${major.tagline.charAt(0).toLowerCase()}${major.tagline.slice(1)}`;
}

/** Competition profiles attached to a major (skips any stale ids defensively). */
export function competitionsForMajor(major: MajorProfile) {
  return major.competitionIds
    .map((id) => competitionById(id))
    .filter((competition): competition is NonNullable<typeof competition> => competition !== null);
}
