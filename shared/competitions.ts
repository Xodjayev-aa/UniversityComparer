import { foldText } from './text';

/**
 * Competitions & olympiads: a small, curated seed list of mostly-free
 * competitions students can actually enter, with the honesty rules of the
 * rest of UniScope applied:
 *
 * - `feeKind: 'free'` means the organizer charges no entry fee. Travel,
 *   materials or memberships can still cost money — `feeText` says so.
 * - Dates are only stated when the organizer has published them. When the
 *   next edition is unannounced we record the last edition's pattern in
 *   `deadlineText` and leave `deadline` null — never an invented date.
 * - `basis: 'official-source-checked'` means the facts below were read from
 *   the organizer's own pages on `verifiedAt`; `'reported'` means secondary
 *   sources or the well-established annual pattern. Always confirm on the
 *   official site before applying.
 */

export type CompetitionFormat = 'online' | 'offline' | 'hybrid';
export type CompetitionFeeKind = 'free' | 'paid';
export type CompetitionEligibilityKind = 'global' | 'national-team' | 'country-specific';
export type CompetitionAudience = 'primary' | 'middle' | 'high' | 'undergrad' | 'open';
export type CompetitionBasis = 'official-source-checked' | 'reported';

export const COMPETITION_SUBJECTS = [
  { id: 'mathematics', label: 'Mathematics' },
  { id: 'physics', label: 'Physics' },
  { id: 'computer-science', label: 'Computer science' },
  { id: 'artificial-intelligence', label: 'Artificial intelligence' },
  { id: 'space-astronomy', label: 'Space & astronomy' },
  { id: 'natural-sciences', label: 'Natural sciences' },
  { id: 'entrepreneurship', label: 'Entrepreneurship' },
  { id: 'writing-arts', label: 'Writing & arts' },
  { id: 'cybersecurity', label: 'Cybersecurity' },
  { id: 'puzzles-logic', label: 'Puzzles & logic' },
  { id: 'arts-design', label: 'Arts & design' },
] as const;

export type CompetitionSubjectId = (typeof COMPETITION_SUBJECTS)[number]['id'];

export function competitionSubjectLabel(id: string): string {
  return COMPETITION_SUBJECTS.find((subject) => subject.id === id)?.label ?? id;
}

export interface Competition {
  id: string;
  name: string;
  organizer: string;
  /** Official organizer page. */
  url: string;
  subjects: CompetitionSubjectId[];
  format: CompetitionFormat;
  formatNote: string | null;
  feeKind: CompetitionFeeKind;
  /** Plain-language fee explanation (what "free" covers and what it doesn't). */
  feeText: string;
  eligibilityKind: CompetitionEligibilityKind;
  eligibilityNote: string;
  audience: CompetitionAudience[];
  audienceText: string;
  teamText: string;
  /** ISO date (YYYY-MM-DD) of the entry/registration deadline, when published. */
  deadline: string | null;
  opensAt: string | null;
  deadlineText: string;
  blurb: string;
  basis: CompetitionBasis;
  /** Date the facts above were checked (ISO date). */
  verifiedAt: string;
}

