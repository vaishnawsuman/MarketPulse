import { useEffect, useRef, useState } from 'react';
import { dataSource } from '../data/dataSource';

const loaders = {
  account: dataSource.getAccounts,
  contact: dataSource.getContacts,
  user: dataSource.getAssignableUsers,
};

function labelFor(kind, value) {
  if (!value || typeof value !== 'object') return '';
  if (kind === 'contact') return [value.firstName, value.lastName].filter(Boolean).join(' ');
  return value.name || '';
}

export default function ReferencePicker({ kind, value, selectedValue, label, required, onChange }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedLabel, setSelectedLabel] = useState(() => labelFor(kind, selectedValue));
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const optionRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    let active = true;
    setLoading(true);
    setError('');
    const timer = window.setTimeout(() => {
      loaders[kind]({ page: 1, limit: 20, search }).then(result => {
        if (active) setItems(result.items || []);
      }).catch(reason => {
        if (active) { setItems([]); setError(reason.message || 'Could not load options.'); }
      }).finally(() => { if (active) setLoading(false); });
    }, search ? 180 : 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [kind, open, search]);

  function choose(item) {
    const id = item.id || item._id;
    const display = labelFor(kind, item);
    onChange(id);
    setSelectedLabel(display);
    setSearch('');
    setOpen(false);
  }

  return <div className="reference-picker">
    <div className="reference-input-wrap">
      <input ref={inputRef} type="text" role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls={`options-${label.replaceAll(' ', '-')}`} aria-label={label} aria-required={required || undefined} value={open ? search : selectedLabel} placeholder={required ? 'Search to select…' : 'Unassigned / none'} onFocus={() => { setSearch(''); setOpen(true); }} onChange={event => { setSelectedLabel(''); onChange(''); setSearch(event.target.value); setOpen(true); }} onKeyDown={event => {
        if (event.key === 'Escape') { setOpen(false); inputRef.current?.blur(); }
        if (event.key === 'ArrowDown' && items.length) { event.preventDefault(); optionRef.current?.focus(); }
        if (event.key === 'Enter' && open && items.length) { event.preventDefault(); choose(items[0]); }
      }} />
      {value && <button type="button" className="reference-clear" aria-label={`Clear ${label}`} onClick={() => { onChange(''); setSelectedLabel(''); setSearch(''); }}>×</button>}
    </div>
    {open && <div className="reference-options" id={`options-${label.replaceAll(' ', '-')}`} role="listbox" aria-label={`${label} options`}>
      {loading && <span className="reference-message">Searching…</span>}
      {error && <span className="reference-message reference-error">{error}</span>}
      {!loading && !error && items.map((item, index) => <button ref={index === 0 ? optionRef : undefined} type="button" role="option" aria-selected={String(value) === String(item.id || item._id)} key={item.id || item._id} onMouseDown={event => event.preventDefault()} onClick={() => choose(item)}>{labelFor(kind, item)}{kind === 'account' && item.status && <small>{item.status}</small>}</button>)}
      {!loading && !error && !items.length && <span className="reference-message">No matching records.</span>}
    </div>}
  </div>;
}
