import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon } from '../ui/icons';
import { tr } from '../shared/i18n';

/* ---------- toasts ---------- */

type Toast = { id: number; text: string; kind: 'ok' | 'err' | 'info' };
let pushToast: ((t: Toast) => void) | null = null;
let toastSeq = 0;

export function toast(text: string, kind: Toast['kind'] = 'ok') {
  pushToast?.({ id: ++toastSeq, text, kind });
}

export function Toasts() {
  const [list, setList] = useState<Toast[]>([]);
  useEffect(() => {
    pushToast = (t) => {
      setList((l) => [...l, t]);
      setTimeout(() => setList((l) => l.filter((x) => x.id !== t.id)), t.kind === 'err' ? 7000 : 3500);
    };
    return () => (pushToast = null);
  }, []);
  return (
    <div class="toasts" role="status" aria-live="polite">
      {list.map((t) => (
        <div class={`toast ${t.kind}`} key={t.id}>
          <Icon name={t.kind === 'err' ? 'alert' : t.kind === 'ok' ? 'check' : 'sparkles'} size={15} />
          <span>{t.text}</span>
        </div>
      ))}
    </div>
  );
}

/* ---------- dialogs ---------- */

interface DialogSpec {
  title: string;
  body?: ComponentChildren;
  confirm: string;
  danger?: boolean;
  render?: (set: (v: unknown) => void) => ComponentChildren;
  resolve: (v: unknown) => void;
}
let openDialog: ((d: DialogSpec | null) => void) | null = null;

export function ask<T = boolean>(spec: Omit<DialogSpec, 'resolve'>): Promise<T | null> {
  return new Promise((resolve) => openDialog?.({ ...spec, resolve: resolve as (v: unknown) => void }));
}

export function DialogHost() {
  const [spec, setSpec] = useState<DialogSpec | null>(null);
  const [value, setValue] = useState<unknown>(true);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    openDialog = (d) => {
      setValue(d?.render ? undefined : true);
      setSpec(d);
    };
    return () => (openDialog = null);
  }, []);
  useEffect(() => {
    if (spec) ref.current?.showModal();
    else ref.current?.close();
  }, [spec]);
  const close = (v: unknown) => {
    spec?.resolve(v);
    setSpec(null);
  };
  return (
    <dialog ref={ref} class="dialog" onCancel={(e) => (e.preventDefault(), close(null))}>
      {spec && (
        <form
          method="dialog"
          onSubmit={(e) => {
            e.preventDefault();
            close(value);
          }}
        >
          <h3>{spec.title}</h3>
          {spec.body && <div class="dialog-body">{spec.body}</div>}
          {spec.render?.(setValue)}
          <div class="dialog-actions">
            <button type="button" class="btn" onClick={() => close(null)}>
              {tr('Cancel', 'Cancelar')}
            </button>
            <button type="submit" class={`btn ${spec.danger ? 'danger-solid' : 'primary'}`} disabled={value === undefined}>
              {spec.confirm}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}

/* ---------- menu ---------- */

export function Menu({
  label,
  icon,
  items,
}: {
  label: ComponentChildren;
  icon?: Parameters<typeof Icon>[0]['name'];
  items: { label: string; hint?: string; onClick: () => void }[];
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', off);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', off);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  return (
    <div class="menu" ref={ref}>
      <button class="btn" aria-expanded={open} onClick={() => setOpen(!open)}>
        {icon && <Icon name={icon} size={15} />}
        {label}
        <Icon name="chevronDown" size={13} />
      </button>
      {open && (
        <div class="menu-pop" role="menu">
          {items.map((it) => (
            <button
              role="menuitem"
              key={it.label}
              onClick={() => {
                setOpen(false);
                it.onClick();
              }}
            >
              <span>{it.label}</span>
              {it.hint && <span class="faint">{it.hint}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------- form rows ---------- */

export function Field({ label, hint, children, wide }: { label: string; hint?: ComponentChildren; children: ComponentChildren; wide?: boolean }) {
  return (
    <div class={`field ${wide ? 'wide' : ''}`} role="group" aria-label={label}>
      <span class="field-label">{label}</span>
      {children}
      {hint && <span class="field-hint">{hint}</span>}
    </div>
  );
}

export function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: ComponentChildren;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div class="toggle-row">
      <div>
        <div class="toggle-label">{label}</div>
        {hint && <div class="field-hint">{hint}</div>}
      </div>
      <button type="button" role="switch" aria-checked={checked} aria-label={label} class="switch" onClick={() => onChange(!checked)} />
    </div>
  );
}

export function Seg<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div class="seg" role="radiogroup">
      {options.map(([v, l]) => (
        <button type="button" role="radio" aria-checked={v === value} key={v} class={v === value ? 'on' : ''} onClick={() => onChange(v)}>
          {l}
        </button>
      ))}
    </div>
  );
}
