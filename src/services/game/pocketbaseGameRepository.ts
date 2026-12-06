import type PocketBase from 'pocketbase';
import { gameError, toGameError } from './errors';
import {
  isSuit,
  SUITS,
  type FileToken,
  type GalleryPage,
  type GalleryPhoto,
  type GameProgress,
  type GameRepository,
  type GuessCard,
  type GuessResult,
  type GuessStatus,
  type PhotoDraw,
  type QuizAnswerResult,
  type QuizDraw,
  type PlayStatus,
  type QuizStatus,
  type PlayingCard,
  type Riddle,
  type RiddleAttempt,
  type Suit,
} from './types';

const CARDS = 'cards';
const COLLECTED = 'collected_cards';
const SUBMISSIONS = 'photo_submissions';

// Thumbnail sizes declared on the photo field (see the photo challenge migration).
const THUMB_GRID = '480x0';
const THUMB_LARGE = '1200x0';
/** Renew file tokens this long before they expire. */
const TOKEN_RENEW_MARGIN_MS = 5 * 60 * 1000;
const GALLERY_FIELDS =
  'id,collectionId,collectionName,user,card,photo,scene_text,player,updated,expand.card.suit,expand.card.rank';

interface CardRow {
  suit: string;
}

interface CardRecord {
  id: string;
  rank: number;
  letter?: string;
}

/** Payloads of the custom endpoints in pb_hooks/riddles.pb.js. */
interface RiddleResponse {
  suit: Suit;
  rank: number;
  riddle: string;
  length: number;
  collected: boolean;
  letter: string;
}

interface SolveResponse {
  correct: boolean;
  collected: boolean;
  letter: string;
}

interface DrawResponse {
  submissionId: string;
  collectionId: string;
  scene: string;
  locked: boolean;
  photo: string;
}

interface SubmissionRecord {
  id: string;
  collectionId: string;
  collectionName: string;
  user: string;
  /** Empty for a free wedding photo. */
  card: string;
  photo: string;
  scene_text: string;
  player: string;
  updated: string;
  expand?: { card?: { suit: Suit; rank: number } };
}

/** Payloads of pb_hooks/guess.pb.js: photos come as record references, signed here. */
interface PhotoRef {
  recordId: string;
  collectionId: string;
  photo: string;
  takenFor: number;
}

type GuessCardResponse =
  | { locked: true; rank: number }
  | {
      locked: false;
      rank: number;
      hints: { rank: number; text: string }[];
      selfie: (PhotoRef & { reused: boolean }) | null;
      previous: PhotoRef | null;
    };

const SELFIES = 'guess_selfies';
const guessPath = (cardId: string) => `/api/game/guess/${encodeURIComponent(cardId)}`;

const riddlePath = (code: string) => `/api/game/riddles/${encodeURIComponent(code)}`;

interface CollectedRow {
  expand?: { card?: CardRow };
}

function countBySuit(suits: Iterable<string>): Record<Suit, number> {
  const counts = Object.fromEntries(SUITS.map((suit) => [suit, 0])) as Record<Suit, number>;
  for (const suit of suits) {
    // Ignore values unknown to this build (e.g. a suit added on the server first).
    if (isSuit(suit)) counts[suit] += 1;
  }
  return counts;
}

/** Expiry (ms) read from the token itself, so the server's setting is the only source of truth. */
function tokenExpiry(token: string): number {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    if (typeof payload.exp === 'number') return payload.exp * 1000;
  } catch {
    // Not a readable JWT: fall through.
  }
  return Date.now() + 2 * 60 * 1000;
}

export class PocketBaseGameRepository implements GameRepository {
  private readonly pb: PocketBase;
  private fileToken: (FileToken & { userId: string }) | null = null;

  constructor(pb: PocketBase) {
    this.pb = pb;
  }

