import { esc, toast } from '../../lib/utils.js';
import { friendlyError } from '../../lib/store/errors.js';
import { adminIcons, confirmDialog, roleLabel } from '../ui.js';

const STATUS = {
  active: ['Compte actif', 'active'],
  unconfirmed: ['À réinitialiser', 'pending'],
  invited: ['Mot de passe pas encore créé', 'pending'],
};

const adminLink = () => `${location.origin}/admin/`;

function inviteMessage(email) {
  return `Bonjour, je t'ai ajouté(e) comme administrateur du site CV-EMVORA.\n`
    + `1. Ouvre ${adminLink()}\n`
    + `2. Tape ton adresse ${email} puis « Continuer ».\n`
    + `3. Choisis ton mot de passe (au moins 8 caractères).\n`
    + `Ensuite, tu te connectes avec cette adresse et ce mot de passe. Aucun e-mail n'est envoyé.`;
}

/** Owners only (also enforced by the database): add, change and remove administrators. */
export async function renderTeam(view, ctx) {
  const host = document.createElement('div');
  view.replaceChildren(host);
  let lastInvite = '';

  async function draw() {
    let team;
    try {
      team = await ctx.api.listTeam();
    } catch (err) {
      host.innerHTML = `<p class="notice notice--error">${esc(friendlyError(err).message)}</p>`;
      return;
    }
    const owners = team.filter((m) => m.role === 'owner').length;
    const row = (m) => {
      const [statusText, statusClass] = STATUS[m.status] || STATUS.invited;
      const lastOwner = m.role === 'owner' && owners === 1;
      return `
        <article class="item" data-email="${esc(m.email)}">
          <div class="team-avatar ${m.role === 'owner' ? 'team-avatar--owner' : ''}" aria-hidden="true">${esc(m.email[0] || '?')}</div>
          <div class="item-main">
            <h2>${esc(m.email)}${m.is_you ? ' <span class="hint">(vous)</span>' : ''}</h2>
            <div class="item-meta">
              <span class="badge ${m.role === 'owner' ? 'badge--owner' : ''}">${esc(roleLabel(m.role))}</span>
              <span class="badge badge--${statusClass}">${statusText}</span>
              ${m.invited_by ? `<span>ajouté par ${esc(m.invited_by)}</span>` : ''}
            </div>
          </div>
          ${m.is_you ? '' : `
          <div class="item-actions">
            <label class="visually-hidden" for="role-${esc(m.email)}">Rôle de ${esc(m.email)}</label>
            <select class="select" id="role-${esc(m.email)}" data-role ${lastOwner ? 'disabled' : ''}>
              <option value="editor" ${m.role === 'editor' ? 'selected' : ''}>Éditeur</option>
              <option value="owner" ${m.role === 'owner' ? 'selected' : ''}>Propriétaire</option>
            </select>
            ${m.status === 'invited' ? '<button class="btn btn-outline btn-sm" type="button" data-act="share">Renvoyer les instructions</button>' : ''}
            ${m.status !== 'invited' ? '<button class="btn btn-outline btn-sm" type="button" data-act="reset">Réinitialiser le mot de passe</button>' : ''}
            <button class="btn btn-sm btn-text-danger" type="button" data-act="remove" ${lastOwner ? 'disabled title="Il doit rester au moins un propriétaire"' : ''}>Retirer</button>
          </div>`}
        </article>`;
    };

    host.innerHTML = `
      <div class="admin-head"><div><h1>Équipe</h1><p>Les personnes qui peuvent gérer le site.</p></div></div>
      ${ctx.api.mode === 'demo' ? '<p class="notice notice--warn">Mode démo : cette liste est enregistrée dans ce navigateur uniquement. Les vrais comptes fonctionnent une fois Supabase connecté.</p>' : ''}
      <form class="panel form-grid form-grid--2 ${ctx.api.mode === 'demo' ? 'mt-2' : ''}" data-invite novalidate>
        <h2 class="span-2">Ajouter un administrateur</h2>
        <div class="field"><label for="t-email">Adresse e-mail *</label><input class="input" id="t-email" name="email" type="email" autocomplete="off" required maxlength="200" placeholder="nom@exemple.com" /></div>
        <div class="field">
          <label for="t-role">Rôle</label>
          <select id="t-role" name="role">
            <option value="owner">Propriétaire (tout gérer)</option>
            <option value="editor">Éditeur (produits uniquement)</option>
          </select>
          <p class="hint">Propriétaire : produits, catégories, réglages et équipe. Éditeur : produits uniquement.</p>
        </div>
        <div class="span-2 toolbar-row toolbar-row--end"><button class="btn btn-primary btn-sm" type="submit">${adminIcons.plus}Ajouter à l’équipe</button></div>
      </form>
      <div data-invite-help>${lastInvite ? helpHtml(lastInvite) : ''}</div>
      <section class="panel">
        <h2>Membres (${team.length})</h2>
        <div class="item-list">${team.map(row).join('')}</div>
        <p class="hint mt-2">Une personne retirée perd l’accès immédiatement. Il reste toujours au moins un propriétaire.
          Mot de passe oublié : <strong>Réinitialiser le mot de passe</strong>, puis la personne en crée un nouveau sur la page de connexion. Pour votre propre mot de passe : <a href="#/account">Mon compte</a>.</p>
      </section>`;
    bind();
  }

  function helpHtml(email) {
    const msg = inviteMessage(email);
    return `
      <section class="panel team-invite-help" role="status">
        <h2>Prochaine étape pour ${esc(email)}</h2>
        <ol>
          <li>Ouvrir <strong>${esc(adminLink())}</strong></li>
          <li>Taper cette adresse, puis <strong>Continuer</strong>.</li>
          <li>Choisir son mot de passe. Aucun e-mail n’est envoyé.</li>
        </ol>
        <div class="toolbar-row">
          <a class="btn btn-primary btn-sm" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">Envoyer les instructions sur WhatsApp ↗</a>
          <button class="btn btn-outline btn-sm" type="button" data-copy="${esc(msg)}">Copier le message</button>
        </div>
      </section>`;
  }

  function bind() {
    const form = host.querySelector('[data-invite]');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = form.email.value.trim().toLowerCase();
      if (!email) { toast('Indiquez une adresse e-mail.'); form.email.focus(); return; }
      const btn = form.querySelector('[type="submit"]');
      btn.disabled = true;
      try {
        await ctx.api.addAdmin(email, form.role.value);
        lastInvite = email;
        toast(`${email} a été ajouté(e) à l’équipe.`);
        await draw();
        host.querySelector('[data-invite-help]')?.scrollIntoView({ block: 'nearest' });
      } catch (err) {
        toast(friendlyError(err).message);
        btn.disabled = false;
      }
    });
  }

  host.addEventListener('click', async (e) => {
    const copy = e.target.closest('[data-copy]');
    if (copy) {
      try { await navigator.clipboard.writeText(copy.dataset.copy); toast('Message copié.'); } catch { toast('Copie impossible : sélectionnez le texte à la main.'); }
      return;
    }
    const btn = e.target.closest('[data-act]');
    const email = btn?.closest('[data-email]')?.dataset.email;
    if (!email) return;
    if (btn.dataset.act === 'share') {
      lastInvite = email;
      await draw();
      host.querySelector('[data-invite-help]')?.scrollIntoView({ block: 'nearest' });
      return;
    }
    if (btn.dataset.act === 'reset') {
      const ok = await confirmDialog({
        title: `Réinitialiser le mot de passe de ${email} ?`,
        text: 'Son mot de passe actuel ne fonctionnera plus. À sa prochaine visite sur la page de connexion, cette personne tapera son adresse et choisira un nouveau mot de passe.',
        okLabel: 'Réinitialiser',
      });
      if (!ok) return;
      try {
        await ctx.api.resetAccount(email);
        lastInvite = email;
        toast(`Mot de passe de ${email} réinitialisé.`);
      } catch (err) { toast(friendlyError(err).message); }
      await draw();
      return;
    }
    if (btn.dataset.act === 'remove') {
      const ok = await confirmDialog({ title: `Retirer ${email} ?`, text: 'Cette personne ne pourra plus gérer le site. Vous pourrez l’ajouter de nouveau plus tard.', okLabel: 'Retirer' });
      if (!ok) return;
      try {
        await ctx.api.removeAdmin(email);
        if (lastInvite === email) lastInvite = '';
        toast(`${email} a été retiré(e) de l’équipe.`);
      } catch (err) { toast(friendlyError(err).message); }
      await draw();
    }
  });

  host.addEventListener('change', async (e) => {
    const select = e.target.closest('[data-role]');
    const email = select?.closest('[data-email]')?.dataset.email;
    if (!email) return;
    try {
      await ctx.api.updateAdminRole(email, select.value);
      toast(`${email} est maintenant ${roleLabel(select.value).toLowerCase()}.`);
    } catch (err) { toast(friendlyError(err).message); }
    await draw();
  });

  await draw();
  return null;
}
