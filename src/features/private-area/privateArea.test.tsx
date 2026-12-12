import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router';
import { AuthError, type AuthService, type AuthUser } from '../../services/auth';
import {
  GameError,
  GUESS_RANKS,
  previousGuessRank,
  toGameError,
  type GameProgress,
  type GalleryPhoto,
  type GameRepository,
  type GuessCard,
  type GuessStatus,
  type PlayingCard,
  type Riddle,
  type Suit,
} from '../../services/game';
import { AuthProvider } from './AuthProvider';
import { GameRepositoryProvider } from './game/GameRepositoryContext';
import { GuestOnly, RequireAuth, RequireOrganiser, RequireSuitAdmin, RequireSuperAdmin } from './guards';
import { setLanguage } from '../../i18n';
import { DashboardPage } from './pages/DashboardPage';
import { GalleryPage } from './pages/GalleryPage';
import { LoginPage } from './pages/LoginPage';
import { SignupPage } from './pages/SignupPage';
import { AdminRepositoryProvider } from './admin/AdminRepositoryContext';
import { AdminCardPage } from './admin/AdminCardPage';
import { AdminSuitPage } from './admin/AdminSuitPage';
import { OrganisePage } from './admin/OrganisePage';
import {
  AdminError,
  type AdminCard,
  type AdminPerson,
  type AdminRepository,
  type PersonFields,
} from '../../services/admin';
import { RiddlePage } from './pages/RiddlePage';
import { SuitPage } from './pages/SuitPage';

/** In-memory AuthService: lets us drive the UI without a backend. */
function createFakeAuth(overrides: Partial<AuthService> = {}) {
  let user: AuthUser | null = null;
  const listeners = new Set<() => void>();
  const setUser = (next: AuthUser | null) => {
    user = next;
    listeners.forEach((l) => l());
  };
  const service: AuthService = {
    getCurrentUser: () => user,
    subscribe: (l) => (listeners.add(l), () => listeners.delete(l)),
    login: vi.fn(async (email: string) => {
      // admin@… organises every suit, clubs@… only the clubs, clubshearts@… two suits, super@… is a super admin.
      const adminSuits: Suit[] = email.startsWith('admin')
        ? ['hearts', 'diamonds', 'spades', 'clubs']
        : email.startsWith('clubshearts')
          ? ['clubs', 'hearts']
          : email.startsWith('clubs')
            ? ['clubs']
            : [];
      const next: AuthUser = { id: '1', email, name: 'Anna Verdi', verified: true, adminSuits, isSuperAdmin: email.startsWith('super') };
      setUser(next);
      return next;
    }),
    logout: vi.fn(() => setUser(null)),
    refresh: vi.fn(async () => {}),
    signUp: vi.fn(async () => {}),
    requestVerification: vi.fn(async () => {}),
    confirmVerification: vi.fn(async () => {}),
    requestPasswordReset: vi.fn(async () => {}),
    confirmPasswordReset: vi.fn(async () => {}),
    ...overrides,
  };
  return service;
}

const progress: GameProgress = {
  hearts: { collected: 3, total: 13 },
  diamonds: { collected: 0, total: 13 },
  spades: { collected: 10, total: 10, found: false },
  clubs: { collected: 1, total: 13 },
};

const LETTERS = 'WEDDINGFUN';
const ALL_RANKS = Array.from({ length: 13 }, (_, i) => i + 1);
/**
 * All the cards of a suit (the spades have no 8, 9 and 10, like on the
 * server); the 6 (letter "N") and the King are collected.
 */
const suitCards = (suit: Suit): PlayingCard[] =>
  (suit === 'spades' ? GUESS_RANKS : ALL_RANKS).map((rank) => {
    const collected = rank === 6 || rank === 13;
    return { id: `${suit}${rank}`, suit, rank, collected, letter: collected && rank <= 10 ? LETTERS[rank - 1] : null };
  });
const clubs = suitCards('clubs');

const riddle: Riddle = {
  suit: 'clubs',
  rank: 7,
  text: 'Lorem ipsum dolor sit amet.',
  length: 5,
  collected: false,
  letter: null,
};

const fullLives = { lives: 3, maxLives: 3, penalties: 0 };
const quizQuestion = (id: string) => ({
  questionId: id,
  text: `Question ${id} about the couple?`,
  answers: [
    { id: `${id}-wrong`, text: `Wrong answer of ${id}` },
    { id: `${id}-right`, text: `Right answer of ${id}` },
  ],
});

const guessStatus: GuessStatus = { assigned: true, complete: false, found: false, name: null, lengths: null };
/** The hints up to the card of `rank`: one per spades card, so the 7 is followed by the Jack. */
const spadesHints = (rank: number) =>
  GUESS_RANKS.filter((hintRank) => hintRank <= rank).map((hintRank, i) => ({
    rank: hintRank,
    text: `Hint ${i + 1} about your person`,
  }));
/** A spades card without a selfie yet; from the 2 on, the previous card's selfie can be confirmed. */
const openGuessCard = (rank: number): GuessCard => ({
  locked: false,
  rank,
  hints: spadesHints(rank),
  selfie: null,
  previous: rank > 1 ? { url: 'http://pb/previous.jpg', takenFor: previousGuessRank(rank)! } : null,
});
const collectedGuessCard = (rank: number, reused: boolean): GuessCard => ({
  locked: false,
  rank,
  hints: spadesHints(rank),
  selfie: { url: 'http://pb/selfie.jpg', takenFor: reused ? previousGuessRank(rank)! : rank, reused },
  previous: null,
});

function createFakeGame(overrides: Partial<GameRepository> = {}): GameRepository {
  return {
    getProgress: vi.fn(async () => progress),
    getSuitCards: vi.fn(async (suit: Suit) => suitCards(suit)),
    getRiddle: vi.fn(async () => riddle),
    solveRiddle: vi.fn(async (_code: string, answer: string) =>
      answer === 'APPLE' ? { correct: true, collected: true, letter: 'G' } : { correct: false, collected: false, letter: null },
    ),
    drawPhotoScene: vi.fn(async () => ({ submissionId: 's1', scene: 'Someone dancing barefoot', locked: false, photoUrl: null })),
    uploadPhoto: vi.fn(async () => {}),
    getGallery: vi.fn(async () => ({ items: [], hasMore: false })),
    getGalleryUpdates: vi.fn(async () => []),
    addWeddingPhoto: vi.fn(async () => {
      throw new Error('not expected');
    }),
    deleteWeddingPhoto: vi.fn(async () => {}),
    getFileToken: vi.fn(async () => ({ token: 'file-token', expiresAt: Date.now() + 3_600_000 })),
    getQuizStatus: vi.fn(async () => ({ lives: 3, maxLives: 3, penalties: 0 })),
    getQuizQuestion: vi.fn(async () => ({ solved: false as const, question: quizQuestion('q1'), status: fullLives })),
    answerQuiz: vi.fn(async (_card: string, _question: string, answerId: string) =>
      answerId.endsWith('-right')
        ? { correct: true as const, letter: 'D', status: fullLives }
        : { correct: false as const, stale: false, question: quizQuestion('q2'), status: { ...fullLives, lives: 2 } },
    ),
    getGuessStatus: vi.fn(async () => guessStatus),
    getLettersHint: vi.fn(async () => null),
    getPlayStatus: vi.fn(async () => ({ enabled: true, canPlay: true })),
    getGuessCard: vi.fn(async (cardId: string) => openGuessCard(Number(cardId.replace('spades', '')))),
    uploadSelfie: vi.fn(async (cardId: string) => collectedGuessCard(Number(cardId.replace('spades', '')), false)),
    confirmPreviousSelfie: vi.fn(async (cardId: string) => collectedGuessCard(Number(cardId.replace('spades', '')), true)),
    solveGuess: vi.fn(async (firstName: string, lastName: string) =>
      firstName === 'GIULIA' && lastName === 'BIANCHI'
        ? { correct: true, name: 'Giulia Bianchi' }
        : { correct: false, name: null },
    ),
    ...overrides,
  };
}

const adminClubs: AdminCard[] = Array.from({ length: 13 }, (_, i) => ({
  id: `c${i + 1}`,
  suit: 'clubs',
  rank: i + 1,
  letter: i < 10 ? 'WEDDINGFUN'[i] : '',
  riddle: `Riddle ${i + 1}`,
  solution: i === 6 ? 'APPLE' : '',
}));
const adminDiamonds: AdminCard[] = Array.from({ length: 13 }, (_, i) => ({
  id: `d${i + 1}`,
  suit: 'diamonds',
  rank: i + 1,
  letter: '',
  questions: [
    {
      id: `dq${i + 1}`,
      text: `Where did they meet? (${i + 1})`,
      answers: [
        { id: `dq${i + 1}-a`, text: 'At a party', correct: true },
        { id: `dq${i + 1}-b`, text: 'On a train', correct: false },
      ],
    },
  ],
}));
const adminHearts: AdminCard[] = Array.from({ length: 13 }, (_, i) => ({
  id: `h${i + 1}`,
  suit: 'hearts',
  rank: i + 1,
  letter: '',
  ...(i < 10 ? { scenes: [{ id: `s${i + 1}`, text: `Scene of the ${i + 1}` }] } : {}),
}));

const adminPeople: AdminPerson[] = [
  {
    id: 'p1',
    firstName: 'Giulia',
    lastName: 'Bianchi',
    hints: Array.from({ length: 10 }, (_, i) => `Giulia hint ${i + 1}`),
    assigned: 2,
    found: 1,
  },
  {
    id: 'p2',
    firstName: 'Mario',
    lastName: 'Rossi',
    hints: Array.from({ length: 10 }, (_, i) => `Mario hint ${i + 1}`),
    assigned: 0,
    found: 0,
  },
];

function createFakeAdmin(overrides: Partial<AdminRepository> = {}): AdminRepository {
  return {
    getSuit: vi.fn(async (suit: Suit) =>
      suit === 'clubs' ? adminClubs : suit === 'hearts' ? adminHearts : suit === 'diamonds' ? adminDiamonds : [],
    ),
    updateCard: vi.fn(async (cardId: string, changes) => ({
      ...adminClubs.find((card) => card.id === cardId)!,
      ...changes,
      ...(changes.letter !== undefined ? { letter: changes.letter.toUpperCase() } : {}),
      ...(changes.solution !== undefined ? { solution: changes.solution.replace(/\s+/g, '').toUpperCase() } : {}),
    })),
    addScene: vi.fn(async (_cardId: string, text: string) => ({ id: 'new-scene', text })),
    updateScene: vi.fn(async (sceneId: string, text: string) => ({ id: sceneId, text })),
    deleteScene: vi.fn(async () => {}),
    addQuestion: vi.fn(async (_cardId: string, question) => ({
      id: 'new-q',
      text: question.text,
      answers: question.answers.map((answer: { text: string; correct: boolean }, index: number) => ({ id: `new-a${index}`, ...answer })),
    })),
    updateQuestion: vi.fn(async (id: string, text: string) => ({ ...adminDiamonds[4].questions![0], id, text })),
    deleteQuestion: vi.fn(async () => {}),
    addAnswer: vi.fn(async (_questionId: string, answer) => ({
      ...adminDiamonds[4].questions![0],
      answers: [...adminDiamonds[4].questions![0].answers, { id: 'dq5-c', text: answer.text, correct: false }],
    })),
    updateAnswer: vi.fn(async (answerId: string, changes) => ({
      ...adminDiamonds[4].questions![0],
      answers: adminDiamonds[4].questions![0].answers.map((answer) => ({
        ...answer,
        correct: changes.correct ? answer.id === answerId : answer.correct,
      })),
    })),
    deleteAnswer: vi.fn(async () => adminDiamonds[4].questions![0]),
    getPeople: vi.fn(async () => adminPeople),
    getLettersHint: vi.fn(async (suit: Suit) => (suit === 'clubs' ? 'Look for the tallest one' : '')),
    setLettersHint: vi.fn(async (_suit: Suit, text: string) => text.trim()),
    addPerson: vi.fn(async (person) => ({ ...person, id: 'p3', assigned: 0, found: 0 })),
    updatePerson: vi.fn(async (personId: string, person) => ({
      ...adminPeople.find((item) => item.id === personId)!,
      ...person,
    })),
    deletePerson: vi.fn(async () => {}),
    getSettings: vi.fn(async () => ({ signupCode: '#wedding', superAdminSignupCode: '', gameEnabled: true })),
    updateSettings: vi.fn(async (changes) => ({
      signupCode: '#wedding',
      superAdminSignupCode: '',
      gameEnabled: true,
      ...changes,
    })),
    listUsers: vi.fn(async () => ({ items: [], page: 1, perPage: 20, totalItems: 0, totalPages: 1 })),
    setUserSuits: vi.fn(),
    getRiddleCodes: vi.fn(async () => []),
    getPrintDesign: vi.fn(async () => ({ design: null, updated: null })),
    savePrintDesign: vi.fn(async (_kind, design) => ({ design, updated: null })),
    listRsvps: vi.fn(async () => ({
      items: [],
      page: 1,
      perPage: 20,
      totalItems: 0,
      totalPages: 1,
      summary: { replies: 0, attending: 0, declined: 0, guests: 0 },
    })),
    ...overrides,
  };
}

