import type PocketBase from 'pocketbase';
import type { Suit } from '../game';
import { toAdminError } from './errors';
import type {
  AdminCard,
  AdminCardChanges,
  AdminPerson,
  AdminRsvpsPage,
  AdminUser,
  AdminUsersPage,
  AdminQuestion,
  AdminRepository,
  AdminScene,
  AdminSettings,
  NewQuestion,
  PrintDesignKind,
  RiddleCode,
  SavedPrintDesign,
  RsvpFilter,
  PersonFields,
} from './types';

/** Client of the endpoints in pb_hooks/admin.pb.js. */
export class PocketBaseAdminRepository implements AdminRepository {
  private readonly pb: PocketBase;

  constructor(pb: PocketBase) {
    this.pb = pb;
  }

  private async call<T>(path: string, method: string, body?: object): Promise<T> {
    try {
      return await this.pb.send<T>(`/api/admin${path}`, { method, body });
    } catch (error) {
      throw toAdminError(error);
    }
  }

  async getSuit(suit: Suit): Promise<AdminCard[]> {
    const { cards } = await this.call<{ cards: AdminCard[] }>(`/suits/${encodeURIComponent(suit)}`, 'GET');
    return cards;
  }

  updateCard(cardId: string, changes: AdminCardChanges): Promise<AdminCard> {
    return this.call(`/cards/${encodeURIComponent(cardId)}`, 'PATCH', changes);
  }

  addScene(cardId: string, text: string): Promise<AdminScene> {
    return this.call(`/cards/${encodeURIComponent(cardId)}/scenes`, 'POST', { text });
  }

  updateScene(sceneId: string, text: string): Promise<AdminScene> {
    return this.call(`/scenes/${encodeURIComponent(sceneId)}`, 'PATCH', { text });
  }

  async deleteScene(sceneId: string): Promise<void> {
    await this.call(`/scenes/${encodeURIComponent(sceneId)}`, 'DELETE');
  }

  addQuestion(cardId: string, question: NewQuestion): Promise<AdminQuestion> {
    return this.call(`/cards/${encodeURIComponent(cardId)}/questions`, 'POST', question);
  }

  updateQuestion(questionId: string, text: string): Promise<AdminQuestion> {
    return this.call(`/questions/${encodeURIComponent(questionId)}`, 'PATCH', { text });
  }

  async deleteQuestion(questionId: string): Promise<void> {
    await this.call(`/questions/${encodeURIComponent(questionId)}`, 'DELETE');
  }

  addAnswer(questionId: string, answer: { text: string; correct?: boolean }): Promise<AdminQuestion> {
    return this.call(`/questions/${encodeURIComponent(questionId)}/answers`, 'POST', answer);
  }

  updateAnswer(answerId: string, changes: { text?: string; correct?: true }): Promise<AdminQuestion> {
    return this.call(`/answers/${encodeURIComponent(answerId)}`, 'PATCH', changes);
  }

  deleteAnswer(answerId: string): Promise<AdminQuestion> {
    return this.call(`/answers/${encodeURIComponent(answerId)}`, 'DELETE');
  }

  async getLettersHint(suit: Suit): Promise<string> {
    const { text } = await this.call<{ text: string }>(`/suits/${encodeURIComponent(suit)}/hint`, 'GET');
    return text;
  }

  async setLettersHint(suit: Suit, text: string): Promise<string> {
    const saved = await this.call<{ text: string }>(`/suits/${encodeURIComponent(suit)}/hint`, 'PATCH', { text });
    return saved.text;
  }

  async getPeople(): Promise<AdminPerson[]> {
    const { people } = await this.call<{ people: AdminPerson[] }>('/guess/people', 'GET');
    return people;
  }

  addPerson(person: PersonFields): Promise<AdminPerson> {
    return this.call('/guess/people', 'POST', person);
  }

  updatePerson(personId: string, person: PersonFields): Promise<AdminPerson> {
    return this.call(`/guess/people/${encodeURIComponent(personId)}`, 'PATCH', person);
  }

  async deletePerson(personId: string): Promise<void> {
    await this.call(`/guess/people/${encodeURIComponent(personId)}`, 'DELETE');
  }

  listUsers(query: string, page: number): Promise<AdminUsersPage> {
    const params = new URLSearchParams({ q: query, page: String(page) });
    return this.call(`/users?${params}`, 'GET');
  }

  setUserSuits(userId: string, suits: Suit[]): Promise<AdminUser> {
    return this.call(`/users/${encodeURIComponent(userId)}`, 'PATCH', { adminSuits: suits });
  }

  async listRsvps(query: string, attending: RsvpFilter, page: number): Promise<AdminRsvpsPage> {
    const params = new URLSearchParams({ q: query, attending, page: String(page) });
    const data = await this.call<AdminRsvpsPage>(`/rsvps?${params}`, 'GET');
    // PocketBase dates ("2027-06-19 10:00:00.000Z") made ISO: every browser parses them.
    return { ...data, items: data.items.map((rsvp) => ({ ...rsvp, created: rsvp.created.replace(' ', 'T') })) };
  }

  async getRiddleCodes(): Promise<RiddleCode[]> {
    const { cards } = await this.call<{ cards: RiddleCode[] }>('/prints/riddles', 'GET');
    return cards;
  }

  getPrintDesign(kind: PrintDesignKind): Promise<SavedPrintDesign> {
    return this.call(`/prints/designs/${encodeURIComponent(kind)}`, 'GET');
  }

  savePrintDesign(kind: PrintDesignKind, design: object): Promise<SavedPrintDesign> {
    return this.call(`/prints/designs/${encodeURIComponent(kind)}`, 'PUT', { design });
  }

  getSettings(): Promise<AdminSettings> {
    return this.call('/settings', 'GET');
  }

  updateSettings(changes: Partial<AdminSettings>): Promise<AdminSettings> {
    return this.call('/settings', 'PATCH', changes);
  }
}
