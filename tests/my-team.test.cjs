const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, '../utils/my-team.ts'), 'utf8');
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

const mod = { exports: {} };
new Function('exports', 'module', code)(mod.exports, mod);
const {
  normalizeManagerId,
  isValidManagerId,
  normalizeMyTeamSelection,
  parseMyTeamStorage,
  serializeMyTeamSelection,
  toMyTeamSelection,
  decideMyTeamEntry,
  MY_TEAM_STORAGE_KEY,
} = mod.exports;

test('normalizeManagerId accepts digits and strips leading zeros', () => {
  assert.equal(normalizeManagerId('123456'), '123456');
  assert.equal(normalizeManagerId('00123'), '123');
  assert.equal(normalizeManagerId(' 42 '), '42');
  assert.equal(normalizeManagerId(700), '700');
});

test('normalizeManagerId rejects invalid or unsafe values', () => {
  for (const value of ['', '  ', '0', '00', '-5', '12.5', 'abc', '12a', null, undefined, {}, [], true]) {
    assert.equal(normalizeManagerId(value), null, `expected ${JSON.stringify(value)} to be rejected`);
  }
  assert.equal(normalizeManagerId('9007199254740993'), null);
});

test('isValidManagerId matches normalization', () => {
  assert.equal(isValidManagerId('1'), true);
  assert.equal(isValidManagerId(0), false);
  assert.equal(isValidManagerId('x'), false);
});

test('normalizeMyTeamSelection reads objects and bare id strings', () => {
  assert.deepEqual(normalizeMyTeamSelection({ id: '123', teamName: '  Cheese XI  ', managerName: ' Jo Bloggs ' }), {
    id: '123',
    teamName: 'Cheese XI',
    managerName: 'Jo Bloggs',
    savedAt: '',
  });

  assert.equal(normalizeMyTeamSelection('456').id, '456');
  assert.equal(normalizeMyTeamSelection({ id: 789 }).teamName, '');
});

test('normalizeMyTeamSelection rejects values without a usable id', () => {
  for (const value of [null, undefined, 'abc', { teamName: 'No id' }, { id: 0 }, 5, []]) {
    assert.equal(normalizeMyTeamSelection(value), null, `expected ${JSON.stringify(value)} to be rejected`);
  }
});

test('parseMyTeamStorage supports the JSON object and legacy bare id', () => {
  const stored = JSON.stringify({ id: '321', teamName: 'Saved FC', managerName: 'Alex' });
  assert.deepEqual(parseMyTeamStorage(stored), { id: '321', teamName: 'Saved FC', managerName: 'Alex', savedAt: '' });
  assert.equal(parseMyTeamStorage('654').id, '654');
});

test('parseMyTeamStorage ignores missing, malformed and invalid values', () => {
  for (const value of [null, undefined, '', '   ', '{not json', '{"teamName":"No id"}', '"abc"']) {
    assert.equal(parseMyTeamStorage(value), null, `expected ${JSON.stringify(value)} to be ignored`);
  }
});

test('serializeMyTeamSelection round-trips through parseMyTeamStorage', () => {
  const selection = { id: '42', teamName: 'Rovers', managerName: 'Sam', savedAt: '2026-12-14T00:00:00.000Z' };
  assert.deepEqual(parseMyTeamStorage(serializeMyTeamSelection(selection)), selection);
});

test('toMyTeamSelection builds a snapshot from a manager payload', () => {
  const selection = toMyTeamSelection(
    { id: 12, name: '  Dream Team ', player_first_name: 'Ash', player_last_name: 'Kumar' },
    '12',
    '2026-12-14T00:00:00.000Z'
  );
  assert.deepEqual(selection, {
    id: '12',
    teamName: 'Dream Team',
    managerName: 'Ash Kumar',
    savedAt: '2026-12-14T00:00:00.000Z',
  });
  assert.equal(toMyTeamSelection({}, '0'), null);
});

test('exposes a stable storage key', () => {
  assert.equal(MY_TEAM_STORAGE_KEY, 'myTeam');
});

test('decideMyTeamEntry opens the explicit selection on repeat visits', () => {
  assert.deepEqual(
    decideMyTeamEntry({ selectionId: '123', savedIds: ['123', '456'] }),
    { action: 'open', id: '123' }
  );
});

test('decideMyTeamEntry confirms a single saved team on a first visit', () => {
  assert.deepEqual(
    decideMyTeamEntry({ selectionId: null, savedIds: ['777'] }),
    { action: 'confirm', id: '777' }
  );
});

test('decideMyTeamEntry never picks among multiple saved teams', () => {
  assert.deepEqual(
    decideMyTeamEntry({ selectionId: null, savedIds: ['123', '456'] }),
    { action: 'choose' }
  );
  assert.deepEqual(decideMyTeamEntry({ savedIds: [] }), { action: 'choose' });
});

test('decideMyTeamEntry forces the chooser while switching', () => {
  assert.deepEqual(
    decideMyTeamEntry({ requestedChange: true, selectionId: '123', savedIds: ['123'] }),
    { action: 'choose' }
  );
});

test('decideMyTeamEntry ignores an invalid stored selection', () => {
  assert.deepEqual(
    decideMyTeamEntry({ selectionId: 'not-a-number', savedIds: ['123'] }),
    { action: 'confirm', id: '123' }
  );
});
