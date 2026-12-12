import type { Rank, Suit } from '../game';

export interface AdminScene {
  id: string;
  text: string;
}

export interface AdminAnswer {
  id: string;
  text: string;
  correct: boolean;
}

export interface AdminQuestion {
  id: string;
  text: string;
  answers: AdminAnswer[];
}

export interface NewQuestion {
  text: string;
  /** At least two, exactly one correct. */
  answers: { text: string; correct: boolean }[];
}

/** A card as the organisers edit it (hidden fields included). */
export interface AdminCard {
  id: string;
  suit: Suit;
  rank: Rank;
  /** Secret letter (Ace..10; empty for face cards). */
  letter: string;
  /** Clubs only. */
  riddle?: string;
  /** Clubs only: letters/digits, stored uppercase. */
  solution?: string;
  /** Numbered hearts only: the bucket of scenes drawn by the photo challenge. */
  scenes?: AdminScene[];
  /** Diamonds only: the quiz questions with their answers. */
  questions?: AdminQuestion[];
}

export interface AdminCardChanges {
  letter?: string;
  riddle?: string;
  solution?: string;
}

/** A person of the "guess who" game (spades). */
export interface PersonFields {
  firstName: string;
  lastName: string;
  /** 10 hints, one per spades card (no 8, 9, 10): index 0 is the Ace's, 6 the 7's, 7 the Jack's, 9 the King's. */
  hints: string[];
}

export interface AdminPerson extends PersonFields {
  id: string;
  /** Players given this person, and how many of them found it. */
  assigned: number;
  found: number;
}

/** A registered user, as the super admins see them to assign the suits. */
export interface AdminUser {
  id: string;
  name: string;
  email: string;
  verified: boolean;
  /** The suits they organise. */
  adminSuits: Suit[];
  /** Super admins organise every suit anyway. */
  isSuperAdmin: boolean;
}

/** One page of a super admin's list (20 per page, filtered and counted by the server). */
export interface AdminPage<T> {
  items: T[];
  /** 1-based; clamped by the server to the existing pages. */
  page: number;
  perPage: number;
  totalItems: number;
  totalPages: number;
}

export type AdminUsersPage = AdminPage<AdminUser>;

/** A reply to the invitation, as the guest sent it. */
export interface AdminRsvp {
  id: string;
  fullName: string;
  email: string;
  attending: boolean;
  /** People coming, the guest included (0 when not attending). */
  guests: number;
  dietaryNotes: string;
  message: string;
  /** ISO date and time it was sent. */
  created: string;
  /** An older reply of a guest who replied again: not counted. */
  replaced: boolean;
}

export type RsvpFilter = 'all' | 'yes' | 'no';

/** The headcount, from the latest reply of each guest (by e-mail). */
export interface RsvpSummary {
  replies: number;
  attending: number;
  declined: number;
  /** People coming in total. */
  guests: number;
}

export interface AdminRsvpsPage extends AdminPage<AdminRsvp> {
  /** About every reply, whatever the filter. */
  summary: RsvpSummary;
}

/** A club with the secret code of its QR poster. */
export interface RiddleCode {
  id: string;
  rank: Rank;
  /** The poster's QR code opens /area/riddles/<code>. */
  code: string;
  /** Riddle and solution set: guests can play it. */
  ready: boolean;
}

/** What the Prints designers save: the logo's choices, the invitation's, the website in the QR codes. */
export type PrintDesignKind = 'logo' | 'invitation' | 'website';

export interface SavedPrintDesign {
  /** The saved choices, as stored (checked by the designers before use); null when never saved. */
  design: unknown;
  /** ISO date of the last save. */
  updated: string | null;
}

export interface AdminSettings {
  /** Code required to create an account. */
  signupCode: string;
  /** Code that makes the new account a super admin; empty: nobody can sign up as one. */
  superAdminSignupCode: string;
  /** Guests can play the card game (organisers and super admins always can). */
  gameEnabled: boolean;
}

/** Organisers' operations; every one is checked by the server (the suits of `admin_suits`, or a super admin). */
export interface AdminRepository {
  getSuit(suit: Suit): Promise<AdminCard[]>;
  updateCard(cardId: string, changes: AdminCardChanges): Promise<AdminCard>;
  addScene(cardId: string, text: string): Promise<AdminScene>;
  updateScene(sceneId: string, text: string): Promise<AdminScene>;
  deleteScene(sceneId: string): Promise<void>;
  addQuestion(cardId: string, question: NewQuestion): Promise<AdminQuestion>;
  updateQuestion(questionId: string, text: string): Promise<AdminQuestion>;
  deleteQuestion(questionId: string): Promise<void>;
  /** Answer operations return the whole question, as the correct mark may move. */
  addAnswer(questionId: string, answer: { text: string; correct?: boolean }): Promise<AdminQuestion>;
  updateAnswer(answerId: string, changes: { text?: string; correct?: true }): Promise<AdminQuestion>;
  deleteAnswer(answerId: string): Promise<AdminQuestion>;
  getPeople(): Promise<AdminPerson[]>;
  /** The letters hint of a suit (hearts, diamonds, clubs): '' when none. */
  getLettersHint(suit: Suit): Promise<string>;
  /** Stores it (empty: no hint); resolves with the text as stored. */
  setLettersHint(suit: Suit, text: string): Promise<string>;
  addPerson(person: PersonFields): Promise<AdminPerson>;
  updatePerson(personId: string, person: PersonFields): Promise<AdminPerson>;
  /** Refused once the person was given to a player. */
  deletePerson(personId: string): Promise<void>;
  /** Super admins: one page (20) of the registered users whose name or e-mail contains `query`. */
  listUsers(query: string, page: number): Promise<AdminUsersPage>;
  /** Super admins: the suits a user organises. */
  setUserSuits(userId: string, suits: Suit[]): Promise<AdminUser>;
  /** Super admins: one page (20) of the RSVPs, newest first, with the headcount. */
  listRsvps(query: string, attending: RsvpFilter, page: number): Promise<AdminRsvpsPage>;
  /** Super admins: the clubs and the secret codes of their posters. */
  getRiddleCodes(): Promise<RiddleCode[]>;
  /** Super admins: the saved choices of a Prints designer. */
  getPrintDesign(kind: PrintDesignKind): Promise<SavedPrintDesign>;
  /** Super admins: saves them (last save wins). */
  savePrintDesign(kind: PrintDesignKind, design: object): Promise<SavedPrintDesign>;
  getSettings(): Promise<AdminSettings>;
  /** Either code, or both: the other stays as it is. Resolves with both, as saved. */
  updateSettings(changes: Partial<AdminSettings>): Promise<AdminSettings>;
}

export type AdminErrorCode =
  | 'validation'
  | 'forbidden'
  | 'unauthenticated'
  | 'not_found'
  | 'network'
  | 'not_configured'
  | 'unknown';

export class AdminError extends Error {
  readonly code: AdminErrorCode;
  /** Per-field messages from the server, keyed by field name. */
  readonly fieldErrors: Record<string, string>;

  constructor(code: AdminErrorCode, message: string, fieldErrors: Record<string, string> = {}, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'AdminError';
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}
