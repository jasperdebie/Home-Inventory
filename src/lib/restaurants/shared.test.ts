import test from 'node:test';
import assert from 'node:assert/strict';
import {
  averageScore,
  extractRestaurantDriveFileId,
  formatCuisines,
  formatDishPrice,
  formatScore,
  googleMapsUrl,
  isValidRestaurantPhotoUrl,
  latestPhotoUrl,
  matchesSearch,
  parseCuisines,
  sortRestaurants,
  visitTotalPrice,
  type Restaurant,
} from './shared.ts';
import {
  applyRestaurantPatch,
  applyVisitPatch,
  parseRestaurantInput,
  parseVisitInput,
} from './validate.ts';

function sampleRestaurant(overrides: Partial<Restaurant> = {}): Restaurant {
  return {
    id: '11111111-1111-1111-1111-111111111111',
    name: 'Osteria Nuova',
    status: 'visited',
    city: 'Gent',
    cuisine: 'Italiaans',
    price_range: 2,
    website: 'https://osteria.be',
    notes: 'Vooraf reserveren',
    score_person_1: 8.5,
    score_person_2: 9,
    latitude: 51.0543,
    longitude: 3.7174,
    created_at: '2026-12-20T12:00:00Z',
    visits: [
      {
        id: '22222222-2222-2222-2222-222222222222',
        restaurant_id: '11111111-1111-1111-1111-111111111111',
        visit_date: '2026-12-19',
        notes: 'Gezellige avond',
        created_at: '2026-12-19T20:00:00Z',
        dishes: [
          {
            id: '33333333-3333-3333-3333-333333333333',
            name: 'Pasta vongole',
            eaten_by: 'person_1',
            photo_url: '/api/restaurant-files/1AbCdEfGhIjKlMnOpQrStUv.webp',
            notes: 'Top!',
            price_eur: 24.5,
          },
        ],
      },
    ],
    ...overrides,
  };
}

test('averageScore & formatScore handle single, dual and missing scores', () => {
  assert.equal(averageScore(null, null), null);
  assert.equal(averageScore(8.5, null), 8.5);
  assert.equal(averageScore(null, 9), 9);
  assert.equal(averageScore(8.5, 9), 8.8);
  assert.equal(formatScore(8.8), '8,8');
  assert.equal(formatScore(9), '9');
  assert.equal(formatScore(null), '–');
});

test('Drive photo URL validation & extraction accept only own restaurant-files webp URLs', () => {
  const valid = '/api/restaurant-files/1AbCdEfGhIjKlMnOpQrStUv.webp';
  assert.equal(isValidRestaurantPhotoUrl(valid), true);
  assert.equal(extractRestaurantDriveFileId(valid), '1AbCdEfGhIjKlMnOpQrStUv');
  assert.equal(isValidRestaurantPhotoUrl('/api/invoice-files/1AbCdEfGhIjKlMnOpQrStUv.webp'), false);
  assert.equal(isValidRestaurantPhotoUrl('https://evil.example/foo.webp'), false);
  assert.equal(isValidRestaurantPhotoUrl('/api/restaurant-files/abc.pdf'), false);
});

test('googleMapsUrl, latestPhotoUrl, matchesSearch & sortRestaurants work cleanly', () => {
  const r1 = sampleRestaurant();
  const r2 = sampleRestaurant({
    id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    name: 'Bar Ramen',
    city: 'Kortrijk',
    cuisine: 'Japans',
    score_person_1: 9.5,
    score_person_2: 9.5,
    visits: [],
  });
  const r3 = sampleRestaurant({
    id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
    name: 'Brasserie Noord',
    status: 'wishlist',
    score_person_1: null,
    score_person_2: null,
    visits: [],
  });

  assert.equal(
    googleMapsUrl('Osteria Nuova', 'Gent'),
    'https://www.google.com/maps/search/?api=1&query=Osteria%20Nuova%2C%20Gent',
  );
  assert.equal(latestPhotoUrl(r1), '/api/restaurant-files/1AbCdEfGhIjKlMnOpQrStUv.webp');
  assert.equal(latestPhotoUrl(r2), null);

  // Zoekt ook op gegeten gerechten
  assert.equal(matchesSearch(r1, 'vongole'), true);
  assert.equal(matchesSearch(r1, 'gent'), true);
  assert.equal(matchesSearch(r1, 'ramen'), false);

  const byScore = sortRestaurants([r3, r1, r2], 'score_desc');
  assert.deepEqual(byScore.map((r) => r.name), ['Bar Ramen', 'Osteria Nuova', 'Brasserie Noord']);
});

