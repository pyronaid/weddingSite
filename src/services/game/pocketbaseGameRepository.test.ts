import PocketBase from 'pocketbase';
import { PocketBaseGameRepository } from './pocketbaseGameRepository';
import { GameError } from './types';

/** Unsigned JWT with a future expiry: enough for the SDK's client-side isValid check. */
function fakeToken(): string {
  const encode = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, '');
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ exp, type: 'auth' })}.signature`;
}

const user = { id: 'u1', collectionId: 'c', collectionName: 'users', email: 'anna@example.com' };

const page = (items: object[]) =>
  new Response(JSON.stringify({ page: 1, perPage: 1000, totalItems: items.length, totalPages: 1, items }), {
    headers: { 'Content-Type': 'application/json' },
  });

const deck = ['hearts', 'diamonds', 'spades', 'clubs'].flatMap((suit) => Array.from({ length: 13 }, () => ({ suit })));
const owned = (suit: string) => ({ expand: { card: { suit } } });

describe('PocketBaseGameRepository', () => {
  let pb: PocketBase;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    localStorage.clear();
    pb = new PocketBase('http://pocketbase.test');
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('counts collected and total cards per suit', async () => {
    pb.authStore.save(fakeToken(), user);
    fetchMock.mockImplementation(async (url: string) =>
      url.includes('/collections/cards/')
        ? page(deck)
        : url.includes('/api/game/guess/status')
          ? new Response(JSON.stringify({ assigned: true, complete: false, found: false }), {
              headers: { 'Content-Type': 'application/json' },
            })
          : page([owned('hearts'), owned('hearts'), owned('clubs'), owned('unknown-suit'), {}]),
    );

    await expect(new PocketBaseGameRepository(pb).getProgress()).resolves.toEqual({
      hearts: { collected: 2, total: 13 },
      diamonds: { collected: 0, total: 13 },
      spades: { collected: 0, total: 13, found: false },
      clubs: { collected: 1, total: 13 },
    });

    const collectedUrl = new URL(fetchMock.mock.calls.map(([url]) => String(url)).find((u) => u.includes('collected_cards'))!);
    expect(collectedUrl.searchParams.get('filter')).toBe('user = "u1"');
    expect(collectedUrl.searchParams.get('expand')).toBe('card');
  });

  it('fails without calling the server when nobody is logged in', async () => {
    await expect(new PocketBaseGameRepository(pb).getProgress()).rejects.toMatchObject({ code: 'unauthenticated' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('maps network and auth failures to GameError codes', async () => {
    pb.authStore.save(fakeToken(), user);
    const repository = new PocketBaseGameRepository(pb);

    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(repository.getProgress()).rejects.toMatchObject({ code: 'network' });

    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ status: 401, message: 'x', data: {} }), { status: 401 }));
    const error = await repository.getProgress().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(GameError);
    expect(error).toMatchObject({ code: 'unauthenticated' });
  });

  it('tells a closed game (423) apart from an expired session: no logout', async () => {
    pb.authStore.save(fakeToken(), user);
    fetchMock.mockImplementation(
      async () => new Response(JSON.stringify({ status: 423, message: 'Paused.', data: {} }), { status: 423 }),
    );
    const error = await new PocketBaseGameRepository(pb).getPlayStatus().catch((e: unknown) => e);
    expect(error).toMatchObject({ code: 'paused' });
  });

  it('lists the cards of a suit with the collected state and revealed letters', async () => {
    pb.authStore.save(fakeToken(), user);
    fetchMock.mockImplementation(async (url: string) =>
      url.includes('/collections/cards/')
        ? page([
            { id: 'a', rank: 1 },
            { id: 'b', rank: 6, letter: 'A' },
            { id: 'c', rank: 13, letter: '' },
          ])
        : page([{ card: 'b' }, { card: 'c' }]),
    );

    await expect(new PocketBaseGameRepository(pb).getSuitCards('clubs')).resolves.toEqual([
      { id: 'a', suit: 'clubs', rank: 1, collected: false, letter: null },
      { id: 'b', suit: 'clubs', rank: 6, collected: true, letter: 'A' },
      { id: 'c', suit: 'clubs', rank: 13, collected: true, letter: null },
    ]);

    const urls = fetchMock.mock.calls.map(([url]) => new URL(String(url)));
    const cardsUrl = urls.find((u) => u.pathname.includes('/collections/cards/'))!;
    expect(cardsUrl.searchParams.get('filter')).toBe('suit = "clubs"');
    expect(cardsUrl.searchParams.get('sort')).toBe('rank');
    const collectedUrl = urls.find((u) => u.pathname.includes('collected_cards'))!;
    expect(collectedUrl.searchParams.get('filter')).toBe('user = "u1" && card.suit = "clubs"');
  });

  it('loads a riddle and submits answers through the custom endpoints', async () => {
    pb.authStore.save(fakeToken(), user);
    const json = (body: object, status = 200) =>
      new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
    fetchMock.mockImplementation(async (_url: string, init?: RequestInit) =>
      init?.method === 'POST'
        ? json({ correct: true, collected: true, letter: 'G' })
        : json({ suit: 'clubs', rank: 7, riddle: 'Lorem', length: 5, collected: false, letter: '' }),
    );
    const repository = new PocketBaseGameRepository(pb);

    await expect(repository.getRiddle('abc123xyz789')).resolves.toEqual({
      suit: 'clubs',
      rank: 7,
      text: 'Lorem',
      length: 5,
      collected: false,
      letter: null,
    });
    await expect(repository.solveRiddle('abc123xyz789', 'APPLE')).resolves.toEqual({
      correct: true,
      collected: true,
      letter: 'G',
    });

    const [getCall, postCall] = fetchMock.mock.calls;
    expect(String(getCall[0])).toBe('http://pocketbase.test/api/game/riddles/abc123xyz789');
    expect(String(postCall[0])).toBe('http://pocketbase.test/api/game/riddles/abc123xyz789/solve');
    expect(JSON.parse(String(postCall[1].body))).toEqual({ answer: 'APPLE' });

    fetchMock.mockImplementation(async () => json({ status: 404, message: 'Riddle not found.', data: {} }, 404));
    await expect(repository.getRiddle('unknown123')).rejects.toMatchObject({ code: 'not_found' });
  });

  it('reuses the file token until close to expiry, then renews it', async () => {
    pb.authStore.save(fakeToken(), user);
    const encode = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, '');
    let exp = Math.floor(Date.now() / 1000) + 3600;
    fetchMock.mockImplementation(
      async () =>
        new Response(JSON.stringify({ token: `${encode({ alg: 'HS256' })}.${encode({ exp })}.sig` }), {
          headers: { 'Content-Type': 'application/json' },
        }),
    );
    const repository = new PocketBaseGameRepository(pb);

    const first = await repository.getFileToken();
    expect(first.expiresAt).toBe(exp * 1000);
    await repository.getFileToken();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // A token about to expire (or a forced renewal) asks the server again.
    await repository.getFileToken({ force: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    exp = Math.floor(Date.now() / 1000) + 60;
    await repository.getFileToken({ force: true });
    await repository.getFileToken();
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('signs the current photo of a locked scene with the file token', async () => {
    pb.authStore.save(fakeToken(), user);
    const json = (body: object) => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
    fetchMock.mockImplementation(async (url: string) =>
      url.includes('/api/files/token')
        ? json({ token: 'tkn' })
        : json({ submissionId: 's1', collectionId: 'col1', scene: 'Dance', locked: true, photo: 'p.jpg' }),
    );

    const draw = await new PocketBaseGameRepository(pb).drawPhotoScene('card1');
    expect(draw).toMatchObject({ submissionId: 's1', scene: 'Dance', locked: true });
    expect(draw.photoUrl).toBe('http://pocketbase.test/api/files/col1/s1/p.jpg?thumb=480x0&token=tkn');
  });

  it('signs the selfies of a spades card, including the confirmed one of an earlier card', async () => {
    pb.authStore.save(fakeToken(), user);
    const json = (body: object) => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
    fetchMock.mockImplementation(async (url: string) =>
      url.includes('/api/files/token')
        ? json({ token: 'tkn' })
        : json({
            locked: false,
            rank: 3,
            hints: [{ rank: 1, text: 'Glasses' }],
            selfie: { recordId: 'r1', collectionId: 'col2', photo: 'me.jpg', takenFor: 1, reused: true },
            previous: null,
          }),
    );

    const card = await new PocketBaseGameRepository(pb).confirmPreviousSelfie('spades3');
    expect(String(fetchMock.mock.calls[0][0])).toBe('http://pocketbase.test/api/game/guess/spades3/confirm');
    expect(card).toEqual({
      locked: false,
      rank: 3,
      hints: [{ rank: 1, text: 'Glasses' }],
      selfie: { url: 'http://pocketbase.test/api/files/col2/r1/me.jpg?thumb=480x0&token=tkn', takenFor: 1, reused: true },
      previous: null,
    });
  });

  it('shows the message of a refused game action', async () => {
    pb.authStore.save(fakeToken(), user);
    fetchMock.mockImplementation(
      async () =>
        new Response(JSON.stringify({ status: 400, message: 'This card is still locked.', data: {} }), { status: 400 }),
    );
    await expect(new PocketBaseGameRepository(pb).getGuessCard('spades5')).rejects.toMatchObject({
      code: 'rejected',
      message: 'This card is still locked.',
    });
  });
  describe('free wedding photos', () => {
    const json = (body: object, status = 200) =>
      new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
    const record = (overrides: object = {}) => ({
      id: 'f1',
      collectionId: 'col1',
      collectionName: 'photo_submissions',
      user: 'u1',
      card: '',
      photo: 'p.jpg',
      scene_text: '',
      player: 'Anna',
      updated: '2026-10-15 11:00:00.000Z',
      ...overrides,
    });

    it('adds one for the logged-in user only, with nothing but the photo', async () => {
      pb.authStore.save(fakeToken(), user);
      fetchMock.mockImplementation(async () => json(record()));

      const added = await new PocketBaseGameRepository(pb).addWeddingPhoto(new Blob(['x'], { type: 'image/jpeg' }));
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toMatch(/^http:\/\/pocketbase\.test\/api\/collections\/photo_submissions\/records\?/);
      expect((init.method ?? '').toUpperCase()).toBe('POST');
      const body = init.body as FormData;
      expect([...body.keys()].sort()).toEqual(['photo', 'user']);
      expect(body.get('user')).toBe('u1');
      expect(added).toMatchObject({ id: 'f1', challenge: null, player: 'Anna', own: true });
    });

    it('tells a refused file apart from a refusal the server explains', async () => {
      pb.authStore.save(fakeToken(), user);
      const repository = new PocketBaseGameRepository(pb);
      const blob = new Blob(['x'], { type: 'image/jpeg' });

      fetchMock.mockImplementation(async () =>
        json(
          {
            status: 400,
            message: 'Failed to create record.',
            data: { photo: { code: 'validation_invalid_mime_type' } },
          },
          400,
        ),
      );
      await expect(repository.addWeddingPhoto(blob)).rejects.toMatchObject({ code: 'invalid_photo' });

      fetchMock.mockImplementation(async () =>
        json({ status: 400, message: 'You have already added 50 photos.', data: {} }, 400),
      );
      await expect(repository.addWeddingPhoto(blob)).rejects.toMatchObject({
        code: 'rejected',
        message: 'You have already added 50 photos.',
      });
    });

    it('shows the gallery photos with their card, or with the name only when free', async () => {
      pb.authStore.save(fakeToken(), user);
      fetchMock.mockImplementation(async () =>
        page([
          record({ user: 'someone-else' }),
          record({ id: 'c1', card: 'card1', scene_text: 'Dance', expand: { card: { suit: 'hearts', rank: 4 } } }),
        ]),
      );

      const { items } = await new PocketBaseGameRepository(pb).getGallery(1, 2);
      expect(items[0]).toMatchObject({ id: 'f1', challenge: null, own: false });
      expect(items[1]).toMatchObject({ id: 'c1', challenge: { suit: 'hearts', rank: 4, scene: 'Dance' }, own: true });
      expect(new URL(String(fetchMock.mock.calls[0][0])).searchParams.get('fields')).toContain('card');
    });

    it("deletes one of the user's own", async () => {
      pb.authStore.save(fakeToken(), user);
      fetchMock.mockImplementation(async () => new Response(null, { status: 204 }));
      await new PocketBaseGameRepository(pb).deleteWeddingPhoto('f1');
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('http://pocketbase.test/api/collections/photo_submissions/records/f1');
      expect(init.method).toBe('DELETE');
    });
  });
});
