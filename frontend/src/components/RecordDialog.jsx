import { useEffect, useRef, useState } from 'react';
import ReferencePicker from './ReferencePicker';

function initialValue(value, field) {
  if (value === undefined || value === null) return '';
  if (field.type === 'date') return String(value).slice(0, 10);
  if (typeof value === 'object') return value.id || value._id || '';
  return String(value);
}

export default function RecordDialog({ title, fields, value = {}, submitLabel = 'Save changes', onSubmit, onClose }) {
  const [form, setForm] = useState(() => Object.fromEntries(fields.map(field => [field.name, initialValue(value[field.name], field)])));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const dialogRef = useRef(null);
  const closeRef = useRef(onClose);
  const pendingRef = useRef(pending);
  closeRef.current = onClose;
  pendingRef.current = pending;

  useEffect(() => {
    const previous = document.activeElement;
    const focusable = () => [...(dialogRef.current?.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]') || [])].filter(element => !element.hidden);
    focusable()[0]?.focus();
    const handleKey = event => {
      if (event.key === 'Escape' && !pendingRef.current) { closeRef.current(); return; }
      if (event.key === 'Tab') {
        const elements = focusable();
        if (!elements.length) return;
        if (event.shiftKey && document.activeElement === elements[0]) { event.preventDefault(); elements.at(-1).focus(); }
        else if (!event.shiftKey && document.activeElement === elements.at(-1)) { event.preventDefault(); elements[0].focus(); }
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => { document.removeEventListener('keydown', handleKey); previous?.focus?.(); };
  }, []);

  async function submit(event) {
    event.preventDefault();
    if (fields.some(field => field.required && ['account', 'contact', 'user'].includes(field.type) && !form[field.name])) {
      setError('Choose a matching record from the suggestions before saving.');
      return;
    }
    setPending(true);
    setError('');
    const payload = {};
    for (const field of fields) {
      const raw = form[field.name] ?? '';
      if (field.type === 'date') payload[field.name] = raw ? new Date(`${raw}T00:00:00.000Z`).toISOString() : null;
      else if (field.optional && raw === '') payload[field.name] = null;
      else payload[field.name] = raw;
    }
    try { await onSubmit(payload); }
    catch (reason) { setError(reason.message || 'The record could not be saved.'); }
    finally { setPending(false); }
  }

  return <div className="dialog-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !pending) onClose(); }}>
    <section className="record-dialog" role="dialog" aria-modal="true" aria-labelledby="record-dialog-title" tabIndex={-1} ref={dialogRef}>
      <div className="dialog-heading"><div><p className="eyebrow">WORKSPACE RECORD</p><h2 id="record-dialog-title">{title}</h2></div><button type="button" className="icon-button dialog-close" aria-label="Close form" disabled={pending} onClick={onClose}>×</button></div>
      <form onSubmit={submit} className="record-form">
        {fields.map(field => <label className={`form-field ${field.wide ? 'form-field-wide' : ''}`} key={field.name}>
          <span>{field.label}{field.required && <b aria-hidden="true"> *</b>}</span>
          {['account', 'contact', 'user'].includes(field.type) ? <ReferencePicker kind={field.type} label={field.label} required={field.required} value={form[field.name]} selectedValue={value[field.name]} onChange={selection => setForm(current => ({ ...current, [field.name]: selection }))} />
            : field.type === 'textarea' ? <textarea name={field.name} value={form[field.name]} required={field.required} maxLength={field.maxLength} rows={3} onChange={event => setForm(current => ({ ...current, [field.name]: event.target.value }))} />
            : field.type === 'select' ? <select name={field.name} value={form[field.name]} required={field.required} onChange={event => setForm(current => ({ ...current, [field.name]: event.target.value }))}>
              {!field.required && <option value="">Unassigned / none</option>}{field.options.map(option => <option value={option.value} key={option.value}>{option.label}</option>)}
            </select>
              : <input name={field.name} type={field.type || 'text'} value={form[field.name]} required={field.required} maxLength={field.maxLength} placeholder={field.placeholder} onChange={event => setForm(current => ({ ...current, [field.name]: event.target.value }))} />}
        </label>)}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="dialog-actions"><button className="button button-secondary" type="button" disabled={pending} onClick={onClose}>Cancel</button><button className="button button-primary" type="submit" disabled={pending}>{pending ? 'Saving…' : submitLabel}</button></div>
      </form>
    </section>
  </div>;
}