  async getProgress(): Promise<GameProgress> {
    const userId = this.requireUserId();

    try {
      // Totals come from the deck too, so changing it never needs a frontend
      // release. `fields` keeps both payloads to the bare minimum.
      const [deck, collected, guess] = await Promise.all([
        this.pb.collection(CARDS).getFullList<CardRow>({ fields: 'suit' }),
        this.pb.collection(COLLECTED).getFullList<CollectedRow>({
          // The list rule already limits rows to the current user; the explicit
          // filter documents the intent and keeps it right for superusers too.
          filter: this.pb.filter('user = {:userId}', { userId }),
          expand: 'card',
          fields: 'expand.card.suit',
        }),
        this.pb.send<GuessStatus>('/api/game/guess/status', { method: 'GET' }),
      ]);

      const totals = countBySuit(deck.map((card) => card.suit));
      const owned = countBySuit(collected.flatMap((row) => row.expand?.card?.suit ?? []));

      const progress = Object.fromEntries(
        SUITS.map((suit) => [suit, { collected: owned[suit], total: totals[suit] }]),
      ) as GameProgress;
      progress.spades.found = guess.found;
      return progress;
    } catch (error) {
      throw toGameError(error);
    }
  }

  async getSuitCards(suit: Suit): Promise<PlayingCard[]> {
    const userId = this.requireUserId();

    try {
      const [cards, collected] = await Promise.all([
        // `letter` is a hidden field: the server includes it only on the
        // cards this user collected (see pb_hooks/cards.pb.js).
        this.pb.collection(CARDS).getFullList<CardRecord>({
          filter: this.pb.filter('suit = {:suit}', { suit }),
          sort: 'rank',
          fields: 'id,rank,letter',
        }),
        this.pb.collection(COLLECTED).getFullList<{ card: string }>({
          filter: this.pb.filter('user = {:userId} && card.suit = {:suit}', { userId, suit }),
          fields: 'card',
        }),
      ]);

      const owned = new Set(collected.map((row) => row.card));
      return cards.map((card) => {
        const isCollected = owned.has(card.id);
        return {
          id: card.id,
          suit,
          rank: card.rank,
          collected: isCollected,
          letter: isCollected && card.letter ? card.letter : null,
        };
      });
    } catch (error) {
      throw toGameError(error);
    }
  }

  async getRiddle(code: string): Promise<Riddle> {
    this.requireUserId();
    try {
      const data = await this.pb.send<RiddleResponse>(riddlePath(code), { method: 'GET' });
      return {
        suit: data.suit,
        rank: data.rank,
        text: data.riddle,
        length: data.length,
        collected: data.collected,
        letter: data.letter || null,
      };
    } catch (error) {
      throw toGameError(error);
    }
  }

  async solveRiddle(code: string, answer: string): Promise<RiddleAttempt> {
    this.requireUserId();
    try {
      const data = await this.pb.send<SolveResponse>(`${riddlePath(code)}/solve`, {
        method: 'POST',
        body: { answer },
      });
      return { correct: data.correct, collected: data.collected, letter: data.letter || null };
    } catch (error) {
      throw toGameError(error);
    }
  }

  async drawPhotoScene(cardId: string): Promise<PhotoDraw> {
    this.requireUserId();
    try {
      const data = await this.pb.send<DrawResponse>(`/api/game/photos/${encodeURIComponent(cardId)}/draw`, {
        method: 'POST',
      });
      const record = { id: data.submissionId, collectionId: data.collectionId, collectionName: SUBMISSIONS };
      const token = data.photo ? (await this.getFileToken()).token : '';
      return {
        submissionId: data.submissionId,
        scene: data.scene,
        locked: data.locked,
        photoUrl: data.photo ? this.pb.files.getURL(record, data.photo, { thumb: THUMB_GRID, token }) : null,
      };
    } catch (error) {
      throw toGameError(error);
    }
  }

  async uploadPhoto(submissionId: string, photo: Blob): Promise<void> {
    this.requireUserId();
    const body = new FormData();
    body.append('photo', photo, 'photo.jpg');
    try {
      await this.pb.collection(SUBMISSIONS).update(submissionId, body, { fields: 'id' });
    } catch (error) {
      // 400: rejected file (type/size), 413: body too large for the server.
      const status = (error as { status?: number }).status;
      throw status === 400 || status === 413 ? gameError('invalid_photo', error) : toGameError(error);
    }
  }

