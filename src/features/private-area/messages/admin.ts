import type { Dictionary } from '../../../i18n';
import type { CardTodo } from '../../../services/admin';
import type { Suit } from '../../../services/game';

const en = {
  organise: {
    tabs: { label: 'Private area', game: 'My game', organise: 'Organise' },
    title: 'Organisers',
    /** Super admins prepare everything. */
    introAll:
      'Prepare the game: the secret letters of the cards, the photo scenes of the hearts, the quiz of the diamonds, the people to find of the spades and the riddles of the clubs.',
    /** The organisers of some suits only, e.g. "clubs and hearts". */
    introSome: (suits: string) =>
      `You organise ${suits}: prepare their cards here. You play the game like every other guest.`,
    overview: 'Before the wedding',
    daysLeft: (days: number) =>
      days > 1
        ? `The wedding is in ${days} days.`
        : days === 1
          ? 'The wedding is tomorrow!'
          : days === 0
            ? 'The wedding is today!'
            : 'The wedding is over.',
    remaining: (count: number) =>
      count === 0
        ? 'Everything is set ✓'
        : count === 1
          ? '1 thing still needs to be set.'
          : `${count} things still need to be set.`,
    suitTodo: (count: number, total: number) => (count === 0 ? 'all set ✓' : `${count} of ${total} cards to set`),
    peopleTodo: (count: number) =>
      count === 0 ? 'nobody to find yet' : count === 1 ? '1 person to find ✓' : `${count} people to find ✓`,
    legend: 'A red border means something is missing. Tap a card to edit it.',
    loading: 'Loading the cards…',
    /** e.g. "5 of clubs: the letter and the riddle to set". */
    cardLabel: (card: string, todos: string) => (todos ? `${card}: ${todos} to set` : `${card}: all set`),
    cards: (suit: string) => `Cards of the ${suit}`,
    editPeople: 'Edit the people to find',
    suitsLabel: 'Suits',
    toSet: (count: number) => (count === 1 ? '1 thing to set' : `${count} things to set`),
  },
  cardPage: {
    title: (card: string) => `Edit the ${card}`,
    missing: (todos: string) => `Still to set: ${todos}.`,
    allSet: 'Everything is set on this card ✓',
    others: 'Other cards of the suit',
    previous: (card: string) => `← ${card}`,
    next: (card: string) => `${card} →`,
    back: '← Back to the organisers',
    notFound: 'This card does not exist.',
  },
  /** What may still be missing on a card (cardTodos). */
  todos: {
    letter: 'the letter',
    riddle: 'the riddle',
    solution: 'the solution',
    scenes: 'the scenes',
    questions: 'the quiz questions',
    exampleQuestions: 'the example questions (replace them)',
  } as Record<CardTodo, string>,
  suitPage: {
    title: (suit: string) => `Edit ${suit}`,
    eyebrow: (symbol: string) => `${symbol} Organisers`,
    help: {
      hearts: 'Set the secret letter of each card (Ace to 10) and the scenes guests may draw for the photo challenge.',
      diamonds:
        'Set the secret letter of each card (Ace to 10) and its quiz questions: the answers, and which one is correct.',
      spades:
        'Set the people to find in the “guess who” game: name, surname and one hint per card. Spades have no secret letters.',
      clubs: 'Set the secret letter of each card (Ace to 10) and the riddle printed behind each QR code.',
    } as Record<Suit, string>,
    live: 'Changes are live for the guests as soon as you save.',
    loading: 'Loading the cards…',
    back: '← Back to the organisers',
  },
  common: {
    tryAgain: 'Try again',
    save: 'Save',
    saving: 'Saving…',
    saved: 'Saved ✓',
    notSaved: 'Not saved: try again',
    emptyNotSaved: 'Empty: not saved',
    delete: 'Delete',
    confirmDelete: 'Confirm delete',
  },
  card: {
    noSolution: 'no solution yet',
    letter: 'Secret letter',
    riddle: 'Riddle',
    solution: 'Solution',
    solutionHint: 'Letters and digits only (spaces are removed): one box each for the guests.',
    inPersonScene: 'Its scene is told in person: nothing to set here.',
    noLetter: 'This card has no letter.',
    autosaved: 'Saved as you type.',
  },
  scenes: {
    title: 'Scenes',
    none: 'No scenes yet: guests cannot play this card.',
    scene: (index: number, card: string) => `Scene ${index} of the ${card}`,
    autosaved: 'Changes to the scenes are saved as you type.',
    emptyScene: 'A scene needs its text: an empty one is not saved.',
    deleteLabel: (index: number, card: string) => `Delete scene ${index} of the ${card}`,
    newLabel: (card: string) => `New scene for the ${card}`,
    placeholder: 'New scene, e.g. “The bride\'s mother wearing sunglasses”',
    add: 'Add scene',
    adding: 'Adding…',
  },
  lettersHint: {
    title: 'Hint once all the letters are found',
    help: 'Guests see it under the secret phrase only after collecting the ten numbered cards (Ace to 10) of this suit: a small clue to recognise the person behind the phrase. Leave it empty for no hint. Saved as you type.',
    label: (suit: string) => `Letters hint of the ${suit}`,
    placeholder: 'e.g. Always the first on the dance floor',
  },
  quiz: {
    title: 'Quiz questions',
    none: 'No questions yet: guests cannot play this card.',
    inPerson:
      'Asked in person: guests only see “Question n°” and the letters. Read the question and its answers in this order to them.',
    /** Names a question in the labels below, e.g. "question 1 of the 5 of diamonds". */
    question: (index: number, card: string) => `question ${index} of the ${card}`,
    number: (index: number) => `Question n° ${index}`,
    text: (question: string) => `Text of ${question}`,
    autosaved: 'Changes to the questions and answers are saved as you type.',
    emptyQuestion: 'A question needs its text: an empty one is not saved.',
    emptyAnswer: 'Empty: not saved',
    deleteQuestion: 'Delete question',
    deleteLabel: (question: string) => `Delete ${question}`,
    isCorrect: (index: number) => `Answer ${index} is the correct one`,
    answer: (index: number, question: string) => `Answer ${index} of ${question}`,
    deleteAnswer: (index: number, question: string) => `Delete answer ${index} of ${question}`,
    markAnotherFirst: 'Mark another answer as correct first',
    newAnswer: (question: string) => `New answer for ${question}`,
    anotherAnswer: 'Another answer',
    addAnswer: 'Add answer',
    newQuestion: 'New question',
    newQuestionLabel: (card: string) => `New question for the ${card}`,
    newQuestionText: (card: string) => `New question text for the ${card}`,
    newQuestionPlaceholder: 'e.g. Where did the couple meet?',
    newIsCorrect: (index: number) => `New answer ${index} is the correct one`,
    newAnswerLabel: (index: number, card: string) => `New answer ${index} for the ${card}`,
    answerPlaceholder: (index: number) => `Answer ${index}`,
    plusAnswer: '+ Another answer',
    addQuestion: 'Add question',
    newHint: 'Select the correct answer with the round button. At least two answers.',
  },
  people: {
    title: 'Guess who: the people to find',
    intro:
      'Every guest is given one of these people at random when they open the Ace, and keeps it for the whole game. Each card reveals one more hint, from the Ace to the King: start from the vaguest one. Changes are live, also for the guests already looking for that person.',
    loading: 'Loading the people…',
    none: 'Nobody to find yet: guests cannot play the spades.',
    stats: (assigned: number, found: number) =>
      ` · given to ${assigned} ${assigned === 1 ? 'guest' : 'guests'}, found by ${found}`,
    add: '+ Add a person',
    addPerson: 'Add person',
    name: 'Name',
    surname: 'Surname',
    nameHint: 'Guests type them in letter boxes: spaces, apostrophes and accents are ignored (“D\'Amico” is DAMICO).',
    reorderBefore: 'Drag a hint by its',
    reorderAfter: 'handle (or focus it and use the arrow keys) to give it to another card.',
    move: (rank: string) => `Move the hint of the ${rank}`,
    moved: (rank: string) => `Hint moved to the ${rank}.`,
    hintPlaceholder: 'e.g. “Wears glasses or contact lenses”',
    incomplete: 'Write the name, the surname and all the 13 hints to save.',
    autosaved: 'Changes are saved as you type; a field left empty is not saved (every person needs all of them).',
  },
  signupCode: {
    game: {
      title: 'Card game',
      label: 'Guests can play',
      on: 'Open: every guest can play the cards.',
      off: 'Closed: guests see the four suits, the rules and their cards, but cannot play. Organisers and super admins can still play, to test the cards.',
    },
    title: 'Sign-up secret code',
    label: 'Code guests need to create an account',
    hint: 'Capital letters and spaces around it do not matter. Changing it does not affect existing accounts.',
    save: 'Save code',
    superAdmin: {
      title: 'Super-admin sign-up code',
      label: 'Code that makes the new account a super admin',
      hint: 'At least 10 characters, different from the guests’ code. Leave it empty to close this way in.',
      warning:
        'Whoever signs up with this code can change everything, as you can: give it only to the people who will run the site with you, never print it.',
      closed: 'Closed: nobody can sign up as a super admin.',
      save: 'Save super-admin code',
    },
  },
};

