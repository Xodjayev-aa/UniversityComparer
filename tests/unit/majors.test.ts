import { describe, expect, it } from 'vitest';
import {
  MAJORS,
  MAJOR_INTERESTS,
  WORK_STYLES,
  explainMajorMatch,
  matchMajors,
  type MajorAnswers,
} from '../../shared/majors';
import { competitionById } from '../../shared/competitions';
import { buildMajorsMarkdown } from '../../src/lib/export';

const answers = (patch: Partial<MajorAnswers>): MajorAnswers => ({
  interests: [],
  style: null,
  subjects: [],
  ...patch,
});

describe('major seed data', () => {
  it('covers at least 12 majors with valid weights, styles and subjects', () => {
    expect(MAJORS.length).toBeGreaterThanOrEqual(12);
    const interestIds = new Set<string>(MAJOR_INTERESTS.map((interest) => interest.id));
    const styleIds = new Set<string>(WORK_STYLES.map((style) => style.id));
    for (const major of MAJORS) {
      for (const id of Object.keys(major.weights)) expect(interestIds.has(id)).toBe(true);
      for (const style of major.styles) expect(styleIds.has(style)).toBe(true);
      expect(major.tryNext.length).toBeGreaterThanOrEqual(2);
      expect(major.tagline.trim()).not.toBe('');
    }
  });

  it('attaches 1–3 real competitions to every major', () => {
    for (const major of MAJORS) {
      expect(major.competitionIds.length).toBeGreaterThanOrEqual(1);
      expect(major.competitionIds.length).toBeLessThanOrEqual(3);
      for (const id of major.competitionIds) expect(competitionById(id), `${major.id} -> ${id}`).not.toBeNull();
    }
  });
});

describe('matchMajors scoring', () => {
  it('returns 2–5 valid, deterministically ordered results', () => {
    const input = answers({ interests: ['coding', 'math-puzzles'], style: 'analyzing', subjects: ['computer-science'] });
    const first = matchMajors(input);
    const second = matchMajors(input);
    expect(first.length).toBeGreaterThanOrEqual(2);
    expect(first.length).toBeLessThanOrEqual(5);
    expect(first.map((match) => match.major.id)).toEqual(second.map((match) => match.major.id));
    const majorIds = new Set(MAJORS.map((major) => major.id));
    for (const match of first) expect(majorIds.has(match.major.id)).toBe(true);
    // Scores are non-increasing.
    const scores = first.map((match) => match.score);
    expect([...scores].sort((a, b) => b - a)).toEqual(scores);
  });

  it('puts coding-heavy majors first for coding + puzzles answers', () => {
    const matches = matchMajors(answers({ interests: ['coding', 'math-puzzles'], style: 'building' }));
    const topIds = matches.slice(0, 2).map((match) => match.major.id);
    expect(topIds).toContain('computer-science');
    expect(matches[0]!.tier).toBe('best');
    expect(matches[0]!.matchedInterests).toContain('coding');
  });

  it('returns [] when nothing recognizable was selected', () => {
    expect(matchMajors(answers({}))).toEqual([]);
    expect(matchMajors(answers({ interests: ['not-a-real-interest'] }))).toEqual([]);
  });

  it('still returns at least two results for a niche single interest', () => {
    const matches = matchMajors(answers({ interests: ['languages'] }));
    expect(matches.length).toBeGreaterThanOrEqual(2);
    expect(matches[0]!.major.id).toBe('writing-languages-humanities');
  });

  it('explains a match using the user’s own selected interest labels', () => {
    const matches = matchMajors(answers({ interests: ['coding', 'robotics'] }));
    const explanation = explainMajorMatch(matches[0]!);
    expect(explanation).toContain('Coding & computers');
    expect(explanation.toLowerCase()).toContain(matches[0]!.major.name.split(' ')[0]!.toLowerCase());
  });
});

describe('buildMajorsMarkdown', () => {
  it('includes answers, majors, and competition links', () => {
    const input = answers({ interests: ['coding'], style: 'building', subjects: ['computer-science'] });
    const markdown = buildMajorsMarkdown(matchMajors(input), input);
    expect(markdown).toContain('Coding & computers');
    expect(markdown).toContain('Computer Science');
    expect(markdown).toContain('https://usaco.org/');
    expect(markdown).toContain('Try before you commit');
  });
});
