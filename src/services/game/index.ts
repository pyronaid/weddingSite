import { getPocketBase } from '../../lib/pocketbase';
import { gameError } from './errors';
import { PocketBaseGameRepository } from './pocketbaseGameRepository';
import type { GameRepository } from './types';

export * from './cards';
export * from './types';
export { toGameError } from './errors';

export function createGameRepository(): GameRepository {
  const pb = getPocketBase();
  if (pb) return new PocketBaseGameRepository(pb);
  // No backend configured: fail gracefully, like the auth service does.
  return {
    getProgress: () => Promise.reject(gameError('not_configured')),
    getSuitCards: () => Promise.reject(gameError('not_configured')),
    getRiddle: () => Promise.reject(gameError('not_configured')),
    solveRiddle: () => Promise.reject(gameError('not_configured')),
    drawPhotoScene: () => Promise.reject(gameError('not_configured')),
    uploadPhoto: () => Promise.reject(gameError('not_configured')),
    getGallery: () => Promise.reject(gameError('not_configured')),
    getGalleryUpdates: () => Promise.reject(gameError('not_configured')),
    addWeddingPhoto: () => Promise.reject(gameError('not_configured')),
    deleteWeddingPhoto: () => Promise.reject(gameError('not_configured')),
    getFileToken: () => Promise.reject(gameError('not_configured')),
    getQuizStatus: () => Promise.reject(gameError('not_configured')),
    getQuizQuestion: () => Promise.reject(gameError('not_configured')),
    answerQuiz: () => Promise.reject(gameError('not_configured')),
    getGuessStatus: () => Promise.reject(gameError('not_configured')),
    getGuessCard: () => Promise.reject(gameError('not_configured')),
    uploadSelfie: () => Promise.reject(gameError('not_configured')),
    confirmPreviousSelfie: () => Promise.reject(gameError('not_configured')),
    solveGuess: () => Promise.reject(gameError('not_configured')),
    getLettersHint: () => Promise.reject(gameError('not_configured')),
    getPlayStatus: () => Promise.reject(gameError('not_configured')),
  };
}
