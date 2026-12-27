import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const file = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const script = await file('discover/discover.js');
const labels = JSON.parse(await file('discover/languages.json'));
const ko = JSON.parse(await file('feeds/v1/latest.json'));
const base = 'https://raw.githubusercontent.com/Wayne-Kim/nbrowser-public/main/';

class Element extends EventTarget {
  children = [];
  classList = { remove: name => { if (this.className === name) this.className = ''; } };
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  remove() { this.removed = true; }
  querySelector(selector) { return selector === ':checked' ? {value: 'all'} : new Element(); }
  querySelectorAll() { return [{value: 'science', nextElementSibling: new Element()}]; }
}

async function run(fetch, languages = ['ko-KR', 'en-US'], search = '', topics) {
  const elements = {};
  if (topics) {
    elements.fieldset = new Element();
    elements.fieldset.querySelectorAll = () => topics.map(value => ({value, nextElementSibling: new Element()}));
  }
  const context = {
    document: {
      documentElement: {},
      querySelector: name => elements[name] ??= new Element(),
      createElement: () => new Element(),
    },
    fetch, navigator: {languages}, location: {search}, Option: Element,
    URLSearchParams, URL, AbortController, setTimeout, clearTimeout,
  };
  await runInNewContext(script, context);
  return {context, elements};
}

test('retries invalid JSON and a failed edition on the matching branch without credentials', async () => {
  const calls = [];
  const {context, elements} = await run(async (url, options) => {
    assert.equal(options.credentials, 'omit');
    assert.equal(options.referrerPolicy, 'no-referrer');
    calls.push(url);
    if (url === 'languages.json') return new Response('<html>');
    if (url.startsWith('../')) return new Response(null, {status: 503});
    return Response.json(url.endsWith('languages.json') ? labels : ko);
  }, ['zz', 'ko_KR', 'en']);
  assert.deepEqual(calls, ['languages.json', base + 'discover/languages.json',
    '../feeds/v1/latest.json', base + 'feeds/v1/latest.json']);
  assert.equal(context.document.documentElement.lang, 'ko');
  assert.equal(elements['#feed'].children.length, ko.items.filter(i => i.topic === 'science').length);
});

test('a stale language menu must not send an explicit request to another edition', async () => {
  const {pcm, ...stale} = labels;
  const calls = [];
  const sample = JSON.parse(await file('feeds/v1/latest.pcm.json'));
  const {context} = await run(async (url, options) => {
    calls.push([url, options.cache]);
    if (url === 'languages.json') return Response.json(stale);
    if (url.endsWith('languages.json')) return Response.json(labels);
    return Response.json(sample);
  }, ['ko-KR'], '?lang=pcm');
  assert.equal(context.document.documentElement.lang, pcm.locale);
  assert.deepEqual(calls, [
    ['languages.json', 'no-cache'],
    [base + 'discover/languages.json', 'no-cache'],
    ['../feeds/v1/latest.pcm.json', 'no-cache'],
  ]);
});

test('a missing requested edition never falls through to unrelated Korean stories', async () => {
  const {pcm, ...stale} = labels;
  const {elements} = await run(async url => Response.json(url.endsWith('languages.json') ? stale : ko),
    ['ko-KR'], '?lang=pcm');
  assert.equal(elements['#feed'].children.length, 0);
});

test('two failed previews leave a usable text link without a stale illustration label', async () => {
  const article = ko.items.find(i => i.topic === 'science');
  const photo = '123456789abcdef123456789.jpg';
  const item = {...article, preview: {file: photo, source: 'generated'}};
  const {elements} = await run(async url => Response.json(url === 'languages.json' ? labels : {...ko, items:[item]}));
  const [row] = elements['#feed'].children;
  const [link] = row.children;
  const [picture, text] = link.children;
  const meta = text.children.at(-1);
  assert.equal(picture.src, '../feeds/v1/previews/' + photo);
  picture.dispatchEvent(new Event('error'));
  assert.equal(picture.src, base + 'feeds/v1/previews/' + photo);
  assert.ok(meta.textContent.includes(labels.ko.aiArt));
  assert.equal(row.className, 'featured');
  picture.dispatchEvent(new Event('error'));
  assert.ok(picture.removed);
  assert.ok(!meta.textContent.includes(labels.ko.aiArt));
  assert.equal(row.className, '');
  assert.equal(link.href, article.url);
  assert.equal(text.children.at(-2).textContent, article.title);
});

test('never prints another language when the primary page returns the wrong edition', async () => {
  const feed = {...ko, language: 'en'};
  const {elements} = await run(async url => Response.json(url === 'languages.json' ? labels : feed));
  assert.equal(elements['#feed'].children.length, 0);
  assert.equal(elements['#feed-status'].textContent, labels.ko.articleError);
});

test('credits the original Commons photograph separately from a reading illustration', async () => {
  const item = {
    topic: 'science', title: '月', url: 'https://ja.wikipedia.org/wiki/Example',
    source: 'ウィキペディア', publishedAt: null,
  };
  for (const source of ['article', 'generated']) {
    const preview = { source, file: '123456789abcdef123456789.jpg' };
    const feed = {...ko, language: 'ja', items: [{...item, preview}]};
    const {elements} = await run(async url =>
      Response.json(url === 'languages.json' ? labels : feed), ['ja-JP']);
    const [link] = elements['#feed'].children[0].children;
    const caption = link.children.at(-1).children.at(-1).textContent;
    assert.equal(caption.includes(labels.ja.aiArt), source === 'generated');
    const hasCredits = elements.footer?.children.some(a => a.href === 'credits.html');
    assert.equal(Boolean(hasCredits), source === 'article');
  }
});

