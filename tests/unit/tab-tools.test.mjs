import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bookmarkFolders, bookmarkFor, canonicalUrl, cleanTitle, findDuplicates, toMarkdown, webTabs, withQueuedUrls } from '../../src/tab-tools.js';

const tab = (fields) => ({ id: 1, index: 0, active: false, audible: false, title: 'Page', url: 'https://example.com/', ...fields });

test('the sleep mark is removed from a title, and a tab without a title uses its URL', () => {
  assert.equal(cleanTitle(tab({ title: '⏾ Notes' })), 'Notes');
  assert.equal(cleanTitle(tab({ title: 'Notes ⏾ ' })), 'Notes ⏾ ');
  assert.equal(cleanTitle(tab({ title: '', url: 'https://a.org/' })), 'https://a.org/');
});

test('only web tabs are kept: Brave and extension pages never are', () => {
  const tabs = [tab({ url: 'brave://settings/' }), tab({ url: 'chrome://newtab/' }), tab({ url: 'chrome-extension://x/popup.html' }), tab({ url: 'http://a.org/' }), tab({ url: '', pendingUrl: 'https://b.org/' })];
  assert.deepEqual(webTabs(tabs).map((t) => t.url || t.pendingUrl), ['http://a.org/', 'https://b.org/']);
});

test('the Markdown list has one "- [Title](url)" line per web tab, in order', () => {
  const tabs = [tab({ title: '⏾ First', url: 'https://a.org/1' }), tab({ url: 'brave://settings/' }), tab({ title: 'Second', url: 'https://b.org/2' })];
  assert.equal(toMarkdown(tabs), '- [First](https://a.org/1)\n- [Second](https://b.org/2)');
});

test('brackets in a title and spaces or parentheses in a URL do not break the link', () => {
  assert.equal(toMarkdown([tab({ title: '[Draft] notes', url: 'https://w.org/wiki/A_(b)' })]), '- [\\[Draft\\] notes](https://w.org/wiki/A_%28b%29)');
});

test('tracking parameters, the fragment and a trailing slash do not change the page', () => {
  assert.equal(canonicalUrl('https://a.org/post/?utm_source=x&utm_medium=y&id=7&fbclid=z#top'), 'https://a.org/post?id=7');
  assert.equal(canonicalUrl('https://a.org/post?ref=feed&ref_src=tw&gclid=1&mc_cid=2&mc_eid=3'), 'https://a.org/post');
  assert.equal(canonicalUrl('https://a.org/'), 'https://a.org/');
  assert.notEqual(canonicalUrl('https://a.org/post?id=7'), canonicalUrl('https://a.org/post?id=8'));
  assert.notEqual(canonicalUrl('https://a.org/post?page=2'), canonicalUrl('https://a.org/post'));
});

test('duplicates keep the active tab, else the first one, and protected tabs start unchecked', () => {
  const tabs = [
    tab({ id: 1, index: 0, url: 'https://a.org/p?utm_source=mail' }),
    tab({ id: 2, index: 1, url: 'https://a.org/p/', active: true }),
    tab({ id: 3, index: 2, url: 'https://a.org/p', audible: true }),
    tab({ id: 4, index: 3, url: 'https://b.org/' }),
    tab({ id: 5, index: 4, url: 'https://b.org/', unsavedText: true }),
    tab({ id: 6, index: 5, url: 'https://c.org/' }),
    tab({ id: 7, index: 6, url: 'brave://settings/' }),
    tab({ id: 8, index: 7, url: 'brave://settings/' }),
  ];
  const groups = findDuplicates(tabs).map((g) => ({ keep: g.keep.id, close: g.close.map((c) => [c.tab.id, c.checked]) }));
  assert.deepEqual(groups, [
    { keep: 2, close: [[1, true], [3, false]] },
    { keep: 4, close: [[5, false]] },
  ]);
  assert.deepEqual(findDuplicates([tab({ id: 1 }), tab({ id: 2, url: 'https://other.org/' })]), []);
});

test('bookmark folders are listed with their parents, and bookmarks keep the clean title', () => {
  const tree = [{ id: '0', title: '', children: [
    { id: '1', title: 'Bookmarks bar', children: [{ id: '10', title: 'Site', url: 'https://a.org/' }, { id: '11', title: 'Research', children: [] }] },
    { id: '2', title: 'Other bookmarks', children: [] },
  ] }];
  assert.deepEqual(bookmarkFolders(tree), [
    { id: '1', name: 'Bookmarks bar' }, { id: '11', name: 'Bookmarks bar / Research' }, { id: '2', name: 'Other bookmarks' },
  ]);
  assert.deepEqual(bookmarkFor(tab({ title: '⏾ Notes', url: 'https://a.org/n' }), '11'), { parentId: '11', title: 'Notes', url: 'https://a.org/n' });
});

test('a tab waiting in the queue, or loading its preview, takes its address from the queue', () => {
  const state = { queue: [{ tabId: 2, url: 'https://a.org/waiting' }], previewing: { 3: { url: 'https://a.org/preview' } } };
  const tabs = withQueuedUrls([tab({ id: 1 }), tab({ id: 2, url: '' }), tab({ id: 3, url: '' }), tab({ id: 4, url: '' })], state);
  assert.deepEqual(tabs.map((t) => t.url), ['https://example.com/', 'https://a.org/waiting', 'https://a.org/preview', '']);
  assert.deepEqual(withQueuedUrls([tab({ id: 2, url: '' })], undefined).map((t) => t.url), ['']);
  // Chrome keeps the address of a discarded tab as its pending address, and so does a tab still loading.
  assert.deepEqual(withQueuedUrls([tab({ id: 5, url: '', pendingUrl: 'https://c.org/' })], state).map((t) => t.url), ['https://c.org/']);
});