test('parseRestaurantInput & applyRestaurantPatch validate fields and normalize website/scores', () => {
  const ok = parseRestaurantInput({
    name: '  De Karper  ',
    city: 'Kortrijk',
    cuisine: 'Belgisch',
    price_range: 3,
    website: 'dekarper.be',
    score_person_1: '8,5',
    score_person_2: 9,
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.value.name, 'De Karper');
    assert.equal(ok.value.status, 'wishlist');
    assert.equal(ok.value.website, 'https://dekarper.be/');
    assert.equal(ok.value.score_person_1, 8.5);
  }

  const badScore = parseRestaurantInput({ name: 'Test', score_person_1: 11 });
  assert.equal(badScore.ok, false);

  const patched = applyRestaurantPatch(sampleRestaurant(), { status: 'wishlist', score_person_2: 7.5 });
  assert.equal(patched.ok, true);
  if (patched.ok) {
    assert.equal(patched.value.status, 'wishlist');
    assert.equal(patched.value.score_person_1, 8.5);
    assert.equal(patched.value.score_person_2, 7.5);
  }
});

test('parseVisitInput & applyVisitPatch validate dishes and detect removed Drive photos', () => {
  const validVisit = parseVisitInput({
    visit_date: '2026-12-29',
    notes: 'Super bediening',
    dishes: [
      {
        name: 'Tiramisu',
        eaten_by: 'shared',
        photo_url: '/api/restaurant-files/9ZyXwVuTsRqPoNmLkJiHgFe.webp',
        notes: 'Huisgemaakt',
        price_eur: '9,50',
      },
    ],
  });
  assert.equal(validVisit.ok, true);
  if (validVisit.ok) {
    assert.equal(validVisit.value.dishes[0].price_eur, 9.5);
  }

  const badPrice = parseVisitInput({
    visit_date: '2026-12-29',
    dishes: [{ name: 'Tiramisu', price_eur: -3 }],
  });
  assert.equal(badPrice.ok, false);

  assert.equal(formatDishPrice(18.5), '€ 18,50');
  assert.equal(formatDishPrice(null), null);
  assert.equal(
    visitTotalPrice([
      { name: 'A', eaten_by: null, photo_url: null, notes: null, price_eur: 18.5 },
      { name: 'B', eaten_by: null, photo_url: null, notes: null, price_eur: 9 },
      { name: 'C', eaten_by: null, photo_url: null, notes: null, price_eur: null },
    ]),
    27.5,
  );

  const badPhoto = parseVisitInput({
    visit_date: '2026-12-29',
    dishes: [{ name: 'Tiramisu', photo_url: 'https://example.com/a.jpg' }],
  });
  assert.equal(badPhoto.ok, false);

  const current = sampleRestaurant().visits[0];
  const patched = applyVisitPatch(current, {
    dishes: [{ name: 'Pasta vongole', eaten_by: 'person_1', photo_url: null, notes: null }],
  });
  assert.equal(patched.ok, true);
  if (patched.ok) {
    assert.deepEqual(patched.value.removedPhotoUrls, ['/api/restaurant-files/1AbCdEfGhIjKlMnOpQrStUv.webp']);
  }
});

test('parseCuisines & formatCuisines support multiple deduplicated cuisines', () => {
  assert.deepEqual(parseCuisines('Belgisch, Bistro, belgisch, , Tearoom'), ['Belgisch', 'Bistro', 'Tearoom']);
  assert.equal(formatCuisines(['Brasserie', 'Tearoom', 'brasserie']), 'Brasserie, Tearoom');
  assert.equal(formatCuisines([]), null);

  const parsed = parseRestaurantInput({ name: 'Koffiehuis', cuisine: ['Tearoom', 'Brunch & koffie', 'tearoom'] });
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.value.cuisine, 'Tearoom, Brunch & koffie');
  }
});
