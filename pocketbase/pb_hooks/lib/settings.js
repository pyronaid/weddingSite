/// <reference path="../../pb_data/types.d.ts" />

/** Key/value settings of the `app_settings` collection (loaded with require()). */

function getSetting(app, key, fallback) {
  try {
    return app.findFirstRecordByFilter('app_settings', 'key = {:key}', { key }).getString('value');
  } catch {
    return fallback;
  }
}

function setSetting(app, key, value) {
  let record;
  try {
    record = app.findFirstRecordByFilter('app_settings', 'key = {:key}', { key });
  } catch {
    record = new Record(app.findCollectionByNameOrId('app_settings'));
    record.set('key', key);
  }
  record.set('value', value);
  app.save(record);
}

/** Secret codes are compared ignoring surrounding spaces and letter case. */
function normalizeCode(value) {
  return String(value || '')
    .trim()
    .toLowerCase();
}

/** A super-admin code is a key to everything: longer than the guests' one. */
const SUPERADMIN_CODE_MIN = 10;

/**
 * The problems of a pair of sign-up codes, as { field: i18n key }: the
 * guests' code 3-50 characters (empty would let anyone in), the super-admin
 * one empty (closed) or 10-50, and the two different (a guest typing the
 * guests' code must never become a super admin).
 */
function checkSignupCodes(signupCode, superAdminSignupCode) {
  const errors = {};
  if (signupCode.length < 3 || signupCode.length > 50) errors.signupCode = 'secret_code_length';
  if (superAdminSignupCode && (superAdminSignupCode.length < SUPERADMIN_CODE_MIN || superAdminSignupCode.length > 50)) {
    errors.superAdminSignupCode = 'superadmin_code_length';
  } else if (superAdminSignupCode && normalizeCode(superAdminSignupCode) === normalizeCode(signupCode)) {
    errors.superAdminSignupCode = 'signup_codes_same';
  }
  return errors;
}

/** Whether guests can play (app_settings `game_enabled`; missing: yes). */
function gameEnabled(app) {
  return getSetting(app, 'game_enabled', 'true') !== 'false';
}

/**
 * Whether this user can play now: anyone while the game is open; while it is
 * closed, only organisers and super admins (to test the cards).
 */
function canPlay(app, auth) {
  if (gameEnabled(app)) return true;
  if (!auth || auth.collection().name !== 'users') return false;
  return auth.getBool('is_superadmin') || auth.getStringSlice('admin_suits').length > 0;
}

/**
 * Stops a playing action while the game is closed for this user: 423 (Locked),
 * not 403, which the site takes as an expired session.
 */
function requirePlaying(e) {
  if (canPlay(e.app, e.auth)) return;
  const { t } = require(`${__hooks}/lib/i18n.js`);
  throw new ApiError(423, t(e.app, 'game_paused'), {});
}

module.exports = {
  getSetting,
  setSetting,
  normalizeCode,
  checkSignupCodes,
  SUPERADMIN_CODE_MIN,
  gameEnabled,
  canPlay,
  requirePlaying,
};