  async getGallery(page: number, perPage: number): Promise<GalleryPage> {
    this.requireUserId();
    try {
      const result = await this.pb.collection(SUBMISSIONS).getList<SubmissionRecord>(page, perPage, {
        sort: '-updated,-id',
        expand: 'card',
        fields: GALLERY_FIELDS,
        // The total count costs an extra COUNT query: "is there a next page" is enough.
        skipTotal: true,
      });
      return { items: result.items.map(this.toGalleryPhoto), hasMore: result.items.length === perPage };
    } catch (error) {
      throw toGameError(error);
    }
  }

  async addWeddingPhoto(photo: Blob): Promise<GalleryPhoto> {
    const userId = this.requireUserId();
    const body = new FormData();
    // Only these two: the server sets the name and refuses anything else.
    body.append('user', userId);
    body.append('photo', photo, 'photo.jpg');
    try {
      const record = await this.pb.collection(SUBMISSIONS).create<SubmissionRecord>(body, { fields: GALLERY_FIELDS });
      return this.toGalleryPhoto(record);
    } catch (error) {
      // 413: body too large for the server; a 400 on the file field: rejected
      // type or size. Any other 400 (e.g. too many photos) explains itself.
      const { status, response } = error as { status?: number; response?: { data?: Record<string, unknown> } };
      if (status === 413 || (status === 400 && response?.data?.photo)) throw gameError('invalid_photo', error);
      throw toGameError(error);
    }
  }

  async deleteWeddingPhoto(id: string): Promise<void> {
    this.requireUserId();
    try {
      await this.pb.collection(SUBMISSIONS).delete(id);
    } catch (error) {
      throw toGameError(error);
    }
  }

  async getGalleryUpdates(since: string): Promise<GalleryPhoto[]> {
    this.requireUserId();
    try {
      const result = await this.pb.collection(SUBMISSIONS).getList<SubmissionRecord>(1, 100, {
        filter: this.pb.filter('updated > {:since}', { since }),
        sort: '-updated,-id',
        expand: 'card',
        fields: GALLERY_FIELDS,
        skipTotal: true,
      });
      return result.items.map(this.toGalleryPhoto);
    } catch (error) {
      throw toGameError(error);
    }
  }

  async getFileToken({ force = false }: { force?: boolean } = {}): Promise<FileToken> {
    const userId = this.requireUserId();
    const cached = this.fileToken;
    if (!force && cached && cached.userId === userId && cached.expiresAt - Date.now() > TOKEN_RENEW_MARGIN_MS) {
      return { token: cached.token, expiresAt: cached.expiresAt };
    }
    try {
      const token = await this.pb.files.getToken();
      this.fileToken = { token, expiresAt: tokenExpiry(token), userId };
      return { token, expiresAt: this.fileToken.expiresAt };
    } catch (error) {
      throw toGameError(error);
    }
  }

  async getLettersHint(suit: Suit): Promise<string | null> {
    this.requireUserId();
    try {
      // The server sends the text only to users who completed the suit's numbered cards.
      const data = await this.pb.send<{ hint: string | null }>(`/api/game/suits/${encodeURIComponent(suit)}/hint`, {
        method: 'GET',
      });
      return data.hint || null;
    } catch (error) {
      throw toGameError(error);
    }
  }

  async getPlayStatus(): Promise<PlayStatus> {
    this.requireUserId();
    try {
      return await this.pb.send<PlayStatus>('/api/game/status', { method: 'GET' });
    } catch (error) {
      throw toGameError(error);
    }
  }

  async getQuizStatus(): Promise<QuizStatus> {
    this.requireUserId();
    try {
      return await this.pb.send<QuizStatus>('/api/game/quiz/status', { method: 'GET' });
    } catch (error) {
      throw toGameError(error);
    }
  }