test('a stale mixed edition on Pages is replaced by the Korean edition on main', async () => {
  const {elements} = await run(async url => {
    if (url === 'languages.json') return Response.json(labels);
    if (url === base + 'feeds/v1/latest.json') return Response.json(ko);
    return Response.json({...ko, language: undefined});
  });
  assert.ok(elements['#feed'].children.length);
});

test('a browser with partial month data uses a numeric date instead of M12', async () => {
  const {context} = await run(async url => Response.json(url === 'languages.json' ? labels : ko));
  for (const page of Object.values(labels)) {
    const value = context.dateFormatter(page.locale).format(new Date(2026, 11, 26));
    assert.doesNotMatch(value, /\bM12\b/);
  }
  class LimitedDates extends Intl.DateTimeFormat {
    formatToParts() { return [{type: 'month', value: 'M12'}]; }
  }
  context.Intl = { DateTimeFormat: LimitedDates };
  assert.equal(context.dateFormatter('az').resolvedOptions().month, '2-digit');
});

test('the web edition, script, text direction and article URLs match the selected locale', async () => {
  const htmlPage = await file('discover/index.html');
  const topics = Array.from(htmlPage.matchAll(/name="topic" value="([a-z]+)"/g), match => match[1]);
  assert.equal(new Set(topics).size, 10);
  for (const language of Object.keys(labels)) {
    const name = language === 'ko' ? 'latest.json' : 'latest.' + language + '.json';
    const feed = JSON.parse(await file('feeds/v1/' + name));
    const {context, elements} = await run(async url => {
      if (url === 'languages.json') return Response.json(labels);
      assert.equal(url, '../feeds/v1/' + name);
      return Response.json(feed);
    }, ['en'], '?lang=' + encodeURIComponent(language), topics);
    const html = context.document.documentElement;
    const rtl = ['ar', 'ur', 'arz', 'pa-Arab', 'fa'];
    assert.equal(html.lang, labels[language].locale, language);
    assert.equal(html.dir, rtl.includes(language) ? 'rtl' : 'ltr', language);
    const links = elements['#feed'].children.map(row => row.children[0].href);
    assert.deepEqual(new Set(links), new Set(feed.items.map(item => item.url)), language);
  }
});

test('ordered device preferences respect explicit writing systems and historic codes', async () => {
  const {context} = await run(async url => Response.json(url === 'languages.json' ? labels : ko));
  assert.deepEqual(Object.keys(labels), ['en', 'zh-Hans', 'zh-Hant', 'hi', 'es', 'ar', 'fr', 'bn', 'pt', 'id', 'ur', 'ru', 'de', 'ja', 'pcm', 'arz', 'mr', 'vi', 'te', 'sw', 'ha', 'tr', 'pa-Arab', 'fil', 'ta', 'yue', 'wuu', 'fa', 'ko']);
  for (const [device, code] of [
    ['zh-Hans-HK', 'zh-Hans'],
    ['zh_TW', 'zh-Hant'],
    ['zh-Hant-CN', 'zh-Hant'],
    ['cmn_HK', 'zh-Hant'],
    ['yue', 'yue'],
    ['yue-Hant-HK', 'yue'],
    ['yue-Hans-CN', 'zh-Hans'],
    ['wuu-CN', 'wuu'],
    ['wuu-Hant', 'zh-Hant'],
    ['in-ID', 'id'],
    ['tl-PH', 'fil'],
    ['tgl', 'fil'],
    ['es-419', 'es'],
    ['fr_CA', 'fr'],
    ['pt-AO', 'pt'],
    ['zh-HK-u-ca-gregory', 'zh-Hant'],
    ['fr-FR-u-nu-latn', 'fr'],
    ['pnb', 'pa-Arab'],
    ['lah-PK', 'pa-Arab'],
    ['pa-PK', 'pa-Arab'],
    ['pa-Arab-IN', 'pa-Arab'],
    ['arz-EG', 'arz'],
    ['ar-EG', 'ar'],
    ['swh-KE', 'sw'],
    ['pcm-NG', 'pcm'],
    ['pes-IR', 'fa'],
    ['ko_KR', 'ko'],
  ]) {
    assert.equal(context.chooseLanguage(labels, [device, 'en']), code, device);
  }
  for (const device of ['pa', 'pa-IN', 'pa-Guru-PK', 'pnb-Guru', 'ar-Latn', 'zh-Latn', 'yue-Latn', 'wuu-Latn', 'ha-Arab', 'it-IT', 'iw-IL', 'sr-Latn-RS', 'is-IS', 'hy-AM', 'th-TH', 'no-NO']) {
    assert.equal(context.chooseLanguage(labels, [device, 'ko']), 'ko', device);
  }
});

test('an obsolete link follows the next supported device language', async () => {
  const en = JSON.parse(await file('feeds/v1/latest.en.json'));
  const {context} = await run(async url => Response.json(url === 'languages.json' ? labels : en),
    ['it-IT', 'en-US'], '?lang=it');
  assert.equal(context.document.documentElement.lang, 'en');
});
