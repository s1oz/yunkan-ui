const assert = require('node:assert/strict');
const {test} = require('node:test');
const {createReplaySegmentTools} = require('../public/js/replay-segments.mjs');
const asList = (value, keys = []) => Array.isArray(value) ? value : keys.map((key) => value?.[key]).find(Array.isArray) || [];

test('recording parser handles list, nested channel, and duration-only ends', () => {
  const tools = createReplaySegmentTools({asList, toMs: Number, now: () => 1000000});
  const rows = tools.parseSegs({channels: [{recordings: [{id: 'one', start_ms: 100000, duration_ms: 8000}, {id: 'bad', start_ms: 8, end_ms: 7}]}]});
  assert.deepEqual(rows.map(({id, start, end}) => ({id, start, end})), [{id: 'one', start: 100000, end: 108000}]);
});

test('segment lookup bounds edge offsets and excludes unfinished recordings', () => {
  const tools = createReplaySegmentTools({asList, toMs: Number, now: () => 1000000});
  const closed = {id: 'closed', start: 100000, end: 110000};
  const open = {id: 'open', start: 120000, end: 1003000};
  assert.deepEqual(toPlain(tools.segAt(105000, [closed, open])), {seg: closed, offset: 5});
  assert.equal(tools.segAt(121000, [open]), null);
  assert.equal(tools.segsMaxEnd([closed, open]), 110000);
  assert.equal(tools.segAt(111000, [closed]).offset, 9.8);
});

function toPlain(value) {
  return value && {seg: value.seg, offset: value.offset};
}