function renderArea(
  service: AuthService,
  initialPath: string,
  game: GameRepository = createFakeGame(),
  admin: AdminRepository = createFakeAdmin(),
) {
  const router = createMemoryRouter(
    [
      {
        path: '/area',
        // Stand-in for PrivateAreaRoot: same provider, no animations/photos.
        element: (
          <AuthProvider service={service}>
            <GameRepositoryProvider value={game}>
              <AdminRepositoryProvider value={admin}>
                <Outlet />
              </AdminRepositoryProvider>
            </GameRepositoryProvider>
          </AuthProvider>
        ),
        children: [
          {
            element: <RequireAuth />,
            children: [
              { index: true, element: <DashboardPage /> },
              { path: 'suits/:suit', element: <SuitPage /> },
              { path: 'riddles/:code', element: <RiddlePage /> },
              { path: 'gallery', element: <GalleryPage /> },
            ],
          },
          { element: <RequireOrganiser />, children: [{ path: 'admin/:suit?', element: <OrganisePage /> }] },
          {
            element: <RequireSuitAdmin />,
            children: [
              { path: 'admin/cards/:suit/:rank', element: <AdminCardPage /> },
              { path: 'admin/suits/:suit', element: <AdminSuitPage /> },
            ],
          },
          { element: <RequireSuperAdmin />, children: [{ path: 'site/:tab?', element: <h2>Site settings page</h2> }] },
          {
            element: <GuestOnly />,
            children: [
              { path: 'login', element: <LoginPage /> },
              { path: 'signup', element: <SignupPage /> },
            ],
          },
        ],
      },
    ],
    { initialEntries: [initialPath] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

async function fillAndSubmit(email = 'anna@example.com', password = 'password123') {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText(/^e-mail$/i), email);
  await user.type(screen.getByLabelText(/^password$/i), password);
  await user.click(screen.getByRole('button', { name: /^log in$/i }));
  return user;
}

describe('private area', () => {
  it('sends anonymous visitors to the login page, then back after logging in', async () => {
    const auth = createFakeAuth();
    const router = renderArea(auth, '/area');

    expect(await screen.findByRole('heading', { name: /welcome back/i })).toBeInTheDocument();
    await fillAndSubmit();

    expect(await screen.findByRole('heading', { name: /hello, anna/i })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/area');
    expect(auth.login).toHaveBeenCalledWith('anna@example.com', 'password123');
  });

  it('validates the form locally before calling the backend', async () => {
    const auth = createFakeAuth();
    renderArea(auth, '/area/login');
    await userEvent.setup().click(await screen.findByRole('button', { name: /^log in$/i }));
    expect(screen.getByText(/please enter your e-mail/i)).toBeInTheDocument();
    expect(auth.login).not.toHaveBeenCalled();
  });

  it('offers to resend the confirmation e-mail when the account is not verified', async () => {
    const auth = createFakeAuth({
      login: vi.fn().mockRejectedValue(new AuthError('email_not_verified', 'Please confirm your e-mail address.')),
    });
    renderArea(auth, '/area/login');
    await screen.findByRole('heading', { name: /welcome back/i });
    const user = await fillAndSubmit();

    expect(await screen.findByRole('alert')).toHaveTextContent(/confirm your e-mail/i);
    await user.click(screen.getByRole('button', { name: /resend confirmation/i }));
    expect(auth.requestVerification).toHaveBeenCalledWith('anna@example.com');
    expect(await screen.findByRole('button', { name: /resend e-mail \(60s\)/i })).toBeDisabled();
  });

  it('logs out from the dashboard', async () => {
    const auth = createFakeAuth();
    await auth.login('anna@example.com', 'x');
    renderArea(auth, '/area');
    await userEvent.setup().click(await screen.findByRole('button', { name: /log out/i }));
    expect(await screen.findByRole('heading', { name: /welcome back/i })).toBeInTheDocument();
  });

  describe('card game', () => {
    async function loggedIn() {
      const auth = createFakeAuth();
      await auth.login('anna@example.com', 'x');
      return auth;
    }

    it('shows the collected cards of each suit, linking to the suit page', async () => {
      const router = renderArea(await loggedIn(), '/area');

      const hearts = await screen.findByRole('link', { name: 'Hearts: 3 of 13 cards collected' });
      expect(hearts).toHaveTextContent('3/13');
      expect(screen.getByRole('link', { name: 'Diamonds: 0 of 13 cards collected' })).toBeInTheDocument();
      const spades = screen.getByRole('link', { name: 'Spades: 10 of 10 cards collected, person not found yet' });
      expect(spades).toHaveTextContent('Person not found');
      expect(screen.getByRole('link', { name: 'Clubs: 1 of 13 cards collected' })).toBeInTheDocument();

      await userEvent.setup().click(hearts);
      expect(await screen.findByRole('heading', { name: 'Hearts' })).toBeInTheDocument();
      expect(router.state.location.pathname).toBe('/area/suits/hearts');
    });

    it('requires a login for suit pages, then returns to the requested one', async () => {
      const router = renderArea(createFakeAuth(), '/area/suits/spades');
      expect(await screen.findByRole('heading', { name: /welcome back/i })).toBeInTheDocument();
      await fillAndSubmit();
      expect(await screen.findByRole('heading', { name: 'Spades' })).toBeInTheDocument();
      expect(router.state.location.pathname).toBe('/area/suits/spades');
    });

    it('redirects an unknown suit to the dashboard', async () => {
      const router = renderArea(await loggedIn(), '/area/suits/jokers');
      expect(await screen.findByRole('heading', { name: /hello, anna/i })).toBeInTheDocument();
      expect(router.state.location.pathname).toBe('/area');
    });

    it('shows an error with a retry when the progress cannot be loaded', async () => {
      const getProgress = vi
        .fn<GameRepository['getProgress']>()
        .mockRejectedValueOnce(new GameError('network', 'Unable to reach the server.'))
        .mockResolvedValueOnce(progress);
      renderArea(await loggedIn(), '/area', createFakeGame({ getProgress }));

      expect(await screen.findByRole('alert')).toHaveTextContent(/unable to reach the server/i);
      expect(screen.getByRole('link', { name: 'Hearts: progress not available' })).toHaveTextContent('–/–');

      await userEvent.setup().click(screen.getByRole('button', { name: /try again/i }));
      expect(await screen.findByRole('link', { name: 'Hearts: 3 of 13 cards collected' })).toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(getProgress).toHaveBeenCalledTimes(2);
    });

    it('logs out when the server rejects the session', async () => {
      const auth = await loggedIn();
      const game = createFakeGame({ getProgress: vi.fn().mockRejectedValue(new GameError('unauthenticated', 'Session expired.')) });
      renderArea(auth, '/area', game);
      expect(await screen.findByRole('heading', { name: /welcome back/i })).toBeInTheDocument();
      expect(auth.logout).toHaveBeenCalled();
    });

    it.each([
      ['hearts', 'Hearts'],
      ['diamonds', 'Diamonds'],
      ['clubs', 'Clubs'],
    ] as const)('shows the cards and the secret phrase on the %s page', async (suit, label) => {
      const game = createFakeGame();
      renderArea(await loggedIn(), `/area/suits/${suit}`, game);

      const list = await screen.findByRole('list', { name: `${label} cards` });
      expect(within(list).getAllByRole('listitem')).toHaveLength(13);
      expect(screen.getByRole('heading', { name: label })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: `6 of ${suit}, collected` })).toBeInTheDocument();
      expect(screen.getByText(/-----N---- — 1 of 10 letters found/)).toBeInTheDocument();
      expect(game.getSuitCards).toHaveBeenCalledWith(suit);
      // Not all the letters yet: the hint is not even asked for.
      expect(game.getLettersHint).not.toHaveBeenCalled();
      expect(screen.queryByText('Hint:')).not.toBeInTheDocument();
    });

    it("shows the organisers' hint under the secret phrase once every letter is found", async () => {
      const complete = suitCards('diamonds').map((card) => ({
        ...card,
        collected: card.rank <= 10,
        letter: card.rank <= 10 ? 'ABCDEFGHIJ'[card.rank - 1] : null,
      }));
      const game = createFakeGame({
        getSuitCards: vi.fn(async () => complete),
        getLettersHint: vi.fn(async () => 'Always the first on the dance floor'),
      });
      renderArea(await loggedIn(), '/area/suits/diamonds', game);
      const phrase = (await screen.findByText(/ABCDEFGHIJ — 10 of 10 letters found/)).closest('figure')!;
      expect(await within(phrase).findByText('Always the first on the dance floor')).toBeInTheDocument();
      expect(within(phrase).getByText('Hint:')).toBeInTheDocument();
      expect(game.getLettersHint).toHaveBeenCalledWith('diamonds');
    });

    it('shows nothing more when the suit has no hint', async () => {
      const complete = suitCards('hearts').map((card) => ({ ...card, collected: card.rank <= 10, letter: 'A' }));
      const game = createFakeGame({ getSuitCards: vi.fn(async () => complete) });
      renderArea(await loggedIn(), '/area/suits/hearts', game);
      await screen.findByText(/10 of 10 letters found/);
      await waitFor(() => expect(game.getLettersHint).toHaveBeenCalledWith('hearts'));
      expect(screen.queryByText('Hint:')).not.toBeInTheDocument();
    });

    describe('clubs page', () => {
      it('lists every club in order, marks the collected ones and shows the secret phrase', async () => {
        const game = createFakeGame();
        renderArea(await loggedIn(), '/area/suits/clubs', game);

        const list = await screen.findByRole('list', { name: 'Clubs cards' });
        const cards = within(list).getAllByRole('button');
        expect(cards.map((card) => card.getAttribute('aria-label'))).toEqual([
          'Ace of clubs, not collected',
          ...[2, 3, 4, 5].map((n) => `${n} of clubs, not collected`),
          '6 of clubs, collected',
          ...[7, 8, 9, 10].map((n) => `${n} of clubs, not collected`),
          'Jack of clubs, not collected',
          'Queen of clubs, not collected',
          'King of clubs, collected',
        ]);
        expect(game.getSuitCards).toHaveBeenCalledWith('clubs');
        expect(screen.getByText(/-----N---- — 1 of 10 letters found/)).toBeInTheDocument();
        expect(screen.getByText('2/13 cards collected')).toBeInTheDocument();
      });

      it('flips a card on click to show its letter, or a star for face cards', async () => {
        renderArea(await loggedIn(), '/area/suits/clubs');
        const user = userEvent.setup();

        const six = await screen.findByRole('button', { name: '6 of clubs, collected' });
        await user.click(six);
        expect(six).toHaveAttribute('aria-pressed', 'true');
        expect(six).toHaveAccessibleName('6 of clubs, collected, showing the card back with the letter N');

        const king = screen.getByRole('button', { name: 'King of clubs, collected' });
        await user.click(king);
        expect(king).toHaveAccessibleName('King of clubs, collected, showing the card back with a star');

        const ace = screen.getByRole('button', { name: 'Ace of clubs, not collected' });
        await user.click(ace);
        expect(ace).toHaveAccessibleName('Ace of clubs, not collected, showing the card back');

        await user.click(six);
        expect(six).toHaveAttribute('aria-pressed', 'false');
      });

      it('shows an error with a retry when the cards cannot be loaded', async () => {
        const getSuitCards = vi
          .fn<GameRepository['getSuitCards']>()
          .mockRejectedValueOnce(new GameError('network', 'Unable to reach the server.'))
          .mockResolvedValueOnce(clubs);
        renderArea(await loggedIn(), '/area/suits/clubs', createFakeGame({ getSuitCards }));

        expect(await screen.findByRole('alert')).toHaveTextContent(/unable to reach the server/i);
        await userEvent.setup().click(screen.getByRole('button', { name: /try again/i }));
        expect(await screen.findByRole('list', { name: 'Clubs cards' })).toBeInTheDocument();
      });
    });

    describe('riddle page', () => {
      const typeAnswer = async (user: ReturnType<typeof userEvent.setup>, answer: string) => {
        await user.click(await screen.findByRole('textbox', { name: 'Letter 1 of 5' }));
        await user.keyboard(answer);
      };

      it('requires a login, then shows the riddle of the QR code', async () => {
        const game = createFakeGame();
        const router = renderArea(createFakeAuth(), '/area/riddles/abc123xyz789', game);
        expect(await screen.findByRole('heading', { name: /welcome back/i })).toBeInTheDocument();
        await fillAndSubmit();

        expect(await screen.findByRole('heading', { name: '7 of Clubs' })).toBeInTheDocument();
        expect(screen.getByText('Lorem ipsum dolor sit amet.')).toBeInTheDocument();
        expect(screen.getAllByRole('textbox')).toHaveLength(5);
        expect(router.state.location.pathname).toBe('/area/riddles/abc123xyz789');
        expect(game.getRiddle).toHaveBeenCalledWith('abc123xyz789');
      });

      it('collects the card when the answer is right', async () => {
        const game = createFakeGame();
        renderArea(await loggedIn(), '/area/riddles/abc123xyz789', game);
        const user = userEvent.setup();

        const submit = await screen.findByRole('button', { name: 'Submit' });
        expect(submit).toBeDisabled();
        await typeAnswer(user, 'apple');
        expect(submit).toBeEnabled();
        await user.click(submit);

        expect(game.solveRiddle).toHaveBeenCalledWith('abc123xyz789', 'APPLE');
        expect(await screen.findByText(/you collected the 7 of clubs/i)).toBeInTheDocument();
        expect(screen.getByText('G')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'See your clubs' })).toHaveAttribute('href', '/area/suits/clubs');
        expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
      });

      it('says when the answer is wrong and lets the guest try again', async () => {
        renderArea(await loggedIn(), '/area/riddles/abc123xyz789');
        const user = userEvent.setup();
        await typeAnswer(user, 'pearl');
        await user.keyboard('{Enter}');

        expect(await screen.findByText(/not quite/i)).toBeInTheDocument();
        expect(screen.getByRole('textbox', { name: 'Letter 1 of 5' })).toHaveAttribute('aria-invalid', 'true');

        // Editing the answer clears the message.
        await user.click(screen.getByRole('textbox', { name: 'Letter 1 of 5' }));
        await user.keyboard('a');
        expect(screen.queryByText(/not quite/i)).not.toBeInTheDocument();
      });

      it('shows the card as collected when the riddle was already solved', async () => {
        const game = createFakeGame({ getRiddle: vi.fn(async () => ({ ...riddle, rank: 12, collected: true })) });
        renderArea(await loggedIn(), '/area/riddles/abc123xyz789', game);
        expect(await screen.findByText(/you collected the queen of clubs/i)).toBeInTheDocument();
        expect(screen.getByText('★')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Submit' })).not.toBeInTheDocument();
      });

      it('explains when the QR code points to an unknown riddle', async () => {
        const game = createFakeGame({
          getRiddle: vi.fn().mockRejectedValue(new GameError('not_found', 'This riddle does not exist or is not available yet.')),
        });
        renderArea(await loggedIn(), '/area/riddles/nope', game);
        expect(await screen.findByRole('alert')).toHaveTextContent(/does not exist/i);
        expect(screen.queryByRole('button', { name: /try again/i })).not.toBeInTheDocument();
      });
    });

    describe('game closed by the super admins', () => {
      const closed = { enabled: false, canPlay: false };

      it('tells the guests on the dashboard and keeps the four suits', async () => {
        renderArea(await loggedIn(), '/area', createFakeGame({ getPlayStatus: vi.fn(async () => closed) }));
        expect(await screen.findByText(/The game is paused for now/)).toBeInTheDocument();
        expect(screen.getAllByRole('link', { name: /Hearts|Diamonds|Spades|Clubs/ }).length).toBeGreaterThanOrEqual(4);
      });

      it('lets the guests open a heart and see its scene, but not upload a photo', async () => {
        const game = createFakeGame({ getPlayStatus: vi.fn(async () => closed) });
        renderArea(await loggedIn(), '/area/suits/hearts', game);
        const user = userEvent.setup();
        expect(await screen.findByText(/The game is paused for now/)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: '6 of hearts, collected' })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /^Photo challenge for/ })).not.toBeInTheDocument();

        await user.click(await screen.findByRole('button', { name: 'See the scene of the 5 of hearts' }));
        const dialog = await screen.findByRole('dialog');
        expect(await within(dialog).findByText('Someone dancing barefoot')).toBeInTheDocument();
        expect(game.drawPhotoScene).toHaveBeenCalled();
        expect(
          within(dialog).getByText(/you can look at your scene, but photos can be uploaded only once it opens/),
        ).toBeInTheDocument();
        expect(within(dialog).queryByLabelText(/choose a photo/i)).not.toBeInTheDocument();
        expect(within(dialog).queryByRole('button', { name: 'Upload photo' })).not.toBeInTheDocument();
      });

      it('lets the guests read a riddle from its QR code, but not answer it', async () => {
        const game = createFakeGame({ getPlayStatus: vi.fn(async () => closed) });
        renderArea(await loggedIn(), '/area/riddles/abc123xyz789', game);
        expect(await screen.findByText(riddle.text)).toBeInTheDocument();
        expect(await screen.findByText(/you can read the riddle and think it over, but answers/)).toBeInTheDocument();
        expect(screen.queryByRole('group', { name: /Your answer/ })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Submit' })).not.toBeInTheDocument();
        expect(game.solveRiddle).not.toHaveBeenCalled();
      });

      it('opens no diamonds card at all', async () => {
        const game = createFakeGame({ getPlayStatus: vi.fn(async () => closed) });
        renderArea(await loggedIn(), '/area/suits/diamonds', game);
        expect(await screen.findByText(/The game is paused for now/)).toBeInTheDocument();
        await screen.findByRole('list', { name: /diamonds/i });
        expect(screen.queryByRole('button', { name: /^Quiz/ })).not.toBeInTheDocument();
        expect(game.getQuizQuestion).not.toHaveBeenCalled();
      });

      it('shows the gallery but does not let the guests add photos', async () => {
        const game = createFakeGame({ getPlayStatus: vi.fn(async () => closed) });
        renderArea(await loggedIn(), '/area/gallery', game);
        const add = screen.getByRole('button', { name: 'Add your photos 📷' });
        await waitFor(() => expect(add).toBeDisabled());
        expect(add).toHaveAccessibleDescription(/new ones can be added only once it opens again/);
        await userEvent.setup().click(add);
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(game.addWeddingPhoto).not.toHaveBeenCalled();
      });

      it('hides the final guess of the spades too', async () => {
        const game = createFakeGame({
          getPlayStatus: vi.fn(async () => closed),
          getGuessStatus: vi.fn(async () => ({ ...guessStatus, complete: true, lengths: { firstName: 6, lastName: 7 } })),
        });
        renderArea(await loggedIn(), '/area/suits/spades', game);
        expect(await screen.findByText(/The game is paused for now/)).toBeInTheDocument();
        await screen.findByRole('button', { name: '6 of spades, collected' });
        expect(screen.queryByRole('region', { name: 'Guess who' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /^Hints? (and selfie )?of the/ })).not.toBeInTheDocument();
        expect(game.getGuessCard).not.toHaveBeenCalled();
      });

      it('lets organisers and super admins play on, telling them it is closed for the guests', async () => {
        const game = createFakeGame({ getPlayStatus: vi.fn(async () => ({ enabled: false, canPlay: true })) });
        renderArea(await loggedIn(), '/area/suits/hearts', game);
        expect(await screen.findByText(/The game is closed for the guests: you can still play/)).toBeInTheDocument();
        expect(await screen.findByRole('button', { name: 'Photo challenge for the 5 of hearts' })).toBeInTheDocument();
      });
    });

    describe('hearts photo challenge', () => {
      const photoFile = () => new File(['fake-jpeg'], 'party.jpg', { type: 'image/jpeg' });

      beforeEach(() => {
        // jsdom has no object URLs (used for the preview).
        URL.createObjectURL = vi.fn(() => 'blob:preview');
        URL.revokeObjectURL = vi.fn();
      });

      it('draws a scene on every press and collects the card on upload', async () => {
        const draws = ['Someone dancing barefoot', 'A group selfie with at least five people'];
        const game = createFakeGame({
          drawPhotoScene: vi.fn(async () => ({ submissionId: 's5', scene: draws.shift()!, locked: false, photoUrl: null })),
        });
        renderArea(await loggedIn(), '/area/suits/hearts', game);
        const user = userEvent.setup();

        const button = await screen.findByRole('button', { name: 'Photo challenge for the 5 of hearts' });
        await user.click(button);
        const dialog = await screen.findByRole('dialog', { name: 'Photo challenge · 5 of hearts' });
        expect(await within(dialog).findByText('Someone dancing barefoot')).toBeInTheDocument();

        // Closing and pressing again draws a new scene.
        await user.click(within(dialog).getByRole('button', { name: 'Close' }));
        await user.click(button);
        expect(await screen.findByText('A group selfie with at least five people')).toBeInTheDocument();
        expect(game.drawPhotoScene).toHaveBeenCalledTimes(2);
        expect(game.drawPhotoScene).toHaveBeenCalledWith('hearts5');

        const upload = screen.getByRole('button', { name: 'Upload photo' });
        expect(upload).toBeDisabled();
        await user.upload(screen.getByLabelText('Take or choose a photo'), photoFile());
        expect(screen.getByRole('img', { name: 'The photo you selected' })).toBeInTheDocument();
        await user.click(upload);

        expect(await screen.findByText('Photo uploaded! 🎉')).toBeInTheDocument();
        expect(game.uploadPhoto).toHaveBeenCalledWith('s5', expect.any(File));
        // The cards are reloaded in the background to show the new state.
        await waitFor(() => expect(game.getSuitCards).toHaveBeenCalledTimes(2));
      });

      it('keeps the scene of an uploaded photo: only the photo can change', async () => {
        const game = createFakeGame({
          drawPhotoScene: vi.fn(async () => ({
            submissionId: 's6',
            scene: 'The groom dancing with at least three girls',
            locked: true,
            photoUrl: 'http://pb/thumb.jpg',
          })),
        });
        renderArea(await loggedIn(), '/area/suits/hearts', game);
        const user = userEvent.setup();

        // The 6 of hearts is collected in the fake data: "Change photo".
        await user.click(await screen.findByRole('button', { name: 'Change the photo for the 6 of hearts' }));
        expect(await screen.findByText(/the scene stays the same/i)).toBeInTheDocument();
        expect(screen.getByRole('img', { name: 'Your current photo' })).toHaveAttribute('src', 'http://pb/thumb.jpg');
        expect(screen.getByLabelText('Choose a new photo')).toBeInTheDocument();
      });

      it('shows why an upload failed', async () => {
        const game = createFakeGame({
          uploadPhoto: vi.fn().mockRejectedValue(new GameError('invalid_photo', 'This photo cannot be uploaded.')),
        });
        renderArea(await loggedIn(), '/area/suits/hearts', game);
        const user = userEvent.setup();
        await user.click(await screen.findByRole('button', { name: 'Photo challenge for the 2 of hearts' }));
        await user.upload(await screen.findByLabelText('Take or choose a photo'), photoFile());
        await user.click(screen.getByRole('button', { name: 'Upload photo' }));
        expect(await screen.findByRole('alert')).toHaveTextContent('This photo cannot be uploaded.');
      });

      it('shows the rules and links to the gallery', async () => {
        renderArea(await loggedIn(), '/area/suits/hearts');
        const rules = await screen.findByRole('region', { name: 'Rules' });
        expect(rules).toHaveTextContent(/checked against the scene it was assigned/i);
        expect(screen.getByRole('link', { name: /see everyone's photos/i })).toHaveAttribute('href', '/area/gallery');
      });

      it('explains why a file that is not a photo is refused', async () => {
        const game = createFakeGame();
        renderArea(await loggedIn(), '/area/suits/hearts', game);
        const user = userEvent.setup({ applyAccept: false });
        await user.click(await screen.findByRole('button', { name: 'Photo challenge for the 2 of hearts' }));
        await user.upload(
          await screen.findByLabelText('Take or choose a photo'),
          new File(['%PDF'], 'invite.pdf', { type: 'application/pdf' }),
        );
        await user.click(screen.getByRole('button', { name: 'Upload photo' }));
        expect(await screen.findByRole('alert')).toHaveTextContent(/not a photo/i);
        expect(game.uploadPhoto).not.toHaveBeenCalled();
      });

      it('shows each suit its own rules plus the road to the King', async () => {
        renderArea(await loggedIn(), '/area/suits/clubs');
        const rules = await screen.findByRole('region', { name: 'Rules' });
        expect(rules).toHaveTextContent(/keep your eyes open/i);
        expect(rules).toHaveTextContent(/QR code/);
        expect(rules).toHaveTextContent(/spell the name of the Jack/i);
        expect(rules).toHaveTextContent(/discover the name of the Queen/i);
        expect(rules).not.toHaveTextContent(/📷|photo/i);
      });

      it('has no photo challenge on the other suits', async () => {
        renderArea(await loggedIn(), '/area/suits/clubs');
        await screen.findByRole('list', { name: 'Clubs cards' });
        expect(screen.queryByRole('button', { name: /photo/i })).not.toBeInTheDocument();
      });
    });

    describe('diamonds quiz', () => {
      it('shows the rules and the three lives', async () => {
        renderArea(await loggedIn(), '/area/suits/diamonds');
        const rules = await screen.findByRole('region', { name: 'Rules' });
        expect(rules).toHaveTextContent(/newlyweds/i);
        expect(rules).toHaveTextContent(/ask the other guests/i);
        expect(rules).toHaveTextContent(/carry them out before claiming the prize/i);
        expect(rules).toHaveTextContent(/Jack, Queen and King the question and its answers are told to you in person/i);
        expect(await screen.findByText('3 of 3 lives left')).toBeInTheDocument();
      });

      it('costs a life and brings a new question on a wrong answer, collects the card on the right one', async () => {
        const game = createFakeGame();
        renderArea(await loggedIn(), '/area/suits/diamonds', game);
        const user = userEvent.setup();

        await user.click(await screen.findByRole('button', { name: 'Quiz for the 5 of diamonds' }));
        const dialog = await screen.findByRole('dialog', { name: 'Quiz · 5 of diamonds' });
        expect(within(dialog).getByRole('group', { name: 'Question q1 about the couple?' })).toBeInTheDocument();
        const submit = within(dialog).getByRole('button', { name: 'Submit' });
        expect(submit).toBeDisabled();

        await user.click(within(dialog).getByRole('radio', { name: 'Wrong answer of q1' }));
        await user.click(submit);
        expect(game.answerQuiz).toHaveBeenCalledWith('diamonds5', 'q1', 'q1-wrong');
        expect(await within(dialog).findByRole('alert')).toHaveTextContent('you lost a life (2 left)');
        expect(within(dialog).getByRole('group', { name: 'Question q2 about the couple?' })).toBeInTheDocument();
        expect(screen.getByText('2 of 3 lives left')).toBeInTheDocument();

        await user.click(within(dialog).getByRole('radio', { name: 'Right answer of q2' }));
        await user.click(within(dialog).getByRole('button', { name: 'Submit' }));
        expect(await within(dialog).findByText('Right answer! 🎉')).toBeInTheDocument();
        expect(within(dialog).getByText('D')).toBeInTheDocument();
        await waitFor(() => expect(game.getSuitCards).toHaveBeenCalledTimes(2));
      });

      it('turns wrong answers into penalties once the lives are over', async () => {
        const game = createFakeGame({
          getQuizStatus: vi.fn(async () => ({ lives: 0, maxLives: 3, penalties: 1 })),
          answerQuiz: vi.fn(async () => ({
            correct: false as const,
            stale: false,
            question: quizQuestion('q3'),
            status: { lives: 0, maxLives: 3, penalties: 2 },
          })),
        });
        renderArea(await loggedIn(), '/area/suits/diamonds', game);
        const user = userEvent.setup();
        expect(await screen.findByText('0 of 3 lives left, 1 penalty')).toBeInTheDocument();

        await user.click(await screen.findByRole('button', { name: 'Quiz for the 2 of diamonds' }));
        await user.click(await screen.findByRole('radio', { name: 'Wrong answer of q1' }));
        await user.click(screen.getByRole('button', { name: 'Submit' }));
        expect(await screen.findByRole('alert')).toHaveTextContent('you got a penalty (2 so far)');
        expect(screen.getByText('0 of 3 lives left, 2 penalties')).toBeInTheDocument();
      });

      it('asks the Jack, Queen and King questions in person: only the number and the letters are shown', async () => {
        const game = createFakeGame({
          getQuizQuestion: vi.fn(async () => ({
            solved: false as const,
            status: fullLives,
            question: {
              questionId: 'kq',
              inPerson: true,
              number: 2,
              text: '',
              answers: ['A', 'B', 'C', 'D'].map((letter) => ({ id: `kq-${letter}`, text: letter })),
            },
          })),
        });
        renderArea(await loggedIn(), '/area/suits/diamonds', game);
        const user = userEvent.setup();

        await user.click(await screen.findByRole('button', { name: 'Quiz for the Jack of diamonds' }));
        const dialog = await screen.findByRole('dialog', { name: 'Quiz · Jack of diamonds' });
        expect(within(dialog).getByRole('group', { name: 'Question n° 2' })).toBeInTheDocument();
        expect(within(dialog).getByText(/will ask you this question/)).toHaveTextContent('in person');
        expect(within(dialog).getAllByRole('radio').map((radio) => radio.closest('label')?.textContent)).toEqual([
          'A',
          'B',
          'C',
          'D',
        ]);

        await user.click(within(dialog).getByRole('radio', { name: 'C' }));
        await user.click(within(dialog).getByRole('button', { name: 'Submit' }));
        expect(game.answerQuiz).toHaveBeenCalledWith('diamonds11', 'kq', 'kq-C');
      });

      it('shows a won card as won', async () => {
        const game = createFakeGame({
          getQuizQuestion: vi.fn(async () => ({ solved: true as const, letter: 'N', status: fullLives })),
        });
        renderArea(await loggedIn(), '/area/suits/diamonds', game);
        await userEvent.setup().click(await screen.findByRole('button', { name: 'Quiz won for the 6 of diamonds' }));
        expect(await screen.findByText('Right answer! 🎉')).toBeInTheDocument();
      });
    });

    describe('spades guess who', () => {
      /** Ace to 3 have their selfie: the 4 is the next card to play. */
      const progressSpades = () =>
        createFakeGame({
          getSuitCards: vi.fn(async (suit: Suit) =>
            suitCards(suit).map((card) => ({ ...card, collected: card.rank <= 3, letter: null })),
          ),
        });

      beforeEach(() => {
        URL.createObjectURL = vi.fn(() => 'blob:preview');
        URL.revokeObjectURL = vi.fn();
      });

      it('has no letters nor secret phrase: a collected spade shows a star', async () => {
        renderArea(await loggedIn(), '/area/suits/spades');
        const list = await screen.findByRole('list', { name: 'Spades cards' });
        expect(within(list).getAllByRole('listitem')).toHaveLength(10);
        expect(screen.queryByText(/secret phrase/i)).not.toBeInTheDocument();
        expect(screen.queryByText(/letters found/)).not.toBeInTheDocument();

        // The 6 is collected in the fake data (with letter "N" for the other suits).
        const six = screen.getByRole('button', { name: '6 of spades, collected' });
        await userEvent.setup().click(six);
        expect(six).toHaveAccessibleName('6 of spades, collected, showing the card back with a star');
        expect(six).toHaveTextContent('★');
        expect(six).not.toHaveTextContent('N');
      });

      it('explains the game in the rules, without the road to the King', async () => {
        renderArea(await loggedIn(), '/area/suits/spades');
        const rules = await screen.findByRole('region', { name: 'Rules' });
        expect(rules).toHaveTextContent(/guess who/i);
        expect(rules).toHaveTextContent(/take a selfie with them/i);
        expect(rules).toHaveTextContent(/Same person as before/);
        expect(rules).toHaveTextContent(/name and surname/i);
        expect(rules).not.toHaveTextContent(/name of the Jack|name of the Queen/i);
        expect(await screen.findByRole('region', { name: 'Guess who' })).toHaveTextContent(/collect all 10 spades/i);
        expect(rules).toHaveTextContent(/no 8, 9 and 10, so the Jack comes right after the 7/);
      });

      it('unlocks the cards in order: the next one needs the selfie of the previous card', async () => {
        renderArea(await loggedIn(), '/area/suits/spades', progressSpades());
        expect(await screen.findByRole('button', { name: 'Hint of the 4 of spades' })).toBeEnabled();
        expect(screen.getByRole('button', { name: 'Hints and selfie of the 3 of spades' })).toBeEnabled();
        expect(
          screen.getByRole('button', { name: 'Hint of the 5 of spades: locked until you collect the 4 of spades' }),
        ).toBeDisabled();
      });

      /** The spades up to the card of rank `last` are collected. */
      const spadesUpTo = (last: number) =>
        createFakeGame({
          getSuitCards: vi.fn(async (suit: Suit) =>
            suitCards(suit).map((card) => ({ ...card, collected: card.rank <= last, letter: null })),
          ),
        });

      it('has no 8, 9 and 10: the Jack waits for the 7, whose selfie unlocks it', async () => {
        const game = spadesUpTo(6);
        game.getGuessCard = vi.fn(async () => openGuessCard(7));
        renderArea(await loggedIn(), '/area/suits/spades', game);
        const user = userEvent.setup();
        expect(
          await screen.findByRole('button', {
            name: 'Hint of the Jack of spades: locked until you collect the 7 of spades',
          }),
        ).toBeDisabled();

        await user.click(screen.getByRole('button', { name: 'Hint of the 7 of spades' }));
        const dialog = await screen.findByRole('dialog', { name: 'Guess who · 7 of spades' });
        await user.click(await within(dialog).findByRole('button', { name: 'Same person as before' }));
        expect(await within(dialog).findByText(/the Jack of spades is unlocked/i)).toBeInTheDocument();
      });

      it('gives the Jack the hints of the Ace to the 7 plus its own, and the selfie of the 7 as the previous one', async () => {
        const game = spadesUpTo(7);
        game.getGuessCard = vi.fn(async () => openGuessCard(11));
        renderArea(await loggedIn(), '/area/suits/spades', game);
        await userEvent.setup().click(await screen.findByRole('button', { name: 'Hint of the Jack of spades' }));

        const dialog = await screen.findByRole('dialog', { name: 'Guess who · Jack of spades' });
        const hints = within(await within(dialog).findByRole('region', { name: 'The 8 hints so far' })).getAllByRole(
          'listitem',
        );
        expect(hints.map((hint) => hint.textContent?.replace(/Hint.*/, ''))).toEqual([
          'Ace',
          '2',
          '3',
          '4',
          '5',
          '6',
          '7',
          'Jack',
        ]);
        expect(within(dialog).getByRole('img', { name: 'Your selfie for the 7 of spades' })).toBeInTheDocument();
      });

      it('shows every hint so far and confirms the previous selfie for the same person', async () => {
        const game = progressSpades();
        renderArea(await loggedIn(), '/area/suits/spades', game);
        const user = userEvent.setup();

        await user.click(await screen.findByRole('button', { name: 'Hint of the 4 of spades' }));
        const dialog = await screen.findByRole('dialog', { name: 'Guess who · 4 of spades' });
        const hints = within(await within(dialog).findByRole('region', { name: 'The 4 hints so far' })).getAllByRole(
          'listitem',
        );
        expect(hints.map((hint) => hint.textContent)).toEqual([
          'AceHint 1 about your person',
          '2Hint 2 about your person',
          '3Hint 3 about your person',
          '4Hint 4 about your person' + 'new',
        ]);
        expect(within(dialog).getByRole('img', { name: 'Your selfie for the 3 of spades' })).toHaveAttribute(
          'src',
          'http://pb/previous.jpg',
        );

        await user.click(within(dialog).getByRole('button', { name: 'Same person as before' }));
        expect(await within(dialog).findByText('Card collected! 🎉')).toBeInTheDocument();
        expect(within(dialog).getByText(/same person as before: the selfie of the 3 of spades/i)).toBeInTheDocument();
        expect(within(dialog).getByText(/the 5 of spades is unlocked/i)).toBeInTheDocument();
        expect(game.confirmPreviousSelfie).toHaveBeenCalledWith('spades4');
        // The cards and the guess status are reloaded.
        await waitFor(() => expect(game.getSuitCards).toHaveBeenCalledTimes(2));
        expect(game.getGuessStatus).toHaveBeenCalledTimes(2);
      });

      it('uploads a new selfie when the person changes', async () => {
        const game = progressSpades();
        renderArea(await loggedIn(), '/area/suits/spades', game);
        const user = userEvent.setup();

        await user.click(await screen.findByRole('button', { name: 'Hint of the 4 of spades' }));
        const dialog = await screen.findByRole('dialog', { name: 'Guess who · 4 of spades' });
        const upload = await within(dialog).findByRole('button', { name: 'Upload selfie' });
        expect(upload).toBeDisabled();
        await user.upload(within(dialog).getByLabelText('Take a new selfie'), new File(['jpeg'], 'me.jpg', { type: 'image/jpeg' }));
        await user.click(upload);

        expect(await within(dialog).findByText('Card collected! 🎉')).toBeInTheDocument();
        expect(within(dialog).getByRole('img', { name: 'Your selfie for the 4 of spades' })).toBeInTheDocument();
        expect(game.uploadSelfie).toHaveBeenCalledWith('spades4', expect.any(File));
      });

      it('shows the selfie of a collected card, which cannot change', async () => {
        const game = progressSpades();
        game.getGuessCard = vi.fn(async () => collectedGuessCard(3, true));
        renderArea(await loggedIn(), '/area/suits/spades', game);
        await userEvent.setup().click(await screen.findByRole('button', { name: 'Hints and selfie of the 3 of spades' }));

        const dialog = await screen.findByRole('dialog', { name: 'Guess who · 3 of spades' });
        expect(await within(dialog).findByRole('img', { name: 'Your selfie for the 3 of spades' })).toBeInTheDocument();
        expect(within(dialog).getByText(/cannot be changed once sent/i)).toBeInTheDocument();
        expect(within(dialog).queryByRole('button', { name: /upload selfie|same person/i })).not.toBeInTheDocument();
      });

      it('asks the name and surname after the King, and completes the spades only when right', async () => {
        const game = createFakeGame({
          getGuessStatus: vi.fn(async () => ({ ...guessStatus, complete: true, lengths: { firstName: 6, lastName: 7 } })),
        });
        renderArea(await loggedIn(), '/area/suits/spades', game);
        const user = userEvent.setup();

        const panel = await screen.findByRole('region', { name: 'Guess who' });
        const submit = await within(panel).findByRole('button', { name: 'Submit' });
        expect(within(panel).getAllByRole('textbox', { name: /^Name letter/ })).toHaveLength(6);
        expect(within(panel).getAllByRole('textbox', { name: /^Surname letter/ })).toHaveLength(7);
        expect(submit).toBeDisabled();

        await user.type(within(panel).getByRole('textbox', { name: 'Name letter 1 of 6' }), 'Mariaa');
        await user.type(within(panel).getByRole('textbox', { name: 'Surname letter 1 of 7' }), 'Bianchi');
        await user.click(submit);
        expect(await within(panel).findByText(/that is not your person/i)).toBeInTheDocument();
        expect(game.solveGuess).toHaveBeenCalledWith('MARIAA', 'BIANCHI');

        await user.type(within(panel).getByRole('textbox', { name: 'Name letter 1 of 6' }), 'giulia');
        expect(within(panel).queryByText(/that is not your person/i)).not.toBeInTheDocument();
        await user.click(submit);
        expect(await within(panel).findByText('Giulia Bianchi')).toBeInTheDocument();
        expect(within(panel).getByRole('status')).toHaveTextContent('You found Giulia Bianchi! The spades are complete.');
      });

      it('marks the spades as found on the dashboard', async () => {
        const game = createFakeGame({
          getProgress: vi.fn(async () => ({ ...progress, spades: { collected: 10, total: 10, found: true } })),
        });
        renderArea(await loggedIn(), '/area', game);
        const spades = await screen.findByRole('link', { name: 'Spades: 10 of 10 cards collected, person found' });
        expect(spades).toHaveTextContent('Person found ✓');
      });
    });

    describe('gallery', () => {
      const photo = (n: number, updated: string): GalleryPhoto => ({
        id: `p${n}`,
        challenge: { suit: 'hearts', rank: n, scene: `Scene ${n}` },
        player: `Guest${n}`,
        own: false,
        thumbUrl: `http://pb/${n}-480.jpg`,
        largeUrl: `http://pb/${n}-1200.jpg`,
        updated,
      });
      /** A free wedding photo: no card, no scene. */
      const free = (n: number, updated: string, own = false): GalleryPhoto => ({
        ...photo(n, updated),
        id: `f${n}`,
        challenge: null,
        own,
      });
      const jpeg = (name: string) => new File([new Uint8Array(64)], name, { type: 'image/jpeg' });

      it('shows the photos, loads more on demand and enlarges one on click', async () => {
        const getGallery = vi
          .fn<GameRepository['getGallery']>()
          .mockResolvedValueOnce({ items: [photo(3, '2026-10-15 10:03'), photo(2, '2026-10-15 10:02')], hasMore: true })
          .mockResolvedValueOnce({ items: [photo(2, '2026-10-15 10:02'), photo(1, '2026-10-15 10:01')], hasMore: false });
        renderArea(await loggedIn(), '/area/gallery', createFakeGame({ getGallery }));
        const user = userEvent.setup();

        const list = await screen.findByRole('list', { name: 'Photos' });
        expect(within(list).getAllByRole('button')).toHaveLength(2);
        await user.click(screen.getByRole('button', { name: 'Load more photos' }));
        // Page 2 overlaps page 1 (new uploads shift pages): no duplicates.
        await waitFor(() => expect(within(list).getAllByRole('button')).toHaveLength(3));
        expect(getGallery).toHaveBeenLastCalledWith(2, 24);
        expect(screen.queryByRole('button', { name: 'Load more photos' })).not.toBeInTheDocument();

        await user.click(within(list).getByRole('button', { name: 'Scene 3, by Guest3 (3 of hearts)' }));
        const dialog = await screen.findByRole('dialog', { name: 'Scene 3' });
        // Protected files: the URL carries the file token.
        expect(within(dialog).getByRole('img', { name: 'Scene 3' })).toHaveAttribute('src', 'http://pb/3-1200.jpg?token=file-token');
      });

      it('adds new and replaced photos at the top every few seconds', async () => {
        vi.useFakeTimers({ shouldAdvanceTime: true });
        try {
          const getGalleryUpdates = vi
            .fn<GameRepository['getGalleryUpdates']>()
            .mockResolvedValue([photo(4, '2026-10-15 10:04'), photo(1, '2026-10-15 10:05')]);
          const game = createFakeGame({
            getGallery: vi.fn(async () => ({ items: [photo(2, '2026-10-15 10:02'), photo(1, '2026-10-15 10:01')], hasMore: false })),
            getGalleryUpdates,
          });
          renderArea(await loggedIn(), '/area/gallery', game);
          const list = await screen.findByRole('list', { name: 'Photos' });

          await act(async () => {
            await vi.advanceTimersByTimeAsync(20_000);
          });
          expect(getGalleryUpdates).toHaveBeenCalledWith('2026-10-15 10:02');
          const names = within(list).getAllByRole('button').map((b) => b.getAttribute('aria-label')?.split(',')[0]);
          expect(names).toEqual(['Scene 4', 'Scene 1', 'Scene 2']);
          expect(screen.getByText('1 new photo')).toBeInTheDocument();
        } finally {
          vi.useRealTimers();
        }
      });

      it('labels a free wedding photo with the name of the guest only', async () => {
        const getGallery = vi.fn(async () => ({
          items: [free(5, '2026-10-15 10:05'), photo(3, '2026-10-15 10:03')],
          hasMore: false,
        }));
        renderArea(await loggedIn(), '/area/gallery', createFakeGame({ getGallery }));
        const user = userEvent.setup();

        const list = await screen.findByRole('list', { name: 'Photos' });
        const tile = within(list).getByRole('button', { name: 'Photo by Guest5' });
        // No card badge: just the name.
        expect(tile).toHaveTextContent(/^Guest5$/);
        expect(within(list).getByRole('button', { name: /Scene 3/ })).toHaveTextContent('3♥');

        await user.click(tile);
        const dialog = await screen.findByRole('dialog', { name: 'Photo by Guest5' });
        expect(dialog).toHaveTextContent('Taken by Guest5');
        expect(dialog).not.toHaveTextContent(/hearts/i);
        // Somebody else's photo: no delete.
        expect(within(dialog).queryByRole('button', { name: 'Delete this photo' })).not.toBeInTheDocument();
      });

      it('lets anyone add several wedding photos at once, shown at the top straight away', async () => {
        let n = 10;
        const addWeddingPhoto = vi.fn(async () => free(++n, `2026-10-15 11:0${n - 10}`, true));
        const game = createFakeGame({
          getGallery: vi.fn(async () => ({ items: [photo(2, '2026-10-15 10:02')], hasMore: false })),
          addWeddingPhoto,
        });
        renderArea(await loggedIn(), '/area/gallery', game);
        const user = userEvent.setup();

        await user.click(await screen.findByRole('button', { name: /add your photos/i }));
        const dialog = await screen.findByRole('dialog', { name: 'Add your wedding photos' });
        const upload = within(dialog).getByRole('button', { name: 'Upload photo' });
        expect(upload).toBeDisabled();

        await user.upload(within(dialog).getByLabelText('Take or choose photos'), [jpeg('a.jpg'), jpeg('b.jpg')]);
        expect(within(dialog).getByRole('list', { name: '2 photos selected' })).toBeInTheDocument();
        await user.click(within(dialog).getByRole('button', { name: 'Upload 2 photos' }));

        expect(await within(dialog).findByText('2 photos added! 🎉')).toBeInTheDocument();
        expect(addWeddingPhoto).toHaveBeenCalledTimes(2);
        await user.click(within(dialog).getByRole('button', { name: /close/i }));
        const names = within(screen.getByRole('list', { name: 'Photos' }))
          .getAllByRole('button')
          .map((b) => b.getAttribute('aria-label')?.split(',')[0]);
        expect(names).toEqual(['Photo by Guest12', 'Photo by Guest11', 'Scene 2']);
      });

      it('adds the photos it can and says why the others were not added', async () => {
        const addWeddingPhoto = vi
          .fn<GameRepository['addWeddingPhoto']>()
          .mockResolvedValueOnce(free(1, '2026-10-15 11:01', true))
          .mockRejectedValueOnce(
            new GameError('rejected', 'You have already added 50 photos: delete one to add another.'),
          );
        renderArea(await loggedIn(), '/area/gallery', createFakeGame({ addWeddingPhoto }));
        const user = userEvent.setup();

        await user.click(await screen.findByRole('button', { name: /add your photos/i }));
        const dialog = await screen.findByRole('dialog', { name: 'Add your wedding photos' });
        await user.upload(within(dialog).getByLabelText('Take or choose photos'), [jpeg('a.jpg'), jpeg('b.jpg')]);
        await user.click(within(dialog).getByRole('button', { name: 'Upload 2 photos' }));

        const result = await within(dialog).findByRole('status');
        expect(result).toHaveTextContent('Photo added! 🎉');
        expect(result).toHaveTextContent('1 photo was not added: You have already added 50 photos');
      });

      it('lets the guest delete their own free photo, after a confirmation', async () => {
        const deleteWeddingPhoto = vi.fn(async () => {});
        const game = createFakeGame({
          getGallery: vi.fn(async () => ({
            items: [free(7, '2026-10-15 10:07', true), photo(2, '2026-10-15 10:02')],
            hasMore: false,
          })),
          deleteWeddingPhoto,
        });
        renderArea(await loggedIn(), '/area/gallery', game);
        const user = userEvent.setup();

        const list = await screen.findByRole('list', { name: 'Photos' });
        await user.click(within(list).getByRole('button', { name: 'Photo by Guest7' }));
        const dialog = await screen.findByRole('dialog', { name: 'Photo by Guest7' });
        await user.click(within(dialog).getByRole('button', { name: 'Delete this photo' }));
        // Changing one's mind keeps it.
        await user.click(within(dialog).getByRole('button', { name: 'Keep it' }));
        expect(deleteWeddingPhoto).not.toHaveBeenCalled();
        await user.click(within(dialog).getByRole('button', { name: 'Delete this photo' }));
        await user.click(within(dialog).getByRole('button', { name: 'Yes, delete it' }));

        expect(deleteWeddingPhoto).toHaveBeenCalledWith('f7');
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(within(list).getAllByRole('button')).toHaveLength(1);
      });

      it("never offers to delete a photo challenge photo, even one's own", async () => {
        const mine = { ...photo(4, '2026-10-15 10:04'), own: true };
        renderArea(
          await loggedIn(),
          '/area/gallery',
          createFakeGame({ getGallery: vi.fn(async () => ({ items: [mine], hasMore: false })) }),
        );
        const user = userEvent.setup();
        await user.click(await screen.findByRole('button', { name: /Scene 4/ }));
        const dialog = await screen.findByRole('dialog', { name: 'Scene 4' });
        expect(within(dialog).queryByRole('button', { name: 'Delete this photo' })).not.toBeInTheDocument();
      });

      it('keeps asking for the photos of others newer than the last refresh, not than a photo just added', async () => {
        vi.useFakeTimers({ shouldAdvanceTime: true });
        try {
          const getGalleryUpdates = vi.fn<GameRepository['getGalleryUpdates']>().mockResolvedValue([]);
          const game = createFakeGame({
            getGallery: vi.fn(async () => ({ items: [photo(2, '2026-10-15 10:02')], hasMore: false })),
            getGalleryUpdates,
            addWeddingPhoto: vi.fn(async () => free(9, '2026-10-15 10:09', true)),
          });
          renderArea(await loggedIn(), '/area/gallery', game);
          const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

          await user.click(await screen.findByRole('button', { name: /add your photos/i }));
          const dialog = await screen.findByRole('dialog', { name: 'Add your wedding photos' });
          await user.upload(within(dialog).getByLabelText('Take or choose photos'), jpeg('a.jpg'));
          await user.click(within(dialog).getByRole('button', { name: 'Upload photo' }));
          await within(dialog).findByText('Photo added! 🎉');

          await act(async () => {
            await vi.advanceTimersByTimeAsync(20_000);
          });
          // A photo another guest uploaded at 10:05 is still found.
          expect(getGalleryUpdates).toHaveBeenLastCalledWith('2026-10-15 10:02');
        } finally {
          vi.useRealTimers();
        }
      });

      it('invites to take the first photo when the gallery is empty', async () => {
        renderArea(await loggedIn(), '/area/gallery');
        expect(await screen.findByText(/no photos yet/i)).toBeInTheDocument();
      });
    });
  });

  describe('sign-up secret code', () => {
    async function fillSignup(code: string) {
      const user = userEvent.setup();
      await user.type(await screen.findByLabelText(/full name/i), 'Anna Verdi');
      await user.type(screen.getByLabelText(/^e-mail$/i), 'anna@example.com');
      await user.type(screen.getByLabelText(/^password$/i, { selector: 'input' }), 'password123');
      await user.type(screen.getByLabelText(/confirm password/i, { selector: 'input' }), 'password123');
      if (code) await user.type(screen.getByLabelText(/secret code/i), code);
      await user.click(screen.getByRole('button', { name: /create account/i }));
    }

    it('requires the secret code before calling the server', async () => {
      const auth = createFakeAuth();
      renderArea(auth, '/area/signup');
      await fillSignup('');
      expect(await screen.findByText('Please enter the secret code.')).toBeInTheDocument();
      expect(auth.signUp).not.toHaveBeenCalled();
    });

    it('sends the code and shows the server verdict on the field', async () => {
      const auth = createFakeAuth({
        signUp: vi.fn().mockRejectedValue(
          new AuthError('validation', 'Please check the highlighted fields.', { secretCode: 'This secret code is not correct.' }),
        ),
      });
      renderArea(auth, '/area/signup');
      await fillSignup(' #party ');
      expect(auth.signUp).toHaveBeenCalledWith(expect.objectContaining({ secretCode: '#party' }));
      expect(await screen.findByText('This secret code is not correct.')).toBeInTheDocument();
      expect(screen.getByLabelText(/secret code/i)).toHaveAttribute('aria-invalid', 'true');
    });
  });

  describe('organisers', () => {
    async function loggedInAdmin() {
      const auth = createFakeAuth();
      await auth.login('admin@example.com', 'x');
      return auth;
    }

    it('gives organisers two tabs: their game, and the suits they organise', async () => {
      const router = renderArea(await loggedInAdmin(), '/area');

      // Their own game, like every guest.
      expect(await screen.findByRole('link', { name: 'Hearts: 3 of 13 cards collected' })).toHaveAttribute('href', '/area/suits/hearts');
      expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['🎴 My game', '✎ Organise']);
      expect(screen.getByRole('tab', { name: /My game/ })).toHaveAttribute('aria-selected', 'true');
      // The suits to edit are not repeated under the game any more.
      expect(screen.queryByRole('heading', { name: '♣︎ Clubs' })).not.toBeInTheDocument();

      const user = userEvent.setup();
      await user.click(screen.getByRole('tab', { name: /Organise/ }));
      // One sub-tab per suit, the first one open.
      expect(await screen.findByRole('heading', { name: '♥︎ Hearts' })).toBeInTheDocument();
      expect(router.state.location.pathname).toBe('/area/admin/hearts');
      expect(screen.getByRole('tab', { name: /Organise/ })).toHaveAttribute('aria-selected', 'true');
      const suits = within(screen.getByRole('tablist', { name: 'Suits' })).getAllByRole('tab');
      // With the number of things left in each.
      expect(suits.map((tab) => tab.textContent)).toEqual(['♥︎ Hearts10', '♦︎ Diamonds10', '♠︎ Spades', '♣︎ Clubs12']);
      expect(screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual([
        'Before the wedding',
        '♥︎ Hearts',
      ]);
      await user.click(screen.getByRole('tab', { name: /Clubs/ }));
      expect(router.state.location.pathname).toBe('/area/admin/clubs');
      expect(await screen.findByRole('heading', { name: '♣︎ Clubs' })).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: '♥︎ Hearts' })).not.toBeInTheDocument();
      // The sign-up code and the site settings are for super admins.
      expect(screen.queryByLabelText(/code guests need/i)).not.toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /Site settings/ })).not.toBeInTheDocument();
    });

    it('lets the organisers write the letters hint of their suits, saved as they type', async () => {
      const admin = createFakeAdmin();
      const router = renderArea(await loggedInAdmin(), '/area/admin/clubs', createFakeGame(), admin);
      const user = userEvent.setup();
      const field = await screen.findByLabelText('Letters hint of the clubs');
      expect(field).toHaveValue('Look for the tallest one');
      await user.clear(field);
      await user.type(field, 'Look for the tallest one, with a hat');
      await waitFor(
        () => expect(admin.setLettersHint).toHaveBeenCalledWith('clubs', 'Look for the tallest one, with a hat'),
        { timeout: 3000 },
      );
      expect(admin.setLettersHint).toHaveBeenCalledTimes(1);
      // Emptied: no hint (saved too).
      await user.clear(field);
      await user.tab();
      await waitFor(() => expect(admin.setLettersHint).toHaveBeenLastCalledWith('clubs', ''));
      // Spades have the people to find instead.
      await act(() => router.navigate('/area/admin/spades'));
      await screen.findByRole('region', { name: 'Guess who: the people to find' });
      expect(screen.queryByLabelText(/Letters hint/)).not.toBeInTheDocument();
    });

    it('frames in red the cards with something missing, and counts what is left', async () => {
      const admin = createFakeAdmin();
      const router = renderArea(await loggedInAdmin(), '/area/admin/clubs', createFakeGame(), admin);
      const user = userEvent.setup();

      const overview = await screen.findByRole('region', { name: 'Before the wedding' });
      // 12 clubs without solution, 10 hearts and 10 diamonds without letter; spades have people.
      expect(within(overview).getByText('32 things still need to be set.')).toBeInTheDocument();
      expect(within(overview).getByText(/The wedding is in \d+ days\.|The wedding is (today|tomorrow|over)/)).toBeInTheDocument();
      expect(overview).toHaveTextContent('Clubs: 12 of 13 cards to set');
      expect(overview).toHaveTextContent('Spades: 2 people to find ✓');

      const clubs = screen.getByRole('list', { name: 'Cards of the clubs' });
      expect(within(clubs).getAllByRole('link')).toHaveLength(13);
      const two = within(clubs).getByRole('link', { name: '2 of clubs: the solution to set' });
      expect(two).toHaveAttribute('href', '/area/admin/cards/clubs/2');
      expect(two.className).toMatch(/tileTodo/);
      const seven = within(clubs).getByRole('link', { name: '7 of clubs: all set' });
      expect(seven.className).toMatch(/tileDone/);

      await user.click(screen.getByRole('tab', { name: /Diamonds/ }));
      expect(await screen.findByRole('link', { name: 'Ace of diamonds: the letter to set' })).toBeInTheDocument();
      await user.click(within(overview).getByRole('link', { name: '♥︎ Hearts' }));
      expect(await screen.findByRole('link', { name: 'King of hearts: all set' })).toBeInTheDocument();

      // Spades have nothing per card: their people to find, edited in their sub-tab.
      await act(() => router.navigate('/area/admin/spades'));
      const people = await screen.findByRole('region', { name: 'Guess who: the people to find' });
      const mario = (await within(people).findByText('Mario Rossi')).closest('details')!;
      await user.click(within(mario).getByText('Mario Rossi'));
      await user.click(within(mario).getByRole('button', { name: 'Delete' }));
      await user.click(within(mario).getByRole('button', { name: 'Confirm delete' }));
      expect(admin.deletePerson).toHaveBeenCalledWith('p2');
      // The overview follows at once.
      await waitFor(() => expect(overview).toHaveTextContent('Spades: 1 person to find ✓'));
    });

    it('gives the organiser of some suits only those suits, and the game', async () => {
      const auth = createFakeAuth();
      await auth.login('clubshearts@example.com', 'x');
      const router = renderArea(auth, '/area/admin/diamonds');

      expect(await screen.findByText('You organise clubs and hearts: prepare their cards here. You play the game like every other guest.')).toBeInTheDocument();
      // Not one of theirs: the first of their suits instead.
      expect(await screen.findByRole('heading', { name: '♣︎ Clubs' })).toBeInTheDocument();
      expect(router.state.location.pathname).toBe('/area/admin/clubs');
      const suits = within(screen.getByRole('tablist', { name: 'Suits' })).getAllByRole('tab');
      expect(suits.map((tab) => tab.textContent?.replace(/\d+$/, ''))).toEqual(['♣︎ Clubs', '♥︎ Hearts']);
    });

    it('opens only the cards of the suits the organiser has', async () => {
      const auth = createFakeAuth();
      await auth.login('clubs@example.com', 'x');
      const router = renderArea(auth, '/area/admin/cards/clubs/7');
      expect(await screen.findByRole('article', { name: '7 of clubs' })).toBeInTheDocument();

      await act(() => router.navigate('/area/admin/cards/hearts/3'));
      expect(await screen.findByRole('tab', { name: /My game/ })).toBeInTheDocument();
      expect(router.state.location.pathname).toBe('/area');
    });

    it('sends old links to a suit page to its cards, and keeps a nonsense card out', async () => {
      const router = renderArea(await loggedInAdmin(), '/area/admin/suits/clubs');
      expect(await screen.findByRole('heading', { name: '♣︎ Clubs' })).toBeInTheDocument();
      expect(router.state.location.pathname).toBe('/area/admin/clubs');

      await act(() => router.navigate('/area/admin/cards/clubs/14'));
      await waitFor(() => expect(router.state.location.pathname).toBe('/area/admin/hearts'));
      await act(() => router.navigate('/area/admin/cards/spades/3'));
      await waitFor(() => expect(router.state.location.pathname).toBe('/area/admin/spades'));
    });

    it('nobody else gets the organisers tab', async () => {
      const auth = createFakeAuth();
      await auth.login('anna@example.com', 'x');
      const router = renderArea(auth, '/area');
      await screen.findByRole('link', { name: 'Hearts: 3 of 13 cards collected' });
      expect(screen.queryByRole('tab')).not.toBeInTheDocument();

      await act(() => router.navigate('/area/admin'));
      expect(router.state.location.pathname).toBe('/area');
    });

    it('gives super admins the site settings in the organisers tab, not the sign-up code', async () => {
      const admin = createFakeAdmin();
      const auth = createFakeAuth();
      await auth.login('super@example.com', 'x');
      renderArea(auth, '/area/admin', createFakeGame(), admin);

      expect(await screen.findByRole('link', { name: /Site settings/ })).toHaveAttribute('href', '/area/site');
      expect(screen.queryByLabelText(/code guests need/i)).not.toBeInTheDocument();
      expect(admin.getSettings).not.toHaveBeenCalled();
    });

    it('keeps guests out of the admin pages', async () => {
      const router = renderArea(await (async () => {
        const auth = createFakeAuth();
        await auth.login('anna@example.com', 'x');
        return auth;
      })(), '/area/admin/cards/clubs/1');
      expect(await screen.findByRole('heading', { name: /hello, anna/i })).toBeInTheDocument();
      expect(router.state.location.pathname).toBe('/area');
    });

    it('saves the letter, riddle and solution of a club by themselves, one field at a time', async () => {
      const admin = createFakeAdmin();
      const router = renderArea(await loggedInAdmin(), '/area/admin/cards/clubs/2', createFakeGame(), admin);
      const user = userEvent.setup();

      const two = await screen.findByRole('article', { name: '2 of clubs' });
      expect(screen.getByText('Still to set: the solution.')).toBeInTheDocument();
      // No Save button: the texts save themselves.
      expect(within(two).queryByRole('button', { name: /^Save/ })).not.toBeInTheDocument();
      expect(within(two).getByText('Saved as you type.')).toBeInTheDocument();

      // Once the typing stops...
      await user.clear(within(two).getByLabelText('Secret letter'));
      expect(within(two).getByText('Empty: not saved')).toBeInTheDocument();
      await user.type(within(two).getByLabelText('Secret letter'), 'z');
      await waitFor(() => expect(admin.updateCard).toHaveBeenCalledWith('c2', { letter: 'Z' }), { timeout: 3000 });
      // ...or at once when the field is left.
      await user.type(within(two).getByLabelText('Solution'), 'big apple');
      await user.tab();
      await waitFor(() => expect(admin.updateCard).toHaveBeenCalledWith('c2', { solution: 'big apple' }));
      expect(admin.updateCard).toHaveBeenCalledTimes(2);
      await waitFor(() => expect(within(two).getByLabelText('Solution')).toHaveValue('BIGAPPLE'));
      // The answer of the solution (the whole card, with the letter as first loaded) does not undo the letter.
      expect(within(two).getByLabelText('Secret letter')).toHaveValue('Z');
      expect(within(two).getAllByText('Saved ✓')).toHaveLength(2);
      // Nothing missing any more: the page says so at once.
      expect(screen.getByText('Everything is set on this card ✓')).toBeInTheDocument();

      // The next card, then back: the saved card is not reloaded stale.
      await user.click(screen.getByRole('link', { name: '3 of clubs →' }));
      expect(router.state.location.pathname).toBe('/area/admin/cards/clubs/3');
      expect(await screen.findByRole('article', { name: '3 of clubs' })).toBeInTheDocument();
      await user.click(screen.getByRole('link', { name: '← 2 of clubs' }));
      expect(within(await screen.findByRole('article', { name: '2 of clubs' })).getByLabelText('Solution')).toHaveValue('BIGAPPLE');

      // Face cards: riddle and solution, but no letter.
      await act(() => router.navigate('/area/admin/cards/clubs/13'));
      const king = await screen.findByRole('article', { name: 'King of clubs' });
      expect(within(king).queryByLabelText('Secret letter')).not.toBeInTheDocument();
      expect(within(king).getByLabelText('Riddle')).toHaveValue('Riddle 13');
      expect(screen.queryByRole('link', { name: /→/ })).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: '← Back to the organisers' })).toHaveAttribute('href', '/area/admin/clubs');
    });

    it('shows the server errors next to the field', async () => {
      const admin = createFakeAdmin({
        updateCard: vi.fn().mockRejectedValue(
          new AdminError('validation', 'Please check the highlighted values.', { solution: 'Invalid value format.' }),
        ),
      });
      renderArea(await loggedInAdmin(), '/area/admin/cards/clubs/2', createFakeGame(), admin);
      const user = userEvent.setup();
      const two = await screen.findByRole('article', { name: '2 of clubs' });
      await user.type(within(two).getByLabelText('Solution'), 'pear');
      await user.tab();
      expect(await within(two).findByText('Invalid value format.')).toBeInTheDocument();
      expect(within(two).getByText('Not saved: try again')).toBeInTheDocument();
      expect(within(two).getByLabelText('Solution')).toHaveAttribute('aria-invalid', 'true');
      expect(screen.getByText('Still to set: the solution.')).toBeInTheDocument();

      // Fixing the value clears the error.
      await user.type(within(two).getByLabelText('Solution'), 's');
      expect(within(two).queryByText('Invalid value format.')).not.toBeInTheDocument();
    });

    it('adds, edits and deletes the scenes of a heart', async () => {
      const admin = createFakeAdmin();
      const router = renderArea(await loggedInAdmin(), '/area/admin/cards/hearts/3', createFakeGame(), admin);
      const user = userEvent.setup();

      const three = await screen.findByRole('article', { name: '3 of hearts' });
      // Edits save themselves once the typing stops: no Save buttons.
      expect(within(three).queryByRole('button', { name: /Save/ })).not.toBeInTheDocument();
      const scene = within(three).getByLabelText('Scene 1 of the 3 of hearts');
      await user.clear(scene);
      expect(within(three).getByText('A scene needs its text: an empty one is not saved.')).toBeInTheDocument();
      await user.type(scene, 'A juggler');
      await waitFor(() => expect(admin.updateScene).toHaveBeenCalledWith('s3', 'A juggler'), { timeout: 3000 });
      expect(admin.updateScene).toHaveBeenCalledTimes(1);
      expect(await within(three).findByText('Saved ✓')).toBeInTheDocument();

      await user.type(within(three).getByLabelText('New scene for the 3 of hearts'), 'Three hats on one head');
      await user.click(within(three).getByRole('button', { name: 'Add scene' }));
      expect(admin.addScene).toHaveBeenCalledWith('h3', 'Three hats on one head');
      expect(await within(three).findByText('(2)')).toBeInTheDocument();

      await user.click(within(three).getByRole('button', { name: 'Delete scene 1 of the 3 of hearts' }));
      await user.click(within(three).getByRole('button', { name: 'Confirm delete' }));
      expect(admin.deleteScene).toHaveBeenCalledWith('s3');
      expect(await within(three).findByText('(1)')).toBeInTheDocument();

      // Face hearts: the scene is told in person.
      await act(() => router.navigate('/area/admin/cards/hearts/12'));
      expect(within(await screen.findByRole('article', { name: 'Queen of hearts' })).getByText(/told in person/i)).toBeInTheDocument();
    });

    it('adds, edits and fixes the correct answer of diamonds quiz questions', async () => {
      const admin = createFakeAdmin();
      renderArea(await loggedInAdmin(), '/area/admin/cards/diamonds/5', createFakeGame(), admin);
      const user = userEvent.setup();

      const five = await screen.findByRole('article', { name: '5 of diamonds' });
      expect(within(five).getByLabelText('Text of question 1 of the 5 of diamonds')).toHaveValue('Where did they meet? (5)');

      // The correct answer cannot be deleted; moving the mark is one click.
      expect(within(five).getByRole('button', { name: 'Delete answer 1 of question 1 of the 5 of diamonds' })).toBeDisabled();
      await user.click(within(five).getByRole('radio', { name: 'Answer 2 is the correct one' }));
      expect(admin.updateAnswer).toHaveBeenCalledWith('dq5-b', { correct: true });
      await waitFor(() => expect(within(five).getByRole('radio', { name: 'Answer 2 is the correct one' })).toBeChecked());

      // Texts save themselves once the typing stops: no Save buttons.
      const firstQuestion = within(five).getByRole('group', { name: 'question 1 of the 5 of diamonds' });
      expect(within(firstQuestion).queryByRole('button', { name: /Save/ })).not.toBeInTheDocument();
      const question = within(five).getByLabelText('Text of question 1 of the 5 of diamonds');
      await user.clear(question);
      expect(within(five).getByText('A question needs its text: an empty one is not saved.')).toBeInTheDocument();
      await user.type(question, 'Where did they first meet?');
      await waitFor(() => expect(admin.updateQuestion).toHaveBeenCalledWith('dq5', 'Where did they first meet?'), {
        timeout: 3000,
      });
      // One save for the whole sentence, not one per key.
      expect(admin.updateQuestion).toHaveBeenCalledTimes(1);
      expect(await within(five).findAllByText('Saved ✓')).not.toHaveLength(0);
      // An answer, saved at once when the field is left.
      const answer = within(five).getByLabelText('Answer 1 of question 1 of the 5 of diamonds');
      await user.clear(answer);
      await user.type(answer, 'At school');
      await user.tab();
      await waitFor(() => expect(admin.updateAnswer).toHaveBeenCalledWith(expect.any(String), { text: 'At school' }));

      await user.type(within(five).getByLabelText('New answer for question 1 of the 5 of diamonds'), 'In Rome');
      await user.click(within(five).getByRole('button', { name: 'Add answer' }));
      expect(admin.addAnswer).toHaveBeenCalledWith('dq5', { text: 'In Rome' });

      // New question: text, answers, correct one.
      const addQuestion = within(five).getByRole('button', { name: 'Add question' });
      expect(addQuestion).toBeDisabled();
      await user.type(within(five).getByLabelText('New question text for the 5 of diamonds'), 'Favourite colour?');
      await user.type(within(five).getByLabelText('New answer 1 for the 5 of diamonds'), 'Blue');
      await user.type(within(five).getByLabelText('New answer 2 for the 5 of diamonds'), 'Green');
      await user.click(within(five).getByRole('radio', { name: 'New answer 2 is the correct one' }));
      await user.click(addQuestion);
      expect(admin.addQuestion).toHaveBeenCalledWith('d5', {
        text: 'Favourite colour?',
        answers: [
          { text: 'Blue', correct: false },
          { text: 'Green', correct: true },
        ],
      });
      expect(await within(five).findByText('(2)')).toBeInTheDocument();
    });

    it('numbers the in-person questions of the face diamonds and letters their answers', async () => {
      const router = renderArea(await loggedInAdmin(), '/area/admin/cards/diamonds/12');
      const queen = await screen.findByRole('article', { name: 'Queen of diamonds' });
      expect(within(queen).getByRole('group', { name: 'Question n° 1' })).toBeInTheDocument();
      expect(within(queen).getByText(/asked in person/i)).toBeInTheDocument();
      const answers = within(within(queen).getByRole('group', { name: 'Question n° 1' })).getAllByRole('listitem');
      expect(answers.map((item) => item.textContent?.trim()[0])).toEqual(['A', 'B']);

      // Numbered cards are read by the guests themselves: no numbering.
      await act(() => router.navigate('/area/admin/cards/diamonds/5'));
      const five = await screen.findByRole('article', { name: '5 of diamonds' });
      expect(within(five).queryByText(/Question n°/)).not.toBeInTheDocument();
    });

    it('reorders the hints of a person with the arrow keys or by dragging', async () => {
      const admin = createFakeAdmin();
      renderArea(await loggedInAdmin(), '/area/admin/spades', createFakeGame(), admin);
      const user = userEvent.setup();
      const section = await screen.findByRole('region', { name: 'Guess who: the people to find' });
      const giulia = (await within(section).findByText('Giulia Bianchi')).closest('details')!;
      await user.click(within(giulia).getByText('Giulia Bianchi'));
      const hintOf = (rank: string) => within(giulia).getByLabelText(rank);

      // Keyboard: the Ace's hint goes down two cards; the handle keeps the focus.
      const handle = within(giulia).getByRole('button', { name: 'Move the hint of the Ace' });
      handle.focus();
      await user.keyboard('{ArrowDown}{ArrowDown}');
      expect(hintOf('Ace')).toHaveValue('Giulia hint 2');
      expect(hintOf('2')).toHaveValue('Giulia hint 3');
      expect(hintOf('3')).toHaveValue('Giulia hint 1');
      expect(within(giulia).getByRole('button', { name: 'Move the hint of the 3' })).toHaveFocus();
      expect(within(giulia).getByText('Hint moved to the 3.')).toBeInTheDocument();

      // Pointer: drag the King's hint up to the Jack (rows are 40 px high; no 8, 9 and 10).
      const rows = within(giulia).getAllByRole('listitem');
      rows.forEach((row, index) => {
        row.getBoundingClientRect = () => ({ top: index * 40, height: 40, bottom: index * 40 + 40 }) as DOMRect;
      });
      const king = within(giulia).getByRole('button', { name: 'Move the hint of the King' });
      fireEvent.pointerDown(king, { button: 0, pointerId: 1, clientY: 380 });
      fireEvent.pointerMove(king, { pointerId: 1, clientY: 335 }); // past the Queen's middle (340)
      fireEvent.pointerMove(king, { pointerId: 1, clientY: 295 }); // past the Jack's middle (300)
      fireEvent.pointerUp(king, { pointerId: 1 });
      expect(within(giulia).queryByLabelText('8')).not.toBeInTheDocument();
      expect(hintOf('7')).toHaveValue('Giulia hint 7');
      expect(hintOf('Jack')).toHaveValue('Giulia hint 10');
      expect(hintOf('Queen')).toHaveValue('Giulia hint 8');
      expect(hintOf('King')).toHaveValue('Giulia hint 9');

      // Every move is saved at once, in order: the last save has the final order.
      const hints = adminPeople[0].hints;
      await waitFor(() =>
        expect(admin.updatePerson).toHaveBeenLastCalledWith('p1', {
          firstName: 'Giulia',
          lastName: 'Bianchi',
          hints: [hints[1], hints[2], hints[0], ...hints.slice(3, 7), hints[9], hints[7], hints[8]],
        }),
      );
      expect(admin.updatePerson).toHaveBeenCalledTimes(4);
    });

    it('sends the saves of a person one at a time, each with everything written so far', async () => {
      const answers: (() => void)[] = [];
      const admin = createFakeAdmin({
        updatePerson: vi.fn(
          (personId: string, person: PersonFields) =>
            new Promise<AdminPerson>((resolve) =>
              answers.push(() => resolve({ ...adminPeople.find((item) => item.id === personId)!, ...person })),
            ),
        ),
      });
      renderArea(await loggedInAdmin(), '/area/admin/spades', createFakeGame(), admin);
      const user = userEvent.setup();
      const section = await screen.findByRole('region', { name: 'Guess who: the people to find' });
      const giulia = (await within(section).findByText('Giulia Bianchi')).closest('details')!;
      await user.click(within(giulia).getByText('Giulia Bianchi'));

      await user.type(within(giulia).getByLabelText('King'), '!');
      await user.tab();
      await waitFor(() => expect(admin.updatePerson).toHaveBeenCalledTimes(1));
      // A second change while the first save is on its way: it waits for it.
      await user.type(within(giulia).getByLabelText('Name'), 'na');
      await user.tab();
      expect(admin.updatePerson).toHaveBeenCalledTimes(1);

      await act(async () => answers[0]());
      await waitFor(() => expect(admin.updatePerson).toHaveBeenCalledTimes(2));
      expect(admin.updatePerson).toHaveBeenLastCalledWith('p1', {
        firstName: 'Giuliana',
        lastName: 'Bianchi',
        hints: [...adminPeople[0].hints.slice(0, 9), `${adminPeople[0].hints[9]}!`],
      });
      await act(async () => answers[1]());
      expect(await within(section).findByText('Giuliana Bianchi')).toBeInTheDocument();
    });

    it('edits the people of the spades guess who, with their 10 hints', async () => {
      const admin = createFakeAdmin();
      renderArea(await loggedInAdmin(), '/area/admin/spades', createFakeGame(), admin);
      const user = userEvent.setup();

      const section = await screen.findByRole('region', { name: 'Guess who: the people to find' });
      // Spades have no letters: no card panels, only the people.
      expect(screen.queryByRole('article')).not.toBeInTheDocument();
      expect(await within(section).findByText('Giulia Bianchi')).toBeInTheDocument();
      expect(within(section).getByText(/given to 2 guests, found by 1/)).toBeInTheDocument();

      // Giulia was given to guests: she can be edited, not deleted.
      const giulia = within(section).getByText('Giulia Bianchi').closest('details')!;
      await user.click(within(giulia).getByText('Giulia Bianchi'));
      expect(within(giulia).queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
      // Saved as it is typed, the whole person each time: no Save button.
      expect(within(giulia).queryByRole('button', { name: /^Save/ })).not.toBeInTheDocument();
      const king = within(giulia).getByLabelText('King');
      await user.clear(king);
      // Every person needs all the hints: an empty one is not saved.
      expect(within(giulia).getByText('Empty: not saved')).toBeInTheDocument();
      await user.type(king, 'Was born in winter');
      await waitFor(
        () =>
          expect(admin.updatePerson).toHaveBeenCalledWith('p1', {
            firstName: 'Giulia',
            lastName: 'Bianchi',
            hints: [...adminPeople[0].hints.slice(0, 9), 'Was born in winter'],
          }),
        { timeout: 3000 },
      );
      expect(admin.updatePerson).toHaveBeenCalledTimes(1);
      expect(await within(giulia).findByText('Saved ✓')).toBeInTheDocument();
      // Then the surname, left at once: sent with the new hint, not the old one.
      const surname = within(giulia).getByLabelText('Surname');
      await user.clear(surname);
      await user.type(surname, 'Verdi');
      await user.tab();
      await waitFor(() =>
        expect(admin.updatePerson).toHaveBeenLastCalledWith('p1', {
          firstName: 'Giulia',
          lastName: 'Verdi',
          hints: [...adminPeople[0].hints.slice(0, 9), 'Was born in winter'],
        }),
      );
      expect(await within(section).findByText('Giulia Verdi')).toBeInTheDocument();

      // Mario was never given: two-step delete.
      const mario = within(section).getByText('Mario Rossi').closest('details')!;
      const calls = vi.mocked(admin.updatePerson).mock.calls.length;
      await user.click(within(mario).getByText('Mario Rossi'));
      await user.click(within(mario).getByRole('button', { name: 'Delete' }));
      await user.click(within(mario).getByRole('button', { name: 'Confirm delete' }));
      expect(admin.deletePerson).toHaveBeenCalledWith('p2');
      await waitFor(() => expect(within(section).queryByText('Mario Rossi')).not.toBeInTheDocument());
      expect(admin.updatePerson).toHaveBeenCalledTimes(calls);

      // A new person needs the name, the surname and all 10 hints (no 8, 9 and 10).
      const added = within(section).getByText('+ Add a person').closest('details')!;
      await user.click(within(added).getByText('+ Add a person'));
      const add = within(added).getByRole('button', { name: 'Add person' });
      await user.type(within(added).getByLabelText('Name'), 'Luca');
      await user.type(within(added).getByLabelText('Surname'), 'Neri');
      expect(add).toBeDisabled();
      expect(within(added).queryByLabelText('8')).not.toBeInTheDocument();
      for (const [index, label] of ['Ace', '2', '3', '4', '5', '6', '7', 'Jack', 'Queen', 'King'].entries()) {
        await user.type(within(added).getByLabelText(label), `Luca hint ${index + 1}`);
      }
      await user.click(add);
      expect(admin.addPerson).toHaveBeenCalledWith({
        firstName: 'Luca',
        lastName: 'Neri',
        hints: Array.from({ length: 10 }, (_, i) => `Luca hint ${i + 1}`),
      });
      expect(await within(section).findByText('Luca Neri')).toBeInTheDocument();
    });
  });

  describe('languages and super admin', () => {
    async function loggedIn(email: string) {
      const auth = createFakeAuth();
      await auth.login(email, 'x');
      return auth;
    }

    it('shows the private area and the game in Italian when the site language is Italian', async () => {
      setLanguage('it');
      renderArea(await loggedIn('anna@example.com'), '/area/suits/spades');

      expect(await screen.findByRole('heading', { name: 'Picche' })).toBeInTheDocument();
      expect(await screen.findByRole('list', { name: 'Carte di picche' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^6 di picche, raccolta/ })).toBeInTheDocument();
      expect(screen.getByRole('region', { name: 'Regole' })).toHaveTextContent(/Indovina chi/);
    });

    it('translates the dashboard counters and the service error messages', async () => {
      setLanguage('it');
      // As the repository builds it: the message in the site language.
      const game = createFakeGame({ getProgress: vi.fn().mockRejectedValue(toGameError({ status: 0 })) });
      renderArea(await loggedIn('anna@example.com'), '/area', game);

      expect(await screen.findByRole('alert')).toHaveTextContent('Impossibile raggiungere il server');
      expect(screen.getByRole('button', { name: 'Riprova' })).toBeInTheDocument();
    });

    it('gives super admins the site settings, and nobody else', async () => {
      renderArea(await loggedIn('super@example.com'), '/area/admin');
      const link = await screen.findByRole('link', { name: /Site settings/ });
      expect(link).toHaveAttribute('href', '/area/site');
      await userEvent.setup().click(link);
      expect(await screen.findByRole('heading', { name: 'Site settings page' })).toBeInTheDocument();
    });

    it('keeps organisers and guests out of the site settings', async () => {
      const router = renderArea(await loggedIn('admin@example.com'), '/area/site');
      expect(await screen.findByRole('tab', { name: /Organise/ })).toBeInTheDocument();
      expect(router.state.location.pathname).toBe('/area');
      await act(() => router.navigate('/area/admin'));
      expect(await screen.findByRole('heading', { name: '♥︎ Hearts' })).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /Site settings/ })).not.toBeInTheDocument();
    });
  });
});
