import { useEffect, useState } from 'react';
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
import { useFamily } from '../data/store';
import { ConfirmButton, useToast } from '../ui/kit';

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
  const { fid, family, me } = useFamily();
  const toast = useToast();
  const status = useBackupStatus();
  const dropbox = useDropboxState();
  const [folder, setFolder] = useState(dropbox?.folder ?? DEFAULT_FOLDER);
  const [busy, setBusy] = useState<'' | 'dropbox' | 'zip'>('');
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
      <p className="hint">
        Une note Markdown par recette et par semaine, consultable dans Obsidian. La sauvegarde va de l’appli vers Dropbox : les modifications faites dans Obsidian ne reviennent pas dans l’appli.
      </p>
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
    </div>
  );
}
