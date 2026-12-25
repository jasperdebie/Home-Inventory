import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractMeta, extractRecipeJsonLd, htmlToText, imageFromJsonLd, isBlockedAddress, normalizeDraft, parseHttpUrl,
} from './shared.ts';

test('parseHttpUrl: alleen http(s) op standaardpoorten zonder login', () => {
  assert.ok(parseHttpUrl('https://www.example.com/recept'));
  assert.ok(parseHttpUrl('  http://example.com  '));
  assert.equal(parseHttpUrl('file:///etc/passwd'), null);
  assert.equal(parseHttpUrl('ftp://example.com'), null);
  assert.equal(parseHttpUrl('https://example.com:8080/'), null);
  assert.equal(parseHttpUrl('https://user:pw@example.com/'), null);
  assert.equal(parseHttpUrl('geen url'), null);
});

test('isBlockedAddress: blokkeert lokale en private adressen', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.1.1', '169.254.169.254', '0.0.0.0', '100.64.0.1', '::1', '::', 'fe80::1', 'fd12:3456::1', '::ffff:127.0.0.1', '::ffff:7f00:1', '::ffff:10.0.0.1']) {
    assert.equal(isBlockedAddress(ip), true, ip);
  }
});

test('isBlockedAddress: laat publieke adressen toe', () => {
  for (const ip of ['8.8.8.8', '93.184.216.34', '172.32.0.1', '2606:4700:4700::1111', '::ffff:8.8.8.8']) {
    assert.equal(isBlockedAddress(ip), false, ip);
  }
});

test('extractRecipeJsonLd: vindt een recept in een @graph', () => {
  const html = `<html><head>
    <script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"WebSite","name":"x"},{"@type":"Recipe","name":"Soep","recipeIngredient":["1 ui"]}]}</script>
  </head></html>`;
  const recipe = extractRecipeJsonLd(html);
  assert.equal(recipe?.name, 'Soep');
});

test('extractRecipeJsonLd: type als lijst, ongeldige blokken worden overgeslagen', () => {
  const html = `
    <script type="application/ld+json">{ kapotte json </script>
    <script type='application/ld+json'>[{"@type":["Recipe","Thing"],"name":"Taart"}]</script>`;
  assert.equal(extractRecipeJsonLd(html)?.name, 'Taart');
});

test('extractRecipeJsonLd: geeft null zonder recept', () => {
  assert.equal(extractRecipeJsonLd('<script type="application/ld+json">{"@type":"Article"}</script>'), null);
  assert.equal(extractRecipeJsonLd('<p>niets</p>'), null);
});

test('imageFromJsonLd: string, lijst en object', () => {
  assert.equal(imageFromJsonLd({ image: 'a.jpg' }), 'a.jpg');
  assert.equal(imageFromJsonLd({ image: ['b.jpg', 'c.jpg'] }), 'b.jpg');
  assert.equal(imageFromJsonLd({ image: { '@type': 'ImageObject', url: 'd.jpg' } }), 'd.jpg');
  assert.equal(imageFromJsonLd({}), null);
});

test('extractMeta: leest og-tags in beide attribuutvolgordes', () => {
  assert.equal(extractMeta('<meta property="og:image" content="https://x/y.jpg">', 'og:image'), 'https://x/y.jpg');
  assert.equal(extractMeta('<meta content="Titel &amp; meer" property="og:title"/>', 'og:title'), 'Titel & meer');
  assert.equal(extractMeta('<meta name="x" content="y">', 'og:image'), null);
});

test('htmlToText: haalt scripts weg en decodeert entiteiten', () => {
  const text = htmlToText('<style>a{}</style><h1>Soep</h1><script>alert(1)</script><p>200&nbsp;g bloem &amp; water</p>');
  assert.match(text, /Soep/);
  assert.match(text, /200 g bloem & water/);
  assert.doesNotMatch(text, /alert|a\{\}/);
});

test('normalizeDraft: zet synoniemen om en nummert de stappen', () => {
  const draft = normalizeDraft({
    title: ' Tomatensoep ',
    category: 'voorgerecht',
    servings: '6',
    prep_time: 35.4,
    steps: ['1. Snijd de ui.', 'Stap 2: Bak de ui.', 'Laat sudderen.'],
    tags: ['Soep', 'soep', ' Snel '],
    ingredients: [
      { name: 'bloem', quantity: 200, unit: 'gram' },
      { name: 'olijfolie', quantity: 2, unit: 'Eetlepels' },
      { name: 'peterselie', quantity: 1, unit: 'takje' },
      { name: '  ', quantity: 1, unit: 'g' },
      { name: 'zout', quantity: -1, unit: null },
    ],
  });
  assert.equal(draft.title, 'Tomatensoep');
  assert.equal(draft.category, 'voorgerecht');
  assert.equal(draft.servings, 6);
  assert.equal(draft.prep_time, 35);
  assert.equal(draft.preparation, '1. Snijd de ui.\n2. Bak de ui.\n3. Laat sudderen.');
  assert.deepEqual(draft.tags, ['soep', 'snel']);
  assert.deepEqual(draft.ingredients, [
    { name: 'bloem', quantity: 200, unit: 'g' },
    { name: 'olijfolie', quantity: 2, unit: 'el' },
    { name: 'takje peterselie', quantity: 1, unit: null },
    { name: 'zout', quantity: null, unit: null },
  ]);
});

test('normalizeDraft: ongeldige invoer geeft veilige standaardwaarden', () => {
  const draft = normalizeDraft({ category: 'ontbijt', servings: 'veel', extra_time_label: 'rusten' });
  assert.equal(draft.category, null);
  assert.equal(draft.servings, 4);
  assert.equal(draft.extra_time, null);
  assert.equal(draft.extra_time_label, null);
  assert.deepEqual(draft.ingredients, []);
  assert.equal(normalizeDraft(null).title, '');
});
