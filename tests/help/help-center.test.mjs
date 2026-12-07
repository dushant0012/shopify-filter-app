import test from 'node:test';
import assert from 'node:assert/strict';
import {HELP_BASE_URL, HELP_SECTIONS} from '../../app/data/helpCenterTopics.js';

test('help center sections all have topics with a title, summary and official article path', () => {
  assert.ok(HELP_SECTIONS.length >= 6);
  for (const section of HELP_SECTIONS) {
    assert.ok(section.title, 'section title');
    assert.ok(section.topics.length > 0, `${section.title} has topics`);
    for (const topic of section.topics) {
      assert.ok(topic.title, 'topic title');
      assert.ok(topic.summary && topic.summary.length > 20, `${topic.title} has a summary`);
      assert.match(topic.path, /^\/guide\//, `${topic.title} path`);
    }
  }
});

test('help center links are unique and point to the official docs site', () => {
  const paths = HELP_SECTIONS.flatMap((s) => s.topics.map((t) => t.path));
  assert.equal(new Set(paths).size, paths.length, 'no duplicate article paths');
  assert.equal(HELP_BASE_URL, 'https://docs.sobooster.com');
  for (const path of paths) assert.ok(new URL(path, HELP_BASE_URL).href.startsWith('https://docs.sobooster.com/'));
});
