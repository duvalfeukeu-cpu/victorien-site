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
  if (code === 'email_address_not_authorized' || /email address .*not authorized/i.test(msg)) {
    return new StoreError("Supabase n'a pas pu envoyer l'e-mail : sans service d'envoi configuré, il n'écrit qu'aux membres du compte Supabase. Le propriétaire doit configurer l'envoi d'e-mails (SMTP) dans Supabase : voir le guide de mise en ligne.", 'email_not_authorized');
  }
  if (/database error saving new user|has not been invited/i.test(msg)) {
    return new StoreError("Cette adresse n'a pas été invitée. Demandez au propriétaire du site de l'ajouter dans Équipe, puis réessayez.", 'not_invited');
  }
  if (/at least one owner/i.test(msg) || err.hint === 'last_owner') {
    return new StoreError('Il doit toujours rester au moins un propriétaire.', 'last_owner');
  }
  if (/user already registered|already been registered/i.test(msg)) {
    return new StoreError('Un compte existe déjà pour cette adresse. Connectez-vous, ou utilisez « Première connexion ou mot de passe oublié ? ».', 'exists');
  }
  if (/email not confirmed/i.test(msg)) {
    return new StoreError("Votre adresse n'est pas encore confirmée : ouvrez le lien reçu par e-mail, puis connectez-vous.", 'unconfirmed');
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
    return new StoreError('E-mail ou mot de passe incorrect.', 'auth');
  }
  if (/failed to fetch|network/i.test(msg)) {
    return new StoreError('Problème de connexion. Vérifiez votre réseau et réessayez.', 'network');
  }
  return new StoreError(msg, code);
}
