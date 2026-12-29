export class StoreError extends Error {
  constructor(message, code) {
    super(message);
    this.name = 'StoreError';
    this.code = code;
  }
}

/** Translate database and sign-in errors into messages an administrator can act on. */
export function friendlyError(err) {
  if (!err) return new StoreError('Erreur inconnue.');
  if (err instanceof StoreError) return err;
  const code = err.code || '';
  const msg = err.message || String(err);
  if (code === 'PGRST202' || /could not find the function/i.test(msg)) {
    return new StoreError("La base de données n'est pas à jour : dans Supabase › SQL Editor, exécutez le fichier supabase/schema.sql (en entier), puis réessayez.", 'schema_outdated');
  }
  if (/database error saving new user|has not been invited/i.test(msg)) {
    return new StoreError("Vous n'avez pas accès à l'administration : cette adresse n'a pas été ajoutée par le propriétaire du site.", 'not_invited');
  }
  if (err.hint === 'own_account') {
    return new StoreError('Pour votre propre compte, utilisez « Changer mon mot de passe ».', 'own_account');
  }
  if (err.hint === 'not_in_team') {
    return new StoreError("Cette adresse ne fait pas partie de l'équipe.", 'not_in_team');
  }
  if (/signups? not allowed|signup is disabled/i.test(msg)) {
    return new StoreError("Les nouveaux comptes sont désactivés dans Supabase : le propriétaire doit activer « Allow new users to sign up » (Authentication › Sign In / Providers).", 'signup_disabled');
  }
  if (/at least one owner/i.test(msg) || err.hint === 'last_owner') {
    return new StoreError('Il doit toujours rester au moins un propriétaire.', 'last_owner');
  }
  if (/user already registered|already been registered|user_already_exists/i.test(msg) || code === 'user_already_exists') {
    return new StoreError('Un mot de passe existe déjà pour cette adresse : tapez-le pour vous connecter. Oublié ? Le propriétaire peut le réinitialiser dans Équipe.', 'exists');
  }
  if (/email not confirmed/i.test(msg)) {
    return new StoreError("Ce compte n'a jamais été confirmé. Demandez au propriétaire de cliquer sur « Réinitialiser le mot de passe » dans Équipe, puis créez votre mot de passe.", 'unconfirmed');
  }
  if (/password should be at least|weak password|password is too weak/i.test(msg)) {
    return new StoreError('Mot de passe trop faible : au moins 8 caractères, avec des lettres et des chiffres.', 'weak_password');
  }
  if (/same password|different from the old/i.test(msg)) {
    return new StoreError("Choisissez un mot de passe différent de l'ancien.", 'same_password');
  }
  if (/rate limit|only request this after|too many requests/i.test(msg) || err.status === 429) {
    return new StoreError('Trop de demandes. Patientez une minute, puis réessayez.', 'rate_limit');
  }
  if (/unable to validate email|invalid email|email address .* is invalid/i.test(msg)) {
    return new StoreError('Adresse e-mail invalide.', 'invalid_email');
  }
  if (code === '23505' || /duplicate key/i.test(msg)) {
    return new StoreError('Ce slug est déjà utilisé. Choisissez-en un autre.', 'duplicate');
  }
  if (code === '23503' || /foreign key/i.test(msg)) {
    return new StoreError("Cette catégorie contient encore des produits. Déplacez-les ou supprimez-les d'abord.", 'in_use');
  }
  if (code === '42501' || /row-level security|permission denied/i.test(msg)) {
    return new StoreError("Vous n'avez pas les droits pour faire cela. Reconnectez-vous avec un compte administrateur.", 'forbidden');
  }
  if (code === 'PGRST116') {
    // An update/delete filtered out by Row Level Security affects 0 rows.
    return new StoreError("Modification non enregistrée : vous n'avez peut-être pas les droits, ou l'élément n'existe plus.", 'forbidden');
  }
  if (/jwt expired|invalid jwt|refresh token/i.test(msg) || code === 'PGRST301' || code === 'PGRST303') {
    return new StoreError('Votre session a expiré. Reconnectez-vous.', 'session_expired');
  }
  if (/invalid login credentials/i.test(msg)) {
    return new StoreError('Mot de passe incorrect. Oublié ? Le propriétaire peut le réinitialiser dans Équipe.', 'auth');
  }
  if (/failed to fetch|network/i.test(msg)) {
    return new StoreError('Problème de connexion. Vérifiez votre réseau et réessayez.', 'network');
  }
  return new StoreError(msg, code);
}