export const COMPETITIONS: Competition[] = [
  {
    id: 'purple-comet-math-meet',
    name: 'Purple Comet! Math Meet',
    organizer: 'AwesomeMath',
    url: 'https://purplecomet.org/',
    subjects: ['mathematics'],
    format: 'online',
    formatNote: null,
    feeKind: 'free',
    feeText: 'Free entry (voluntary contributions optional, never required).',
    eligibilityKind: 'global',
    eligibilityNote:
      'Middle-school division: under 16 and up to grade 8. High-school division: under 20 and not yet graduated. Homeschooled and mixed-school teams may enter; an adult supervisor (21+) registers and runs the team clock.',
    audience: ['middle', 'high'],
    audienceText: 'Ages ~11–19 (school divisions)',
    teamText: 'Teams of 1–6 students with an adult supervisor',
    deadline: '2027-04-15',
    opensAt: '2027-02-01',
    deadlineText: 'Registration opens 1 Feb 2027; compete any time during 6–15 April 2027.',
    blurb:
      'A free online team mathematics contest: 20 problems in 60 minutes (middle school) or 30 in 90 minutes (high school), solved together over a 10-day window that fits around your school schedule.',
    basis: 'official-source-checked',
    verifiedAt: '2026-12-25',
  },
  {
    id: 'blue-ocean-student-entrepreneur',
    name: 'Blue Ocean Student Entrepreneur Competition',
    organizer: 'Blue Ocean Competition',
    url: 'https://blueoceancompetition.org/',
    subjects: ['entrepreneurship'],
    format: 'online',
    formatNote: null,
    feeKind: 'free',
    feeText: 'Completely free — registration, the online mini-course, and submission all cost nothing.',
    eligibilityKind: 'global',
    eligibilityNote:
      'Must be enrolled in high school or equivalent (IGCSE/O/A-levels, IB, homeschooled 14–18) when registering; graduating before the deadline is OK. Pitch must be in English.',
    audience: ['high'],
    audienceText: 'High school students worldwide',
    teamText: 'Solo or team up to 5 (mixed schools/countries allowed)',
    deadline: '2027-02-21',
    opensAt: null,
    deadlineText: 'Pitch deadline 21 Feb 2027, 23:59 your local time. Registration is open year-round until then.',
    blurb:
      'Pitch a real business idea in a 3–5 minute video using Blue Ocean Strategy tools. Complete the free mini-course first — every stage is virtual, and winners are announced at a live online finale on 13 May 2027.',
    basis: 'official-source-checked',
    verifiedAt: '2026-12-25',
  },
  {
    id: 'breakthrough-junior-challenge',
    name: 'Breakthrough Junior Challenge',
    organizer: 'Breakthrough Prize Foundation',
    url: 'https://breakthroughjuniorchallenge.org/',
    subjects: ['physics', 'natural-sciences', 'mathematics'],
    format: 'online',
    formatNote: null,
    feeKind: 'free',
    feeText: 'Free to enter. One entry per person; the winner receives a $250,000 college scholarship.',
    eligibilityKind: 'global',
    eligibilityNote:
      'Ages 13 by the start date and not yet 19 by 1 October. Open worldwide except residents of countries under comprehensive U.S. sanctions. Parental permission required for minors.',
    audience: ['middle', 'high'],
    audienceText: 'Ages 13–18',
    teamText: 'Solo — you write and direct the video yourself (friends can help film)',
    deadline: null,
    opensAt: null,
    deadlineText: '2027 dates not announced yet. In 2026 entries ran 11 May → 15 Sep, so plan to film over the summer if the pattern repeats.',
    blurb:
      'Explain a big idea from physics, life sciences or mathematics in a video of two minutes or less (YouTube clock). Entrants peer-score each other’s videos before expert panels take over.',
    basis: 'official-source-checked',
    verifiedAt: '2026-12-25',
  },
  {
    id: 'nasa-space-apps-challenge',
    name: 'NASA International Space Apps Challenge',
    organizer: 'NASA',
    url: 'https://www.spaceappschallenge.org/',
    subjects: ['space-astronomy', 'computer-science', 'arts-design'],
    format: 'hybrid',
    formatNote: 'Choose an in-person local event near you or the virtual Universal Event.',
    feeKind: 'free',
    feeText: 'Free to take part, online or in person.',
    eligibilityKind: 'global',
    eligibilityNote:
      'Open to anyone (coders, scientists, designers, storytellers — no degree or experience needed). Under-18s must be registered by a parent/guardian and accompanied during the event.',
    audience: ['open'],
    audienceText: 'All ages (minors with a guardian)',
    teamText: 'Solo or team up to 6',
    deadline: null,
    opensAt: null,
    deadlineText: '2027 date not announced yet. The 2026 edition ran 14–15 Nov 2026 with registration opening in late August.',
    blurb:
      'The world’s largest space hackathon: build something with open NASA and partner-agency data over one weekend at hundreds of local events worldwide.',
    basis: 'reported',
    verifiedAt: '2026-12-25',
  },
  {
    id: 'foyle-young-poets',
    name: 'Foyle Young Poets of the Year Award',
    organizer: 'The Poetry Society (UK)',
    url: 'https://foyleyoungpoets.org/',
    subjects: ['writing-arts'],
    format: 'online',
    formatNote: 'Online entry (postal entry also accepted).',
    feeKind: 'free',
    feeText: 'Free to enter.',
    eligibilityKind: 'global',
    eligibilityNote:
      'Ages 11–17 on the closing date, UK and international. UK entrants may submit up to 3 poems, international entrants 1. Poems in English, max 40 lines, previously unpublished, no AI-generated text.',
    audience: ['middle', 'high'],
    audienceText: 'Ages 11–17',
    teamText: 'Solo poems (one author each)',
    deadline: null,
    opensAt: null,
    deadlineText: '2027 dates not announced yet. In 2026 the competition opened in April and closed 31 July 2026.',
    blurb:
      'One of the largest poetry competitions for young people: 15 winners and 85 commendations chosen by two high-profile poets, published in an anthology with a year of Poetry Society membership.',
    basis: 'official-source-checked',
    verifiedAt: '2026-12-25',
  },
  {
    id: 'ioai',
    name: 'International Olympiad in Artificial Intelligence (IOAI)',
    organizer: 'IOAI (hosted in Singapore in 2027)',
    url: 'https://ioai-official.org/',
    subjects: ['artificial-intelligence'],
    format: 'offline',
    formatNote: 'National rounds are local/online (varies by country); the international finals are in person in Singapore, 4–10 July 2027.',
    feeKind: 'free',
    feeText:
      'No open-entry fee — selection runs through your country’s national AI olympiad. Finals travel/lodging may cost; many countries fund their team, so ask your national organiser.',
    eligibilityKind: 'national-team',
    eligibilityNote:
      'No direct entry: each country sends one team selected through its national round. National rounds finish by ~1 April 2027.',
    audience: ['high'],
    audienceText: 'High school (typically grades 9–11)',
    teamText: 'National team (selection by your country)',
    deadline: '2027-04-01',
    opensAt: null,
    deadlineText: 'Enter via your country’s national olympiad — national rounds finish by about 1 Apr 2027; finals 4–10 July 2027 in Singapore.',
    blurb:
      'The newest international science olympiad: AI problem-solving and machine-learning challenges, on-site in Singapore with teams from around the world.',
    basis: 'official-source-checked',
    verifiedAt: '2026-12-25',
  },
  {
    id: 'opho',
    name: 'Online Physics Olympiad (OPhO)',
    organizer: 'OPhO (student-run, Physoly)',
    url: 'https://opho.physoly.org/',
    subjects: ['physics'],
    format: 'online',
    formatNote: null,
    feeKind: 'free',
    feeText: 'Free to enter.',
    eligibilityKind: 'global',
    eligibilityNote:
      'High-school students (under 20, not yet at university) form teams of up to 3; undergraduates compete in a separate non-prize division.',
    audience: ['high', 'undergrad'],
    audienceText: 'High school (under 20); separate undergraduate division',
    teamText: 'Teams up to 3',
    deadline: null,
    opensAt: null,
    deadlineText: '2027 dates not announced yet. The 2026 contest ran 21–23 August 2026 as a single round.',
    blurb:
      'Olympiad-level physics in one online round — short answer, long answer and simulation-experiment problems — run by students for students, with 10,000+ competitors from 80+ countries since 2020.',
    basis: 'official-source-checked',
    verifiedAt: '2026-12-25',
  },
  {
    id: 'physics-cup',
    name: 'Physics Cup',
    organizer: 'Tallinn University of Technology (TalTech)',
    url: 'https://physicscup.ee/',
    subjects: ['physics'],
    format: 'online',
    formatNote: null,
    feeKind: 'free',
    feeText: 'Free to enter.',
    eligibilityKind: 'global',
    eligibilityNote:
      'Open worldwide with no country or citizenship restrictions. Two age groups: pre-university (including anyone who qualifies for IPhO) and university (BSc/MSc).',
    audience: ['high', 'undergrad'],
    audienceText: 'Pre-university and university students',
    teamText: 'Solo — submit solutions by email',
    deadline: null,
    opensAt: null,
    deadlineText: 'Monthly problems through the season (a new problem one Sunday a month, a new hint every Sunday). Join the current season on the official site.',
    blurb:
      'Deliberately brutal one-page physics problems — harder than EuPhO/IPhO/APhO, but always with a closed-form solution. Faster correct solutions score more; hints cost points.',
    basis: 'official-source-checked',
    verifiedAt: '2026-12-25',
  },
  {
    id: 'usaco',
    name: 'USA Computing Olympiad (USACO)',
    organizer: 'USACO',
    url: 'https://usaco.org/',
    subjects: ['computer-science'],
    format: 'online',
    formatNote: null,
    feeKind: 'free',
    feeText:
      'Always free — Bronze/Silver/Gold need only a free account. Platinum contests for US students need advance registration and webcam proctoring (still free).',
    eligibilityKind: 'global',
    eligibilityNote:
      'Open to everyone; all participants start in Bronze and are promoted on score. US pre-college students are ranked separately. Generative AI tools are prohibited during contests.',
    audience: ['middle', 'high'],
    audienceText: 'School students (all grades)',
    teamText: 'Solo',
    deadline: '2027-02-22',
    opensAt: '2027-01-08',
    deadlineText: '2026–27 windows: 8–11 Jan, 29 Jan–1 Feb, 19–22 Feb 2027. Platinum pre-registration deadlines are earlier (e.g. 2 Jan for the first contest).',
    blurb:
      'Four algorithmic divisions (Bronze → Platinum) in 4–5 hour online windows. Perfect scores promote you mid-contest; the US Open (13 Mar 2027) and training camp are invitation-only.',
    basis: 'official-source-checked',
    verifiedAt: '2026-12-25',
  },
  {
    id: 'picotctf',
    name: 'picoCTF',
    organizer: 'Carnegie Mellon University CyLab',
    url: 'https://picoctf.org/',
    subjects: ['cybersecurity'],
    format: 'online',
    formatNote: 'Now lives inside CMU’s CyLab Security Academy; old accounts carry over.',
    feeKind: 'free',
    feeText: 'Free to play worldwide; practice challenges (picoGym) stay available year-round.',
    eligibilityKind: 'global',
    eligibilityNote:
      'Anyone 13+ anywhere can compete (under 18 needs parental consent; teams of 1–5). Cash prizes and possible CMU trips are reserved for top US middle/high-school teams.',
    audience: ['middle', 'high', 'undergrad'],
    audienceText: 'Ages 13+',
    teamText: 'Solo or team up to 5',
    deadline: null,
    opensAt: null,
    deadlineText: '2027 dates not announced yet. picoCTF has run in March in recent years, with registration opening in February (2026: 9–19 March).',
    blurb:
      'A friendly, gamified capture-the-flag across cryptography, web exploitation, forensics and more — built to teach real cybersecurity skills legally and safely.',
    basis: 'reported',
    verifiedAt: '2026-12-25',
  },
  {
    id: 'technovation-challenge',
    name: 'Technovation Challenge',
    organizer: 'Technovation',
    url: 'https://technovationchallenge.org/',
    subjects: ['computer-science', 'entrepreneurship'],
    format: 'online',
    formatNote: 'Participate through a local site near you or virtually on your own.',
    feeKind: 'free',
    feeText: 'Free — the competition, curriculum and mentor support cost nothing (donor-funded).',
    eligibilityKind: 'global',
    eligibilityNote:
      'Youth aged 8–18 worldwide, in teams. Two tracks (Girls / Mixed); divisions by the oldest member’s age on 1 Aug 2027: Beginner 8–12, Junior 13–15, Senior 16–18.',
    audience: ['primary', 'middle', 'high'],
    audienceText: 'Ages 8–18',
    teamText: 'Teams (mobile app, web app or AI project)',
    deadline: '2027-03-11',
    opensAt: '2026-10-11',
    deadlineText: 'Register by 11 Mar 2027 (23:59 UTC); submit your project by 5 May 2027, 5pm PDT.',
    blurb:
      'Build a tech solution to a real community problem with your team, learn to code it, and pitch how it could become a business — a season-long project from October to May.',
    basis: 'official-source-checked',
    verifiedAt: '2026-12-25',
  },
  {
    id: 'math-kangaroo-usa',
    name: 'Math Kangaroo (USA)',
    organizer: 'Math Kangaroo USA',
    url: 'https://mathkangaroo.org/',
    subjects: ['mathematics'],
    format: 'offline',
    formatNote: 'Taken at a local in-person test center on contest day (some centers offer online-proctored options).',
    feeKind: 'paid',
    feeText: 'Paid example: $20 per student (regular, to 31 Dec 2026), $35 late (1 Jan–1 Feb 2027), non-refundable. Title I school teams are cheaper. Fees cover the contest only, not prep.',
    eligibilityKind: 'country-specific',
    eligibilityNote:
      'USA and its territories, grades 1–12, competing at your actual school grade level (never below). Other countries run their own Kangaroo organisations with different fees and dates.',
    audience: ['primary', 'middle', 'high'],
    audienceText: 'Grades 1–12',
    teamText: 'Solo at your grade level',
    deadline: '2027-02-01',
    opensAt: '2026-09-15',
    deadlineText: 'Regular registration ($20) closes 31 Dec 2026; late registration ($35) closes 1 Feb 2027. Contest day: Thursday 18 March 2027.',
    blurb:
      'The popular multiple-choice word-problem contest for grades 1–12. Included as the honest paid example in this list: many “free olympiad” funnels charge far more than this.',
    basis: 'official-source-checked',
    verifiedAt: '2026-12-25',
  },
  {
    id: 'advent-of-code',
    name: 'Advent of Code',
    organizer: 'Advent of Code (Eric Wastl)',
    url: 'https://adventofcode.com/',
    subjects: ['computer-science', 'puzzles-logic'],
    format: 'online',
    formatNote: null,
    feeKind: 'free',
    feeText: 'Free to participate (optional supporter merch aside).',
    eligibilityKind: 'global',
    eligibilityNote: 'Open to everyone with an account — no age, school or country rules. Leaderboards are global and private-group based.',
    audience: ['open'],
    audienceText: 'All ages',
    teamText: 'Solo (private leaderboards with friends/classes)',
    deadline: null,
    opensAt: null,
    deadlineText: 'Runs every year from 1 to 12 December. The 2026 edition just finished — put 1 Dec 2027 in your calendar.',
    blurb:
      'Twelve days of programming puzzles in escalating story worlds — a beloved December tradition and a great way to build problem-solving stamina before real olympiads.',
    basis: 'reported',
    verifiedAt: '2026-12-25',
  },
  {
    id: 'imo',
    name: 'International Mathematical Olympiad (IMO)',
    organizer: 'IMO (international finals rotate yearly)',
    url: 'https://www.imo-official.org/',
    subjects: ['mathematics'],
    format: 'offline',
    formatNote: 'Selection happens at home; the international finals are held in person abroad.',
    feeKind: 'free',
    feeText: 'No entry fee via national olympiads. Any local costs are set by your country’s organiser (many fund their team’s travel).',
    eligibilityKind: 'national-team',
    eligibilityNote:
      'No direct entry: each country selects a team of up to 6 through its national mathematical olympiad. Timelines and selection tests are country-specific.',
    audience: ['high'],
    audienceText: 'High school (under 20, not yet at university)',
    teamText: 'Solo route to a national team',
    deadline: null,
    opensAt: null,
    deadlineText: 'Enter through your national olympiad — selection rounds run on country timelines across the school year. Start with your country’s olympiad organisation now.',
    blurb:
      'The flagship: six problems, two days, the best young mathematicians on Earth. Your realistic first step is your national olympiad — which is how every medalist started.',
    basis: 'reported',
    verifiedAt: '2026-12-25',
  },
  {
    id: 'ioi',
    name: 'International Olympiad in Informatics (IOI)',
    organizer: 'IOI (hosted by Hasso Plattner Institute, Potsdam, in 2027)',
    url: 'https://ioi2027.de/',
    subjects: ['computer-science'],
    format: 'offline',
    formatNote: 'National selection at home; finals in person in Potsdam, Germany, 12–19 September 2027.',
    feeKind: 'free',
    feeText: 'No entry fee via national olympiads. Team travel is commonly funded by national organisations — ask yours what is covered.',
    eligibilityKind: 'national-team',
    eligibilityNote:
      'No direct entry: each country sends 4 students selected through its national informatics olympiad/training programme.',
    audience: ['high'],
    audienceText: 'High school students',
    teamText: 'Solo route to a national team of 4',
    deadline: null,
    opensAt: null,
    deadlineText: 'National selection runs through the school year; IOI 2027 finals are 12–19 Sep 2027 in Potsdam, Germany.',
    blurb:
      'Two rounds of three hard algorithmic problems against ~400 students from ~100 countries. USACO Platinum students should look at their national selection process well ahead.',
    basis: 'official-source-checked',
    verifiedAt: '2026-12-25',
  },
  {
    id: 'national-science-bowl',
    name: 'National Science Bowl',
    organizer: 'U.S. Department of Energy',
    url: 'https://science.osti.gov/wdts/nsb',
    subjects: ['natural-sciences', 'mathematics'],
    format: 'offline',
    formatNote: 'School teams compete at regional tournaments (Jan–Mar), then Nationals in Washington, D.C.',
    feeKind: 'free',
    feeText: 'Free to enter (a U.S. DOE program). Regional winners receive an all-expenses-paid trip to the National Finals.',
    eligibilityKind: 'country-specific',
    eligibilityNote:
      'U.S. middle schools (grades 6–8) and high schools (grades 9–12) only; teams of 4 students + 1 alternate with a teacher-coach. Homeschooled teams may enter with documentation; club/community teams may not.',
    audience: ['middle', 'high'],
    audienceText: 'Grades 6–12 (US school teams)',
    teamText: 'School teams of 4 (+ alternate), coach required',
    deadline: null,
    opensAt: '2026-10-05',
    deadlineText: 'Regionals run January–March 2027 and registration closes weeks before each regional — ask a science teacher early. National Finals: 29 Apr–3 May 2027.',
    blurb:
      'Fast-paced buzzer Q&A across biology, chemistry, Earth/space science, energy, physics and math — one of the largest U.S. science competitions, running since 1991.',
    basis: 'official-source-checked',
    verifiedAt: '2026-12-25',
  },
  {
    id: 'codeforces',
    name: 'Codeforces Rounds',
    organizer: 'Codeforces',
    url: 'https://codeforces.com/',
    subjects: ['computer-science', 'puzzles-logic'],
    format: 'online',
    formatNote: null,
    feeKind: 'free',
    feeText: 'Free to compete in every round.',
    eligibilityKind: 'global',
    eligibilityNote: 'Anyone with a free account. Rated rounds place you in a division (1500→2400+) — your rating is your credential.',
    audience: ['open'],
    audienceText: 'All ages (rated divisions by skill)',
    teamText: 'Solo',
    deadline: null,
    opensAt: null,
    deadlineText: 'Rolling — rated rounds run year-round; check the upcoming-rounds calendar for the next one near you.',
    blurb:
      'Weekly-or-so algorithmic contests against the world. The fastest way to develop contest speed for USACO/IOI-style problems, any day of the year.',
    basis: 'reported',
    verifiedAt: '2026-12-25',
  },
  {
    id: 'putnam',
    name: 'William Lowell Putnam Mathematical Competition',
    organizer: 'Mathematical Association of America (MAA)',
    url: 'https://maa.org/putnam/',
    subjects: ['mathematics'],
    format: 'offline',
    formatNote: 'Sat in person at your own university under a faculty supervisor.',
    feeKind: 'free',
    feeText: 'Free to enter through your institution (your university registers; there is no per-student fee).',
    eligibilityKind: 'country-specific',
    eligibilityNote:
      'Actively enrolled undergraduates (no bachelor’s degree yet, maximum 4 participations) at institutions in the U.S., Canada or Mexico. Citizenship is not restricted.',
    audience: ['undergrad'],
    audienceText: 'Undergraduate students',
    teamText: 'Solo (with separate university team ranking)',
    deadline: null,
    opensAt: null,
    deadlineText: 'Held on the first Saturday of December each year; the 87th ran 5 Dec 2026, so the 88th is expected early December 2027. Register via your university’s Putnam supervisor from September.',
    blurb:
      'The legendary undergraduate exam: 12 problems, two 3-hour sessions, famously hard — most students solve zero or one. A rite of passage for maths undergrads.',
    basis: 'official-source-checked',
    verifiedAt: '2026-12-25',
  },
];

