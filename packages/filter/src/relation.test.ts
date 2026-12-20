import { describe, expect, it } from 'vitest';
import type { ClassifierModel } from './model.js';
import { relateMany } from './relation.js';

function replying(reply: string | Error): ClassifierModel & { users: string[] } {
  const users: string[] = [];
  return {
    name: 'test',
    users,
    async complete(request) {
      users.push(request.user);
      if (reply instanceof Error) {
        throw reply;
      }
      return reply;
    },
  };
}

describe('relateMany', () => {
  it('reads one result per new fact, matched by number', async () => {
    const model = replying(
      'Sure: {"results": [{"new": 2, "relation": "same", "earlier": 1}, {"new": 1, "relation": "updates", "earlier": 2}]}',
    );
    const result = await relateMany(
      model,
      ['Moved to Delhi', "Doesn't eat meat"],
      ['Is vegetarian', 'Lives in Pune'],
    );
    expect(result).toEqual([
      { relation: 'updates', earlier: 1 },
      { relation: 'same', earlier: 0 },
    ]);
    expect(model.users[0]).toBe(
      "EARLIER 1: Is vegetarian\nEARLIER 2: Lives in Pune\n\nNEW 1: Moved to Delhi\nNEW 2: Doesn't eat meat",
    );
  });

  it('keeps both facts on any failure, odd reply or number that names nothing', async () => {
    const one = ['Moved to Delhi'];
    const earlier = ['Lives in Pune'];
    const separate = [{ relation: 'separate' }];
    expect(await relateMany(replying(new Error('down')), one, earlier)).toEqual(separate);
    expect(await relateMany(replying('no idea'), one, earlier)).toEqual(separate);
    expect(
      await relateMany(
        replying('{"results":[{"new":1,"relation":"updates","earlier":7}]}'),
        one,
        earlier,
      ),
    ).toEqual(separate);
    expect(
      await relateMany(
        replying('{"results":[{"new":1,"relation":"replace","earlier":1}]}'),
        one,
        earlier,
      ),
    ).toEqual(separate);
  });

  it("never ties a fact to another fact's answer when an entry is missing", async () => {
    const model = replying(
      '{"results":[{"new":1,"relation":"separate"},{"new":3,"relation":"updates","earlier":2}]}',
    );
    const result = await relateMany(
      model,
      ['Likes tea', 'Has a cat', 'Moved to Delhi'],
      ['Has a dog', 'Lives in Pune'],
    );
    expect(result).toEqual([
      { relation: 'separate' },
      { relation: 'separate' },
      { relation: 'updates', earlier: 1 },
    ]);
  });

  it('reads an unnumbered reply by position only when it has one entry per fact', async () => {
    const earlier = ['Lives in Pune'];
    const two = ['Moved to Delhi', 'Likes tea'];
    expect(
      await relateMany(
        replying('{"results":[{"relation":"updates","earlier":1},{"relation":"separate"}]}'),
        two,
        earlier,
      ),
    ).toEqual([{ relation: 'updates', earlier: 0 }, { relation: 'separate' }]);
    expect(
      await relateMany(replying('{"results":[{"relation":"updates","earlier":1}]}'), two, earlier),
    ).toEqual([{ relation: 'separate' }, { relation: 'separate' }]);
  });

  it('asks nothing when there is nothing earlier', async () => {
    const model = replying('{}');
    expect(await relateMany(model, ['Moved to Delhi'], [])).toEqual([{ relation: 'separate' }]);
    expect(model.users).toHaveLength(0);
  });
});
