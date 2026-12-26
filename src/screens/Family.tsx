import { signOut } from 'firebase/auth';
import { collection, getDocs, limit, onSnapshot, orderBy, query, writeBatch, type Timestamp } from 'firebase/firestore';
import { createPortal } from 'react-dom';
import { useEffect, useState } from 'react';
import { db } from '../firebase';
import { CHANGELOG } from '../lib/changelog';
import { ChangelogList } from './Notices';
import {
  addChildProfile,
  allowEmail,
  isEmail,
  normalizeEmail,
  removeMember,
  removeProfile,
  renameFamily,
  renewJoinCode,
  revokeEmail,
  patchMember,
  saveMember,
  savePantry,
} from '../data/actions';
import { useAccessList, useFamily } from '../data/store';
import { auth } from '../firebase';
import { DEFAULT_PANTRY, addToPantry, pantryOf } from '../lib/pantry';
import { MEMBER_COLORS } from '../lib/seed';
import { quotasOf } from '../lib/stars';
import type { Member } from '../lib/types';
import { CloseIcon, ShareIcon } from '../ui/Icons';
import { ConfirmButton, Sheet, Stepper, initials, useToast } from '../ui/kit';
import { useInstallPrompt } from '../ui/install';
import { BackupCard } from './Backup';
import { AMBIANCES, applyAmbiance, applyAppearance, getAppearance, setDecor, setSons, setTaps, setVibrations, usePrefs, type Appearance } from '../ui/theme';
import { playSound } from '../ui/sounds';

