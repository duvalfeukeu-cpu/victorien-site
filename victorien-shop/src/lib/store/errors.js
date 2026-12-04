export class StoreError extends Error {
  constructor(message, code) {
    super(message);
    this.name = 'StoreError';
    this.code = code;
  }
}

/** Translate database errors into messages an administrator can act on. */
export function friendlyError(err) {
  if (!err) return new StoreError('Unknown error');
  if (err instanceof StoreError) return err;
  const code = err.code || '';
  const msg = err.message || String(err);
  if (code === '23505' || /duplicate key/i.test(msg)) {
    return new StoreError('This slug is already used. Please choose another one.', 'duplicate');
  }
  if (code === '23503' || /foreign key/i.test(msg)) {
    return new StoreError('This category still contains products. Move or delete them first.', 'in_use');
  }
  if (code === '42501' || /row-level security|permission denied/i.test(msg)) {
    return new StoreError('You do not have permission to do this. Please sign in again with an administrator account.', 'forbidden');
  }
  if (code === 'PGRST116') {
    // An update/delete filtered out by Row Level Security affects 0 rows.
    return new StoreError('This change was not saved: you may not have permission, or the item no longer exists.', 'forbidden');
  }
  if (/invalid login credentials/i.test(msg)) {
    return new StoreError('Incorrect email or password.', 'auth');
  }
  if (/failed to fetch|network/i.test(msg)) {
    return new StoreError('Network error. Check your connection and try again.', 'network');
  }
  return new StoreError(msg, code);
}