  async getQuizQuestion(cardId: string): Promise<QuizDraw> {
    this.requireUserId();
    try {
      const data = await this.pb.send<QuizDraw>(`/api/game/quiz/${encodeURIComponent(cardId)}/question`, {
        method: 'POST',
      });
      return data.solved ? { ...data, letter: data.letter || null } : data;
    } catch (error) {
      throw toGameError(error);
    }
  }

  async answerQuiz(cardId: string, questionId: string, answerId: string): Promise<QuizAnswerResult> {
    this.requireUserId();
    try {
      const data = await this.pb.send<QuizAnswerResult>(`/api/game/quiz/${encodeURIComponent(cardId)}/answer`, {
        method: 'POST',
        body: { questionId, answerId },
      });
      return data.correct ? { ...data, letter: data.letter || null } : { ...data, stale: Boolean(data.stale) };
    } catch (error) {
      throw toGameError(error);
    }
  }

  async getGuessStatus(): Promise<GuessStatus> {
    this.requireUserId();
    try {
      return await this.pb.send<GuessStatus>('/api/game/guess/status', { method: 'GET' });
    } catch (error) {
      throw toGameError(error);
    }
  }

  getGuessCard(cardId: string): Promise<GuessCard> {
    return this.guessCall(guessPath(cardId));
  }

  uploadSelfie(cardId: string, photo: Blob): Promise<GuessCard> {
    const body = new FormData();
    body.append('photo', photo, 'selfie.jpg');
    return this.guessCall(`${guessPath(cardId)}/selfie`, body);
  }

  confirmPreviousSelfie(cardId: string): Promise<GuessCard> {
    return this.guessCall(`${guessPath(cardId)}/confirm`);
  }

  async solveGuess(firstName: string, lastName: string): Promise<GuessResult> {
    this.requireUserId();
    try {
      const data = await this.pb.send<GuessResult>('/api/game/guess/solve', {
        method: 'POST',
        body: { firstName, lastName },
      });
      return { correct: data.correct, name: data.name || null };
    } catch (error) {
      throw toGameError(error);
    }
  }

  private async guessCall(path: string, body?: FormData): Promise<GuessCard> {
    this.requireUserId();
    let data: GuessCardResponse;
    try {
      data = await this.pb.send<GuessCardResponse>(path, { method: 'POST', body });
    } catch (error) {
      // 413: the photo is larger than the server accepts.
      throw (error as { status?: number }).status === 413 ? gameError('invalid_photo', error) : toGameError(error);
    }
    if (data.locked) return { locked: true, rank: data.rank };

    const photos = [data.selfie, data.previous].filter((ref) => ref?.photo);
    const token = photos.length > 0 ? (await this.getFileToken()).token : '';
    const sign = (ref: PhotoRef) => ({
      url: ref.photo
        ? this.pb.files.getURL(
            { id: ref.recordId, collectionId: ref.collectionId, collectionName: SELFIES },
            ref.photo,
            { thumb: THUMB_GRID, token },
          )
        : '',
      takenFor: ref.takenFor,
    });
    return {
      locked: false,
      rank: data.rank,
      hints: data.hints,
      selfie: data.selfie ? { ...sign(data.selfie), reused: Boolean(data.selfie.reused) } : null,
      previous: data.previous ? sign(data.previous) : null,
    };
  }

  private toGalleryPhoto = (record: SubmissionRecord): GalleryPhoto => ({
    id: record.id,
    challenge: record.card
      ? {
          suit: record.expand?.card?.suit ?? 'hearts',
          rank: record.expand?.card?.rank ?? 1,
          scene: record.scene_text,
        }
      : null,
    player: record.player,
    own: record.user === this.pb.authStore.record?.id,
    thumbUrl: this.pb.files.getURL(record, record.photo, { thumb: THUMB_GRID }),
    largeUrl: this.pb.files.getURL(record, record.photo, { thumb: THUMB_LARGE }),
    updated: record.updated,
  });

  private requireUserId(): string {
    const userId = this.pb.authStore.isValid ? this.pb.authStore.record?.id : undefined;
    if (!userId) throw gameError('unauthenticated');
    return userId;
  }
}