export type CompetitionStatus = 'open' | 'closing-soon' | 'upcoming' | 'tbd' | 'closed';

export interface CompetitionTiming {
  status: CompetitionStatus;
  /** Days from `today` until the deadline (negative once passed); null when no deadline is published. */
  daysLeft: number | null;
}

function parseIsoDay(iso: string): number {
  const date = new Date(`${iso}T00:00:00Z`);
  return Number.isFinite(date.getTime()) ? date.getTime() : Number.NaN;
}

function startOfDayUtc(date: Date): number {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

/**
 * Where a competition stands relative to `today` (injectable for tests).
 * `closing-soon` = deadline within 30 days. No published deadline → `tbd`
 * (dates not announced / rolling), never a guessed status.
 */
export function competitionTiming(competition: Competition, today: Date = new Date()): CompetitionTiming {
  const now = startOfDayUtc(today);
  if (competition.opensAt) {
    const opens = parseIsoDay(competition.opensAt);
    if (Number.isFinite(opens) && now < opens) return { status: 'upcoming', daysLeft: null };
  }
  if (!competition.deadline) return { status: 'tbd', daysLeft: null };
  const deadline = parseIsoDay(competition.deadline);
  if (!Number.isFinite(deadline)) return { status: 'tbd', daysLeft: null };
  const daysLeft = Math.round((deadline - now) / 86_400_000);
  if (daysLeft < 0) return { status: 'closed', daysLeft };
  if (daysLeft <= 30) return { status: 'closing-soon', daysLeft };
  return { status: 'open', daysLeft };
}

export interface CompetitionFilterValues {
  query: string;
  subject: string;
  format: string;
  fee: string;
  audience: string;
  eligibility: string;
  sort: 'deadline' | 'name';
}

export const EMPTY_COMPETITION_FILTERS: CompetitionFilterValues = {
  query: '',
  subject: '',
  format: '',
  fee: '',
  audience: '',
  eligibility: '',
  sort: 'deadline',
};

export function filterCompetitions(
  list: Competition[],
  filters: CompetitionFilterValues,
  today: Date = new Date(),
): Competition[] {
  const query = foldText(filters.query.trim());
  const matched = list.filter((competition) => {
    if (filters.subject && !competition.subjects.includes(filters.subject as CompetitionSubjectId)) return false;
    if (filters.format && competition.format !== filters.format) return false;
    if (filters.fee && competition.feeKind !== filters.fee) return false;
    if (filters.audience && !competition.audience.includes(filters.audience as CompetitionAudience)) return false;
    if (filters.eligibility && competition.eligibilityKind !== filters.eligibility) return false;
    if (query) {
      const haystack = foldText(
        [
          competition.name,
          competition.organizer,
          competition.blurb,
          competition.audienceText,
          ...competition.subjects.map(competitionSubjectLabel),
        ].join(' '),
      );
      if (!haystack.includes(query)) return false;
    }
    return true;
  });

  if (filters.sort === 'name') {
    return [...matched].sort((a, b) => a.name.localeCompare(b.name, 'en'));
  }
  // Deadline soonest first; competitions without a published deadline last.
  return [...matched].sort((a, b) => {
    const aDeadline = a.deadline ? parseIsoDay(a.deadline) : Number.POSITIVE_INFINITY;
    const bDeadline = b.deadline ? parseIsoDay(b.deadline) : Number.POSITIVE_INFINITY;
    if (aDeadline !== bDeadline) return aDeadline - bDeadline;
    return a.name.localeCompare(b.name, 'en');
  });
}

export function competitionById(id: string): Competition | null {
  return COMPETITIONS.find((competition) => competition.id === id) ?? null;
}
