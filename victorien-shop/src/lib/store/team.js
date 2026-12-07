/** Checks shared by both backends before an administrator is added or changed. */
import { StoreError } from './errors.js';

export function normalizeEmail(email) {
  const clean = String(email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(clean)) throw new StoreError('Adresse e-mail invalide.', 'invalid_email');
  return clean;
}
export function checkRole(role) {
  if (role !== 'owner' && role !== 'editor') throw new StoreError('Rôle inconnu.', 'invalid_role');
  return role;
}
