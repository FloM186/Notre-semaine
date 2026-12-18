import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { describeBackup, downloadBackupZip, runDropboxBackup, useBackupStatus } from '../data/backup';
import {
  DEFAULT_FOLDER,
  disconnectDropbox,
  dropboxAvailable,
  getDropbox,
  normalizeFolder,
  onDropboxChange,
  startDropboxAuth,
  updateDropbox,
} from '../data/dropbox';
import { importRecipeNotes, readBackupFile, readDropboxBackup, restoreEverything, restoreMissingRecipes } from '../data/restore';
import { useFamily } from '../data/store';
import { planRestore, type Backup } from '../lib/restore';
import { ConfirmButton, Sheet, useToast } from '../ui/kit';

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

function when(d: Date): string {
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${d.getDate()} ${MONTHS[d.getMonth()]} à ${hh}:${mm}`;
}

function useDropboxState() {
  const [state, setState] = useState(getDropbox);
  useEffect(() => onDropboxChange(() => setState(getDropbox())), []);
  return state;
}

/** Sauvegarde des recettes et des semaines en notes Markdown, lisibles dans Obsidian. */
export function BackupCard() {
  const { fid, family, me, user, recipes } = useFamily();
  const toast = useToast();
  const status = useBackupStatus();
  const dropbox = useDropboxState();
  const [folder, setFolder] = useState(dropbox?.folder ?? DEFAULT_FOLDER);
  const [busy, setBusy] = useState<'' | 'dropbox' | 'zip' | 'lecture'>('');
  const [backup, setBackup] = useState<Backup | null>(null);

  const open = async (read: () => Promise<Backup>) => {
    setBusy('lecture');
    try {
      setBackup(await read());
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Sauvegarde illisible');
    } finally {
      setBusy('');
    }
  };

  const importNotes = async (files: File[]) => {
    if (!files.length) return;
    setBusy('lecture');
    try {
      const r = await importRecipeNotes(fid, user.uid, files, recipes, family.aisleMemory);
      const parts = [];
      if (r.added.length) parts.push(`${r.added.length} recette${r.added.length > 1 ? 's' : ''} importée${r.added.length > 1 ? 's' : ''} : ${r.added.join(', ')}`);
      if (r.skipped.length) parts.push(`déjà présente${r.skipped.length > 1 ? 's' : ''} : ${r.skipped.join(', ')}`);
      if (r.unreadable.length) parts.push(`illisible${r.unreadable.length > 1 ? 's' : ''} : ${r.unreadable.join(', ')}`);
      toast(parts.join(' · ') || 'Aucune recette importée');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Import impossible');
    } finally {
      setBusy('');
    }
  };
  const who = { fid, family, me };

  const run = async (what: 'dropbox' | 'zip') => {
    setBusy(what);
    try {
      if (what === 'zip') await downloadBackupZip(who);
      else toast(describeBackup(await runDropboxBackup(who)));
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Sauvegarde impossible');
    } finally {
      setBusy('');
    }
  };

  const folderField = (
    <label className="field">
      Dossier dans Dropbox
      <input
        className="input"
        value={folder}
        onChange={(e) => setFolder(e.target.value)}
        onBlur={() => {
          const f = normalizeFolder(folder);
          setFolder(f);
          if (dropbox && f !== dropbox.folder) updateDropbox({ folder: f });
        }}
        placeholder="/Obsidian/Mon coffre/Notre semaine"
        autoCapitalize="off"
        autoComplete="off"
      />
    </label>
  );

  return (
    <div className="card stack">
      <div style={{ fontWeight: 800 }}>Sauvegarde Obsidian (Dropbox)</div>
      <p className="hint">Une note par recette et par semaine, envoyée dans votre coffre Obsidian.</p>
      <p className="sub" role="status">
        {status?.at ? `Dernière sauvegarde : ${when(status.at)} par ${status.by} (${status.notes} notes)` : 'Aucune sauvegarde Dropbox pour l’instant.'}
      </p>

      {!dropboxAvailable && (
        <p className="hint">Dropbox n’est pas encore configuré pour cette appli (voir la section « Sauvegarde Dropbox » du README).</p>
      )}

      {dropboxAvailable && !dropbox && (
        <>
          {folderField}
          <p className="hint">Indiquez un dossier de votre coffre Obsidian, par exemple « /Obsidian/Mon coffre/Notre semaine ».</p>
          <button className="btn btn-primary" onClick={() => startDropboxAuth(folder)}>
            Connecter Dropbox
          </button>
        </>
      )}

      {dropboxAvailable && dropbox && (
        <>
          {folderField}
          <label className="row" style={{ fontWeight: 700, minHeight: 44 }}>
            <input
              type="checkbox"
              checked={dropbox.auto}
              onChange={(e) => updateDropbox({ auto: e.target.checked })}
              style={{ width: 22, height: 22 }}
            />
            Sauvegarde automatique (une fois par jour)
          </label>
          <button className="btn btn-primary" onClick={() => run('dropbox')} disabled={busy !== ''}>
            {busy === 'dropbox' ? 'Sauvegarde en cours…' : 'Sauvegarder maintenant'}
          </button>
          <ConfirmButton
            className="btn"
            label="Déconnecter Dropbox"
            confirmLabel="Confirmer la déconnexion"
            onConfirm={() => {
              disconnectDropbox();
              toast('Dropbox déconnecté de ce téléphone');
            }}
          />
        </>
      )}

      <button className="btn" onClick={() => run('zip')} disabled={busy !== ''}>
        {busy === 'zip' ? 'Préparation…' : 'Télécharger une copie (.zip)'}
      </button>

      <div className="restore-actions">
        <div style={{ fontWeight: 800, marginTop: 6 }}>Restaurer ou importer</div>
        <p className="hint">On voit d’abord ce que contient la sauvegarde ; rien n’est supprimé.</p>
        {dropboxAvailable && dropbox && (
          <button className="btn" onClick={() => open(() => readDropboxBackup(dropbox.folder))} disabled={busy !== ''}>
            {busy === 'lecture' ? 'Lecture…' : 'Restaurer depuis Dropbox'}
          </button>
        )}
        <label className={`btn file-btn${busy ? ' disabled' : ''}`}>
          Restaurer depuis un fichier (.zip, .json)
          <input
            type="file"
            accept=".zip,.json,application/zip,application/json"
            disabled={busy !== ''}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) open(() => readBackupFile(f));
            }}
          />
        </label>
        <label className={`btn file-btn${busy ? ' disabled' : ''}`}>
          Importer des recettes Obsidian (.md)
          <input
            type="file"
            multiple
            accept=".md,text/markdown,text/plain"
            disabled={busy !== ''}
            onChange={(e) => {
              const files = [...(e.target.files ?? [])];
              e.target.value = '';
              importNotes(files);
            }}
          />
        </label>
      </div>
      {/* Au-dessus de la fenêtre des réglages (et non dedans). */}
      {backup && createPortal(<RestoreSheet backup={backup} onClose={() => setBackup(null)} />, document.querySelector('.app') ?? document.body)}
    </div>
  );
}

const DATE = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Ce que contient la sauvegarde, et les deux façons de la restaurer. */
function RestoreSheet({ backup, onClose }: { backup: Backup; onClose: () => void }) {
  const { fid, user, family, recipes, members } = useFamily();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const plan = planRestore(backup, { recipes, members, activityTypes: family.activityTypes });
  const n = plan.missing.length;
  const total = backup.recipes.length;

  const go = async (all: boolean) => {
    setBusy(true);
    try {
      if (all) {
        await restoreEverything(fid, user.uid, family, backup, plan);
        toast(`Sauvegarde restaurée : ${total} recettes, ${plan.weeks} semaines`);
      } else {
        const added = await restoreMissingRecipes(fid, user.uid, backup, plan);
        toast(`${added} recette${added > 1 ? 's' : ''} restaurée${added > 1 ? 's' : ''}`);
      }
      onClose();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Restauration impossible');
      setBusy(false);
    }
  };

  return (
    <Sheet title="Restaurer la sauvegarde" onClose={onClose}>
      <div className="card stack" role="status">
        {backup.savedAt && (
          <div style={{ fontWeight: 800 }}>
            Sauvegarde du {DATE.format(backup.savedAt)}
            {backup.savedBy ? ` par ${backup.savedBy}` : ''}
          </div>
        )}
        <div>
          {total} recette{total > 1 ? 's' : ''}, dont <strong>{n} absente{n > 1 ? 's' : ''}</strong> de l’appli
          {backup.photos.size > 0 ? ` · ${backup.photos.size} photo${backup.photos.size > 1 ? 's' : ''}` : ''}
        </div>
        <div>
          {plan.weeks} semaine{plan.weeks > 1 ? 's' : ''} de menu et d’agenda ({backup.menu.length} repas, {`${backup.agenda.length} créneau${backup.agenda.length > 1 ? 'x' : ''}`})
        </div>
        {n > 0 && n <= 12 && <div className="sub">
            Absente{n > 1 ? 's' : ''} : {plan.missing.map((r) => r.name).join(', ')}
          </div>}
      </div>
      <button className="btn btn-primary btn-block" disabled={busy || n === 0} onClick={() => go(false)}>
        {n === 0 ? 'Aucune recette manquante' : n === 1 ? 'Ajouter la recette manquante' : `Ajouter les ${n} recettes manquantes`}
      </button>
      <ConfirmButton
        className="btn btn-block"
        label="Tout restaurer"
        confirmLabel="Confirmer : tout remettre comme dans la sauvegarde"
        onConfirm={() => go(true)}
      />
      <p className="hint">
        « Tout restaurer » remet les recettes, menus et agenda de la sauvegarde, ainsi que les profils enfants et activités disparus. Une
        recette modifiée depuis reprend sa version sauvegardée. Rien n’est supprimé et la liste de courses n’est pas touchée.
      </p>
    </Sheet>
  );
}