export function FamilySheet({ onClose }: { onClose: () => void }) {
  const { family, fid, members, me } = useFamily();
  const toast = useToast();
  const [familyName, setFamilyName] = useState(family.name);
  const [childName, setChildName] = useState('');
  const install = useInstallPrompt();
  const [appearance, setAppearance] = useState<Appearance>(getAppearance);
  const prefs = usePrefs();

  const shareText = `Rejoins « ${family.name} » sur Notre semaine : ${location.origin}${import.meta.env.BASE_URL}?rejoindre=${family.joinCode} (code : ${family.joinCode})`;

  return (
    <Sheet title="Famille et réglages" onClose={onClose} tall>
      <SettingsNav />
      <h3 className="settings-title" tabIndex={-1} id="reglages-famille">
        Famille
      </h3>
      <label className="field">
        Nom de la famille
        <input
          className="input"
          value={familyName}
          onChange={(e) => setFamilyName(e.target.value)}
          onBlur={() => familyName.trim() && familyName !== family.name && renameFamily(fid, familyName.trim())}
        />
      </label>

      <div className="card stack">
        <div style={{ fontWeight: 800 }}>Inviter quelqu’un</div>
        <p className="hint">Sur l’autre téléphone : ouvrir l’appli, se connecter, choisir « Rejoindre » et saisir ce code.</p>
        <div className="code" aria-label={`Code d’invitation : ${family.joinCode.split('').join(' ')}`}>
          {family.joinCode}
        </div>
        <div className="row">
          {'share' in navigator && (
            <button className="btn grow" onClick={() => navigator.share({ title: 'Notre semaine', text: shareText }).catch(() => {})}>
              <ShareIcon size={20} />
              Partager
            </button>
          )}
          <button
            className="btn grow"
            onClick={() =>
              navigator.clipboard
                .writeText(shareText)
                .then(() => toast('Invitation copiée'))
                .catch(() => toast('Copie impossible : notez le code'))
            }
          >
            Copier
          </button>
        </div>
        <ConfirmButton
          className="btn btn-small"
          label="Changer le code"
          confirmLabel="Confirmer : l’ancien code ne marchera plus"
          onConfirm={() =>
            renewJoinCode(fid, family.joinCode)
              .then((code) => toast(`Nouveau code : ${code}`))
              .catch((e: Error) => toast(e.message))
          }
        />
      </div>

      <AccessCard />

      <div className="section-title">Membres et objectifs de la semaine</div>
      {members.map((m) => (
        <MemberEditor key={m.id} member={m} isMe={m.id === me.id} />
      ))}

      <form
        className="card stack"
        onSubmit={(e) => {
          e.preventDefault();
          const n = childName.trim();
          if (!n) return;
          addChildProfile(fid, n, MEMBER_COLORS[members.length % MEMBER_COLORS.length]);
          setChildName('');
          toast(`Profil « ${n} » ajouté`);
        }}
      >
        <label className="field">
          Ajouter un enfant (profil sans compte)
          <input className="input" value={childName} onChange={(e) => setChildName(e.target.value)} placeholder="Prénom" />
        </label>
        <button className="btn" type="submit" disabled={!childName.trim()}>
          Ajouter le profil
        </button>
      </form>

      <h3 className="settings-title" tabIndex={-1} id="reglages-courses">
        Courses
      </h3>
      <PantryCard />

      <h3 className="settings-title" tabIndex={-1} id="reglages-apparence">
        Apparence
      </h3>
      <div className="card stack">
        <div style={{ fontWeight: 800 }}>Apparence</div>
        <div className="chips wrap" role="radiogroup" aria-label="Apparence">
          {(
            [
              ['auto', 'Comme le téléphone'],
              ['light', 'Clair'],
              ['dark', 'Sombre'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              className="chip"
              role="radio"
              aria-checked={appearance === id}
              onClick={() => {
                applyAppearance(id);
                setAppearance(id);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div style={{ fontWeight: 800, marginTop: 4 }}>Thème</div>
        <div className="chips wrap" role="radiogroup" aria-label="Thème">
          {AMBIANCES.map((a) => (
            <button key={a.id} className="chip" role="radio" aria-checked={prefs.ambiance === a.id} onClick={() => applyAmbiance(a.id)} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <span className="theme-swatch" aria-hidden="true" style={{ background: `linear-gradient(135deg, ${a.swatch[0]} 50%, ${a.swatch[1]} 50%)` }} />
              {a.label}
            </button>
          ))}
        </div>
        {prefs.ambiance !== 'classique' && (
          <>
            <label className="switch-row">
              <input type="checkbox" checked={prefs.decor} onChange={(e) => setDecor(e.target.checked)} />
              Décor animé ({AMBIANCES.find((a) => a.id === prefs.ambiance)?.fx})
            </label>
            <label className="switch-row">
              <input
                type="checkbox"
                checked={prefs.sons}
                onChange={(e) => {
                  setSons(e.target.checked);
                  if (e.target.checked) playSound('star');
                }}
              />
              Petits sons (coche, étoile gagnée)
            </label>
            {prefs.sons && (
              <label className="switch-row sub">
                <input type="checkbox" checked={prefs.taps} onChange={(e) => setTaps(e.target.checked)} />
                Aussi un son léger à chaque bouton
              </label>
            )}
          </>
        )}
        <label className="switch-row">
          <input type="checkbox" checked={prefs.vibrations} onChange={(e) => setVibrations(e.target.checked)} />
          Petites vibrations (coche, étoile, glisser)
        </label>
        <p className="hint">Ces réglages ne concernent que ce téléphone.</p>
      </div>

      <h3 className="settings-title" tabIndex={-1} id="reglages-sauvegarde">
        Sauvegarde
      </h3>
      <BackupCard />

      <h3 className="settings-title" tabIndex={-1} id="reglages-appli">
        Appli
      </h3>

      <div className="card stack">
        <div style={{ fontWeight: 800 }}>Installer sur le téléphone</div>
        {install ? (
          <button className="btn btn-primary" onClick={install}>
            Installer l’appli
          </button>
        ) : (
          <p className="hint">
            Dans Chrome : menu ⋮ puis « Ajouter à l’écran d’accueil ». Dans Samsung Internet : menu ≡ puis « Ajouter la page à » → « Écran d’accueil ».
          </p>
        )}
      </div>

      <ErrorLogCard />
      <AboutCard />

      <button className="btn btn-block" onClick={() => signOut(auth)}>
        Se déconnecter
      </button>
    </Sheet>
  );
}

function MemberEditor({ member, isMe }: { member: Member; isMe: boolean }) {
  const { fid } = useFamily();
  const toast = useToast();
  const [name, setName] = useState(member.name);
  const save = (patch: Parameters<typeof patchMember>[2]) => patchMember(fid, member.id, patch);

  return (
    <div className="card stack">
      <div className="row">
        <span className="avatar" style={{ background: member.color }}>
          {initials(member.name)}
        </span>
        <label className="grow">
          <span className="sr-only">Prénom</span>
          <input
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => name.trim() && name !== member.name && save({ name: name.trim() })}
          />
        </label>
      </div>
      <div className="sub">{isMe ? 'Vous' : member.uid ? 'Compte connecté' : 'Profil sans compte'}</div>
      <div className="swatches" role="radiogroup" aria-label={`Couleur de ${member.name}`}>
        {MEMBER_COLORS.map((c, k) => (
          <button
            key={c}
            className="swatch"
            role="radio"
            aria-checked={member.color === c}
            aria-label={`Couleur ${k + 1}`}
            style={{ background: c, width: 36, height: 36 }}
            onClick={() => save({ color: c })}
          />
        ))}
      </div>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span style={{ fontWeight: 700 }}>Sport / semaine</span>
        <Stepper value={member.quotas?.sport ?? 0} max={7} label={`Séances de sport de ${member.name}`} onChange={(v) => save({ quotas: { sport: v } })} />
      </div>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span style={{ fontWeight: 700 }}>Étirements / semaine</span>
        <Stepper value={member.quotas?.stretch ?? 0} max={7} label={`Séances d’étirements de ${member.name}`} onChange={(v) => save({ quotas: { stretch: v } })} />
      </div>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span style={{ fontWeight: 700 }}>Dates / semaine</span>
        <Stepper value={quotasOf(member).date} max={7} label={`Dates de ${member.name}`} onChange={(v) => save({ quotas: { date: v } })} />
      </div>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span style={{ fontWeight: 700 }}>Balades / semaine</span>
        <Stepper value={quotasOf(member).walk} max={7} label={`Balades de ${member.name}`} onChange={(v) => save({ quotas: { walk: v } })} />
      </div>
      {!member.uid && (
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <span style={{ fontWeight: 700 }}>Petites tâches / semaine</span>
          <Stepper
            value={quotasOf(member).tasks}
            max={14}
            label={`Petites tâches de ${member.name}`}
            onChange={(v) => save({ quotas: { tasks: v } })}
          />
        </div>
      )}
      {!member.uid && (
        <button
          className="btn btn-danger"
          onClick={() => {
            removeProfile(fid, member.id);
            toast(`Profil « ${member.name} » supprimé`, { label: 'Annuler', run: () => saveMember(fid, member) });
          }}
        >
          Supprimer ce profil
        </button>
      )}
      {member.uid && !isMe && (
        <>
          <ConfirmButton
            label="Retirer de la famille"
            ariaLabel={`Retirer ${member.name} de la famille`}
            confirmLabel={`Confirmer : ${member.name} n’aura plus accès`}
            onConfirm={() => {
              removeMember(fid, member);
              toast(`${member.name} ne fait plus partie de la famille`);
            }}
          />
          <p className="hint">
            Pour l’empêcher de revenir, changez aussi le code d’invitation, ou retirez son adresse de la liste d’accès.
          </p>
        </>
      )}
    </div>
  );
}

/** Liste des adresses Google autorisées à utiliser l'appli (config/acces). */
function AccessCard() {
  const { user } = useFamily();
  const list = useAccessList();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const mine = (user.email ?? '').toLowerCase();
  if (list.state === 'loading') return null;
  return (
    <div className="card stack">
      <div style={{ fontWeight: 800 }}>Accès à l’appli</div>
      {list.state === 'absente' ? (
        <p className="hint">
          Liste d’accès pas encore activée : n’importe quel compte Google peut se connecter, sans jamais voir vos données. Pour la réserver à
          vos adresses, suivez l’étape « Accès sur invitation » du guide (README).
        </p>
      ) : (
        <>
          <p className="hint">Seules ces adresses Google peuvent se connecter. La liste reste privée, dans votre base Firebase.</p>
          <ul className="access-list" aria-label="Adresses autorisées">
            {[...list.emails].sort().map((e) => (
              <li key={e}>
                <span className="access-email">{e}</span>
                {e === mine ? (
                  <span className="hint">vous</span>
                ) : (
                  <ConfirmButton className="btn btn-small" label="Retirer" ariaLabel={`Retirer ${e}`} confirmLabel={`Confirmer le retrait de ${e}`} onConfirm={() => revokeEmail(e)} />
                )}
              </li>
            ))}
          </ul>
          <form
            className="row"
            onSubmit={(ev) => {
              ev.preventDefault();
              if (!isEmail(email)) return;
              if (list.emails.includes(normalizeEmail(email))) {
                toast('Cette adresse est déjà autorisée');
                return;
              }
              allowEmail(email);
              toast(`${normalizeEmail(email)} peut maintenant se connecter`);
              setEmail('');
            }}
          >
            <input
              className="input grow"
              type="email"
              inputMode="email"
              autoCapitalize="none"
              aria-label="Adresse Google à autoriser"
              placeholder="prenom@gmail.com"
              value={email}
              onChange={(ev) => setEmail(ev.target.value)}
            />
            <button className="btn" type="submit" disabled={!isEmail(email)}>
              Autoriser
            </button>
          </form>
        </>
      )}
    </div>
  );
}

/** Ingrédients toujours à la maison : ils ne partent pas dans les courses avec les recettes. */
function PantryCard() {
  const { family, fid } = useFamily();
  const toast = useToast();
  const [draft, setDraft] = useState('');
  const pantry = pantryOf(family);
  const add = () => {
    const next = addToPantry(pantry, draft);
    if (next) savePantry(fid, next);
    else if (draft.trim()) toast('Déjà dans le placard');
    setDraft('');
  };
  const isDefault = pantry.length === DEFAULT_PANTRY.length && pantry.every((p, k) => p === DEFAULT_PANTRY[k]);

  return (
    <div className="card stack">
      <div style={{ fontWeight: 800 }}>Placard</div>
      <p className="hint">
        Toujours à la maison : ces ingrédients ne s’ajoutent pas aux courses avec une recette, un rappel s’affiche à la place. « Huile » couvre
        aussi « Huile d’olive ». Commun à toute la famille.
      </p>
      {pantry.length > 0 ? (
        <ul className="chips wrap" aria-label="Ingrédients du placard" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {pantry.map((p) => (
            <li key={p} className="tag-pill">
              {p}
              <button type="button" className="tag-remove" aria-label={`Retirer ${p} du placard`} onClick={() => savePantry(fid, pantry.filter((x) => x !== p))}>
                <CloseIcon size={14} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="hint">Placard vide : tous les ingrédients partent dans les courses.</p>
      )}
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <input
          className="input grow"
          aria-label="Ingrédient à ajouter au placard"
          placeholder="Ex. sauce soja, bouillon"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          enterKeyHint="done"
          autoComplete="off"
        />
        <button className="btn" type="submit" disabled={!draft.trim()}>
          Ajouter
        </button>
      </form>
      {!isDefault && (
        <button className="btn btn-small" type="button" onClick={() => savePantry(fid, DEFAULT_PANTRY)}>
          Revenir à la liste de départ
        </button>
      )}
    </div>
  );
}

interface LoggedError {
  id: string;
  at: Date | null;
  msg: string;
  where: string;
  who: string;
  device: string;
  version: string;
}

const STAMP = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Erreurs notées sur les téléphones de la famille (les 20 dernières). */
function ErrorLogCard() {
  const { fid } = useFamily();
  const toast = useToast();
  const [errors, setErrors] = useState<LoggedError[] | null>(null);
  useEffect(
    () =>
      onSnapshot(
        query(collection(db, 'families', fid, 'erreurs'), orderBy('at', 'desc'), limit(20)),
        (snap) =>
          setErrors(
            snap.docs.map((d) => {
              const v = d.data({ serverTimestamps: 'estimate' });
              return { id: d.id, at: (v.at as Timestamp | null)?.toDate() ?? null, msg: v.msg ?? '', where: v.where ?? '', who: v.who ?? '', device: v.device ?? '', version: v.version ?? '' };
            }),
          ),
        () => setErrors([]),
      ),
    [fid],
  );
  if (errors === null) return null;

  return (
    <div className="card stack">
      <div style={{ fontWeight: 800 }}>Journal d’erreurs</div>
      {errors.length === 0 ? (
        <p className="hint">Aucune erreur notée. Tout va bien.</p>
      ) : (
        <>
          <ul className="error-list" aria-label="Erreurs notées">
            {errors.map((e) => (
              <li key={e.id}>
                <div className="error-msg">{e.msg}</div>
                <div className="sub">
                  {[e.at ? STAMP.format(e.at) : '', e.who, e.device, e.where, e.version && `version ${e.version}`].filter(Boolean).join(' · ')}
                </div>
              </li>
            ))}
          </ul>
          <ConfirmButton
            className="btn btn-small"
            label="Vider le journal"
            confirmLabel="Confirmer : vider le journal"
            onConfirm={async () => {
              const snap = await getDocs(collection(db, 'families', fid, 'erreurs'));
              const batch = writeBatch(db);
              snap.docs.slice(0, 450).forEach((d) => batch.delete(d.ref));
              await batch.commit().catch(() => {});
              toast('Journal vidé');
            }}
          />
        </>
      )}
    </div>
  );
}

/** Version de l'appli et dernières nouveautés. */
function AboutCard() {
  const [open, setOpen] = useState(false);
  return (
    <div className="card stack">
      <div style={{ fontWeight: 800 }}>À propos</div>
      <p className="hint">
        Version {__APP_VERSION__} du {__BUILD_DATE__.split('-').reverse().join('/')}. Les mises à jour s’installent seules à l’ouverture.
      </p>
      <button className="btn btn-small" onClick={() => setOpen(true)}>
        Voir les nouveautés
      </button>
      {open &&
        createPortal(
          <Sheet title="Nouveautés" onClose={() => setOpen(false)}>
            <ChangelogList entries={CHANGELOG} />
          </Sheet>,
          document.querySelector('.app') ?? document.body,
        )}
    </div>
  );
}

const RUBRIQUES = [
  ['reglages-famille', 'Famille'],
  ['reglages-courses', 'Courses'],
  ['reglages-apparence', 'Apparence'],
  ['reglages-sauvegarde', 'Sauvegarde'],
  ['reglages-appli', 'Appli'],
] as const;

/** Rubriques en haut des réglages : un appui fait défiler jusqu'à la rubrique. */
function SettingsNav() {
  return (
    <nav className="settings-nav" aria-label="Rubriques des réglages">
      {RUBRIQUES.map(([id, label]) => (
        <button
          key={id}
          type="button"
          className="chip chip-small"
          onClick={() => {
            const el = document.getElementById(id);
            const sheet = el?.closest('.sheet');
            if (!el || !sheet) return;
            // On fait défiler la fenêtre des réglages seulement (pas l'écran derrière).
            const top = sheet.scrollTop + el.getBoundingClientRect().top - sheet.getBoundingClientRect().top - 16;
            const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
            sheet.scrollTo({ top, behavior: reduce ? 'auto' : 'smooth' });
            el.focus({ preventScroll: true });
          }}
        >
          {label}
        </button>
      ))}
    </nav>
  );
}
