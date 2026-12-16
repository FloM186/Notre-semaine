import { signOut } from 'firebase/auth';
import { useState } from 'react';
import { addChildProfile, allowEmail, isEmail, normalizeEmail, removeProfile, renameFamily, renewJoinCode, revokeEmail, saveMember } from '../data/actions';
import { useAccessList, useFamily } from '../data/store';
import { auth } from '../firebase';
import { MEMBER_COLORS } from '../lib/seed';
import { quotasOf } from '../lib/stars';
import type { Member } from '../lib/types';
import { ShareIcon } from '../ui/Icons';
import { ConfirmButton, Sheet, Stepper, initials, useToast } from '../ui/kit';
import { useInstallPrompt } from '../ui/install';
import { BackupCard } from './Backup';
import { AMBIANCES, applyAmbiance, applyAppearance, getAppearance, setDecor, setSons, setTaps, usePrefs, type Appearance } from '../ui/theme';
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
        <p className="hint">Ces réglages ne concernent que ce téléphone.</p>
      </div>

      <BackupCard />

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

      <button className="btn btn-block" onClick={() => signOut(auth)}>
        Se déconnecter
      </button>
    </Sheet>
  );
}

function MemberEditor({ member, isMe }: { member: Member; isMe: boolean }) {
  const { fid } = useFamily();
  const [name, setName] = useState(member.name);
  const save = (patch: Partial<Member>) => saveMember(fid, { ...member, ...patch });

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
        <Stepper value={member.quotas?.sport ?? 0} max={7} label={`Séances de sport de ${member.name}`} onChange={(v) => save({ quotas: { ...member.quotas, sport: v } })} />
      </div>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span style={{ fontWeight: 700 }}>Étirements / semaine</span>
        <Stepper value={member.quotas?.stretch ?? 0} max={7} label={`Séances d’étirements de ${member.name}`} onChange={(v) => save({ quotas: { ...member.quotas, stretch: v } })} />
      </div>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span style={{ fontWeight: 700 }}>Dates / semaine</span>
        <Stepper value={quotasOf(member).date} max={7} label={`Dates de ${member.name}`} onChange={(v) => save({ quotas: { ...quotasOf(member), date: v } })} />
      </div>
      {!member.uid && (
        <ConfirmButton label="Supprimer ce profil" confirmLabel="Confirmer la suppression" onConfirm={() => removeProfile(fid, member.id)} />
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