/** The organisers' screens. */
export const adminMessages: Dictionary<typeof en> = {
  en,
  it: {
    organise: {
      tabs: { label: 'Area riservata', game: 'Il mio gioco', organise: 'Organizza' },
      title: 'Organizzatori',
      introAll:
        'Prepara il gioco: le lettere segrete delle carte, le scene fotografiche dei cuori, il quiz dei quadri, le persone da trovare delle picche e gli indovinelli dei fiori.',
      introSome: (suits) => `Organizzi ${suits}: qui prepari le loro carte. Giochi come tutti gli altri ospiti.`,
      overview: 'Prima del matrimonio',
      daysLeft: (days) =>
        days > 1
          ? `Mancano ${days} giorni al matrimonio.`
          : days === 1
            ? 'Il matrimonio è domani!'
            : days === 0
              ? 'Il matrimonio è oggi!'
              : 'Il matrimonio è passato.',
      remaining: (count) =>
        count === 0
          ? 'È tutto pronto ✓'
          : count === 1
            ? 'Manca ancora 1 cosa da impostare.'
            : `Mancano ancora ${count} cose da impostare.`,
      suitTodo: (count, total) => (count === 0 ? 'tutto pronto ✓' : `${count} carte su ${total} da impostare`),
      peopleTodo: (count) =>
        count === 0 ? 'nessuno da trovare' : count === 1 ? '1 persona da trovare ✓' : `${count} persone da trovare ✓`,
      legend: 'Il bordo rosso indica che manca qualcosa. Tocca una carta per modificarla.',
      loading: 'Caricamento delle carte…',
      cardLabel: (card, todos) => (todos ? `${card}: da impostare ${todos}` : `${card}: tutto pronto`),
      cards: (suit) => `Carte di ${suit}`,
      editPeople: 'Modifica le persone da trovare',
      suitsLabel: 'Semi',
      toSet: (count) => (count === 1 ? '1 cosa da impostare' : `${count} cose da impostare`),
    },
    cardPage: {
      title: (card) => `Modifica il ${card}`,
      missing: (todos) => `Da impostare: ${todos}.`,
      allSet: 'Questa carta è pronta ✓',
      others: 'Altre carte del seme',
      previous: (card) => `← ${card}`,
      next: (card) => `${card} →`,
      back: '← Torna agli organizzatori',
      notFound: 'Questa carta non esiste.',
    },
    todos: {
      letter: 'la lettera',
      riddle: 'l\'indovinello',
      solution: 'la soluzione',
      scenes: 'le scene',
      questions: 'le domande del quiz',
      exampleQuestions: 'le domande di esempio (sostituiscile)',
    },
    suitPage: {
      title: (suit) => `Modifica ${suit}`,
      eyebrow: (symbol) => `${symbol} Organizzatori`,
      help: {
        hearts:
          'Imposta la lettera segreta di ogni carta (dall\'Asso al 10) e le scene che gli ospiti possono estrarre per la sfida fotografica.',
        diamonds:
          'Imposta la lettera segreta di ogni carta (dall\'Asso al 10) e le sue domande del quiz: le risposte e quale è quella corretta.',
        spades:
          'Imposta le persone da trovare nel gioco “Indovina chi”: nome, cognome e un indizio per carta. Le picche non hanno lettere segrete.',
        clubs:
          'Imposta la lettera segreta di ogni carta (dall\'Asso al 10) e l\'indovinello stampato dietro ogni codice QR.',
      },
      live: 'Le modifiche sono visibili agli ospiti appena salvi.',
      loading: 'Caricamento delle carte…',
      back: '← Torna agli organizzatori',
    },
    common: {
      tryAgain: 'Riprova',
      save: 'Salva',
      saving: 'Salvataggio…',
      saved: 'Salvato ✓',
      notSaved: 'Non salvato: riprova',
      emptyNotSaved: 'Vuoto: non salvato',
      delete: 'Elimina',
      confirmDelete: 'Conferma eliminazione',
    },
    card: {
      noSolution: 'nessuna soluzione',
      letter: 'Lettera segreta',
      riddle: 'Indovinello',
      solution: 'Soluzione',
      solutionHint: 'Solo lettere e cifre (gli spazi vengono tolti): una casella ciascuna per gli ospiti.',
      inPersonScene: 'La sua scena viene detta di persona: qui non c\'è nulla da impostare.',
      noLetter: 'Questa carta non ha una lettera.',
      autosaved: 'Si salva mentre scrivi.',
    },
    scenes: {
      title: 'Scene',
      none: 'Ancora nessuna scena: gli ospiti non possono giocare questa carta.',
      scene: (index, card) => `Scena ${index} (${card})`,
      autosaved: 'Le modifiche alle scene vengono salvate mentre scrivi.',
      emptyScene: 'Una scena ha bisogno del suo testo: vuota non viene salvata.',
      deleteLabel: (index, card) => `Elimina la scena ${index} (${card})`,
      newLabel: (card) => `Nuova scena (${card})`,
      placeholder: 'Nuova scena, es. “La mamma della sposa con gli occhiali da sole”',
      add: 'Aggiungi scena',
      adding: 'Aggiunta…',
    },
    lettersHint: {
      title: 'Suggerimento a lettere trovate',
      help: 'Gli ospiti lo vedono sotto la frase segreta solo dopo aver raccolto le dieci carte numerate (dall’Asso al 10) di questo seme: un piccolo indizio per riconoscere la persona dietro la frase. Lascialo vuoto per nessun suggerimento. Si salva mentre scrivi.',
      label: (suit) => `Suggerimento delle lettere dei ${suit}`,
      placeholder: 'es. Sempre la prima a ballare',
    },
    quiz: {
      title: 'Domande del quiz',
      none: 'Ancora nessuna domanda: gli ospiti non possono giocare questa carta.',
      inPerson:
        'Fatta di persona: gli ospiti vedono solo “Domanda n°” e le lettere. Leggi loro la domanda e le risposte in quest\'ordine.',
      question: (index, card) => `domanda ${index} (${card})`,
      number: (index) => `Domanda n° ${index}`,
      text: (question) => `Testo della ${question}`,
      autosaved: 'Le modifiche a domande e risposte vengono salvate mentre scrivi.',
      emptyQuestion: 'Una domanda ha bisogno del suo testo: vuota non viene salvata.',
      emptyAnswer: 'Vuota: non salvata',
      deleteQuestion: 'Elimina domanda',
      deleteLabel: (question) => `Elimina la ${question}`,
      isCorrect: (index) => `La risposta ${index} è quella corretta`,
      answer: (index, question) => `Risposta ${index} della ${question}`,
      deleteAnswer: (index, question) => `Elimina la risposta ${index} della ${question}`,
      markAnotherFirst: 'Prima segna un\'altra risposta come corretta',
      newAnswer: (question) => `Nuova risposta per la ${question}`,
      anotherAnswer: 'Un\'altra risposta',
      addAnswer: 'Aggiungi risposta',
      newQuestion: 'Nuova domanda',
      newQuestionLabel: (card) => `Nuova domanda (${card})`,
      newQuestionText: (card) => `Testo della nuova domanda (${card})`,
      newQuestionPlaceholder: 'es. Dove si sono conosciuti gli sposi?',
      newIsCorrect: (index) => `La nuova risposta ${index} è quella corretta`,
      newAnswerLabel: (index, card) => `Nuova risposta ${index} (${card})`,
      answerPlaceholder: (index) => `Risposta ${index}`,
      plusAnswer: '+ Un\'altra risposta',
      addQuestion: 'Aggiungi domanda',
      newHint: 'Seleziona la risposta corretta con il pulsante rotondo. Almeno due risposte.',
    },
    people: {
      title: 'Indovina chi: le persone da trovare',
      intro:
        'Ogni ospite riceve a caso una di queste persone quando apre l\'Asso, e la tiene per tutto il gioco. Ogni carta svela un indizio in più, dall\'Asso al Re: parti dal più vago. Le modifiche sono subito attive, anche per gli ospiti che stanno già cercando quella persona.',
      loading: 'Caricamento delle persone…',
      none: 'Ancora nessuno da trovare: gli ospiti non possono giocare le picche.',
      stats: (assigned, found) =>
        ` · assegnata a ${assigned} ${assigned === 1 ? 'ospite' : 'ospiti'}, trovata da ${found}`,
      add: '+ Aggiungi una persona',
      addPerson: 'Aggiungi persona',
      name: 'Nome',
      surname: 'Cognome',
      nameHint:
        'Gli ospiti li scrivono nelle caselle delle lettere: spazi, apostrofi e accenti sono ignorati (“D\'Amico” diventa DAMICO).',
      reorderBefore: 'Trascina un indizio dalla maniglia',
      reorderAfter: '(oppure selezionala e usa le frecce) per assegnarlo a un\'altra carta.',
      move: (rank) => `Sposta l'indizio di: ${rank}`,
      moved: (rank) => `Indizio spostato su: ${rank}.`,
      hintPlaceholder: 'es. “Porta gli occhiali o le lenti a contatto”',
      incomplete: 'Scrivi il nome, il cognome e tutti i 13 indizi per salvare.',
      autosaved:
        'Le modifiche vengono salvate mentre scrivi; un campo lasciato vuoto non viene salvato (ogni persona li richiede tutti).',
    },
    signupCode: {
      game: {
        title: 'Gioco delle carte',
        label: 'Gli ospiti possono giocare',
        on: 'Aperto: tutti gli ospiti possono giocare con le carte.',
        off: 'Chiuso: gli ospiti vedono i quattro semi, le regole e le loro carte, ma non possono giocare. Organizzatori e super admin possono ancora giocare, per provare le carte.',
      },
      title: 'Codice segreto per la registrazione',
      label: 'Codice che gli ospiti devono inserire per creare un account',
      hint: 'Maiuscole e spazi intorno non contano. Cambiarlo non ha effetto sugli account esistenti.',
      save: 'Salva codice',
      superAdmin: {
        title: 'Codice di registrazione per i super admin',
        label: 'Codice che rende il nuovo account un super admin',
        hint: 'Almeno 10 caratteri, diverso da quello degli ospiti. Lascialo vuoto per chiudere questo accesso.',
        warning:
          'Chi si registra con questo codice può cambiare tutto, come te: dallo solo a chi gestirà il sito con te, e non stamparlo mai.',
        closed: 'Chiuso: nessuno può registrarsi come super admin.',
        save: 'Salva codice dei super admin',
      },
    },
  },
};
