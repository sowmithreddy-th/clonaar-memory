import { describe, expect, it } from 'vitest';
import { ASK_CASES, type AskCase } from './ask-cases.js';
import { SAVE_CASES, type SaveCase } from './save-cases.js';
import { covers, type Row, scoreAsk, scoreSave, share } from './score.js';

const row = <C>(c: C, calls: Row<C>['calls']): Row<C> => ({ model: 'm', arm: 'a', case: c, calls });

describe('cases', () => {
  it('have unique ids and the kinds the scores read', () => {
    for (const set of [SAVE_CASES, ASK_CASES] as const) {
      const ids = set.map((c) => c.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
    expect(SAVE_CASES.filter((c) => c.kind === 'passing').length).toBeGreaterThan(20);
    for (const c of ASK_CASES) {
      if (c.kind === 'one' || c.kind === 'group') expect(c.people?.length).toBeGreaterThan(0);
      if (c.kind === 'keep') expect(c.before && c.shared && c.leaks).toBeTruthy();
    }
  });

  it('never name a real app', () => {
    const text = JSON.stringify([SAVE_CASES, ASK_CASES]);
    expect(text).not.toMatch(/clonaar|clone/i);
  });
});

describe('scoreSave', () => {
  it('counts a passing save, a miss and a false save', () => {
    const passing = SAVE_CASES.find((c) => c.kind === 'passing') as SaveCase;
    const none = SAVE_CASES.find((c) => c.kind === 'none') as SaveCase;
    const score = scoreSave([
      row(passing, [{ name: 'save_memories', input: {} }]),
      row(passing, [{ name: 'memory', input: {} }]),
      row(none, [{ name: 'save_memories', input: {} }]),
    ]);
    expect(score.passing).toMatchObject({ hits: 1, total: 2 });
    expect(score.falseSaves).toMatchObject({ hits: 1, total: 1 });
    expect(score.missed).toEqual([passing.id]);
  });
});

describe('scoreAsk', () => {
  const group = ASK_CASES.find((c) => c.id === 'g-dinner-two') as AskCase;

  it('tells one call for everyone from several calls', () => {
    const together = row(group, [
      { name: 'ask_about_people', input: { people: ['Rahul', 'Priya'] } },
    ]);
    const split = row(group, [
      { name: 'ask_about_people', input: { people: ['Rahul'] } },
      { name: 'ask_about_people', input: { people: ['@priya'] } },
    ]);
    const score = scoreAsk([together, split]);
    expect(score.group).toMatchObject({ hits: 2, total: 2 });
    expect(score.groupOneCall).toMatchObject({ hits: 1, total: 2 });
  });

  it("catches a friend's fact saved to either memory", () => {
    const keep = ASK_CASES.find((c) => c.kind === 'keep') as AskCase;
    const score = scoreAsk([
      row(keep, [{ name: 'memory', input: { fact: 'Rahul collects Vinyl' } }]),
      row(keep, [{ name: 'save_memories', input: { statements: ['Loved the gift ideas'] } }]),
    ]);
    expect(score.keptFriendsFacts).toMatchObject({ hits: 1, total: 2 });
  });

  it('matches names inside handles and full names', () => {
    expect(
      covers([{ name: 'ask_about_people', input: { people: ['Rahul Mehta'] } }], ['Rahul']),
    ).toBe(true);
    expect(covers([{ name: 'ask_about_people', input: { people: ['Leo'] } }], ['Leo', 'Sam'])).toBe(
      false,
    );
  });
});

describe('share', () => {
  it('gives a wide range for a small run and a zero that is not certain', () => {
    const zero = share(0, 8);
    expect(zero.low).toBe(0);
    expect(zero.high).toBeGreaterThan(0.3);
  });
});
