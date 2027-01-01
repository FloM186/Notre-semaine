import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { onWriteError } from '../data/actions';
import { CloseIcon, MinusIcon, PlusIcon } from './Icons';

/* ------------------------------------------------------------------ */
/* Feuille (bottom sheet)                                              */
/* ------------------------------------------------------------------ */

export function Sheet({
  title,
  subtitle,
  onClose,
  children,
  tall,
}: {
  title: string;
  subtitle?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  tall?: boolean;
}) {
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const node = ref.current;
    node?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current();
    };
    node?.addEventListener('keydown', onKey);
    return () => {
      node?.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, []);

  return (
    <div
      className="sheet-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={ref}
        className={`sheet${tall ? ' tall' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <div className="sheet-head">
          <div>
            <h2 id={titleId}>{title}</h2>
            {subtitle && <div className="sub" style={{ fontSize: 14, marginTop: 2 }}>{subtitle}</div>}
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Fermer">
            <CloseIcon />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Toast                                                               */
/* ------------------------------------------------------------------ */

interface ToastData {
  id: number;
  message: string;
  error?: boolean;
  action?: { label: string; run: () => void };
  /** Message discret : gris, avec une croix pour le fermer. */
  quiet?: boolean;
}

interface ToastOptions {
  quiet?: boolean;
  /** Durée d'affichage en millisecondes. */
  ms?: number;
}

/** Affiche un message ; la fonction rendue le ferme, s'il est encore à l'écran. */
type ShowToast = (message: string, action?: ToastData['action'], options?: ToastOptions) => () => void;

const ToastCtx = createContext<ShowToast>(() => () => {});

export function useToast() {
  return useContext(ToastCtx);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastData | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const lastId = useRef(0);

  const show = useCallback((message: string, action?: ToastData['action'], options: ToastOptions & { error?: boolean } = {}) => {
    window.clearTimeout(timer.current);
    const id = ++lastId.current;
    setToast({ id, message, action, error: options.error, quiet: options.quiet });
    timer.current = window.setTimeout(() => setToast(null), options.ms ?? (action ? 5000 : 2800));
    return () => setToast((t) => (t?.id === id ? null : t));
  }, []);

  useEffect(() => onWriteError((m) => void show(m, undefined, { error: true })), [show]);

  const api = useCallback<ShowToast>((message, action, options) => show(message, action, options), [show]);

  return (
    <ToastCtx.Provider value={api}>
      {children}
      <div aria-live="polite" role="status">
        {toast && (
          // Un appui sur le message le ferme tout de suite (confort au doigt).
          <div key={toast.id} className={`toast${toast.error ? ' error' : ''}${toast.quiet ? ' quiet' : ''}`} onClick={() => setToast(null)}>
            <span>{toast.message}</span>
            {toast.action && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  toast.action?.run();
                  setToast(null);
                }}
              >
                {toast.action.label}
              </button>
            )}
            {toast.quiet && (
              <button className="toast-close" aria-label="Fermer le message">
                <CloseIcon size={18} />
              </button>
            )}
          </div>
        )}
      </div>
    </ToastCtx.Provider>
  );
}

/* ------------------------------------------------------------------ */
/* Bouton à confirmer d'un second appui                                */
/* ------------------------------------------------------------------ */

export function ConfirmButton({
  label,
  confirmLabel,
  onConfirm,
  className = 'btn btn-danger',
  ariaLabel,
  children,
}: {
  label?: string;
  confirmLabel: string;
  onConfirm: () => void;
  className?: string;
  ariaLabel?: string;
  children?: ReactNode;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = window.setTimeout(() => setArmed(false), 3500);
    return () => window.clearTimeout(t);
  }, [armed]);
  return (
    <button
      type="button"
      className={`${className}${armed ? ' btn-armed' : ''}`}
      aria-label={armed ? confirmLabel : ariaLabel}
      onClick={() => {
        if (armed) {
          setArmed(false);
          onConfirm();
        } else setArmed(true);
      }}
    >
      {armed ? confirmLabel : children ?? label}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Compteur − / +                                                      */
/* ------------------------------------------------------------------ */

export function Stepper({
  value,
  min = 0,
  max = 99,
  onChange,
  label,
  suffix,
}: {
  value: number;
  min?: number;
  max?: number;
  onChange: (v: number) => void;
  label: string;
  suffix?: string;
}) {
  // Valeur affichée tout de suite : l'enregistrement revient un instant plus tard, et des appuis
  // rapprochés doivent s'additionner au lieu de repartir de l'ancienne valeur.
  const [shown, setShown] = useState(value);
  const latest = useRef(value);
  const sent = useRef<number[]>([]);
  const current = useRef(value);
  const settle = useRef(0);
  useEffect(() => {
    current.current = value;
    const echo = sent.current.indexOf(value);
    if (value !== latest.current && echo >= 0) {
      // Retour d'un appui intermédiaire : la suite arrive.
      sent.current = sent.current.slice(echo + 1);
      return;
    }
    sent.current = [];
    latest.current = value;
    setShown(value);
  }, [value]);
  useEffect(() => () => window.clearTimeout(settle.current), []);
  const step = (delta: number) => {
    const next = Math.min(max, Math.max(min, latest.current + delta));
    if (next === latest.current) return;
    latest.current = next;
    sent.current.push(next);
    setShown(next);
    onChange(next);
    // Deux secondes après le dernier appui, la valeur enregistrée fait foi.
    window.clearTimeout(settle.current);
    settle.current = window.setTimeout(() => {
      sent.current = [];
      latest.current = current.current;
      setShown(current.current);
    }, 2000);
  };
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" className="icon-btn" aria-label={`Moins : ${label}`} disabled={shown <= min} onClick={() => step(-1)}>
        <MinusIcon size={18} />
      </button>
      <output aria-live="polite">
        {shown}
        {suffix ? ` ${suffix}` : ''}
      </output>
      <button type="button" className="icon-btn" aria-label={`Plus : ${label}`} disabled={shown >= max} onClick={() => step(1)}>
        <PlusIcon size={18} />
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Divers                                                              */
/* ------------------------------------------------------------------ */

export function useLocalState<T extends string>(key: string, initial: T): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(() => (localStorage.getItem(key) as T | null) ?? initial);
  const set = useCallback(
    (v: T) => {
      localStorage.setItem(key, v);
      setValue(v);
    },
    [key],
  );
  return [value, set];
}

/** Couleur d'une surface teintée (classe `tint`) : pleine de jour, atténuée en mode nuit. */
export function tint(color: string): React.CSSProperties {
  return { '--c': color } as React.CSSProperties;
}

export function initials(name: string): string {
  return name.trim().charAt(0).toUpperCase() || '?';
}
