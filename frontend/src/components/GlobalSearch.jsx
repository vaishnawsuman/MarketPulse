import { useEffect, useId, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { dataSource } from '../data/dataSource';
import Icon from './Icon';

const MIN_QUERY_LENGTH = 2;
const DEBOUNCE_MS = 220;

function pathFor(result) {
  const id = encodeURIComponent(result.id);
  if (result.type === 'account') return `/accounts/${id}`;
  if (result.type === 'contact') return `/contacts/${id}`;
  return `/tasks/${id}`;
}

export default function GlobalSearch() {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);
  const listId = useId();
  const location = useLocation();
  const navigate = useNavigate();
  const normalizedQuery = query.trim();

  useEffect(() => {
    let active = true;
    if (!open || normalizedQuery.length < MIN_QUERY_LENGTH) {
      setItems([]);
      setLoading(false);
      setError('');
      return undefined;
    }

    setLoading(true);
    setError('');
    const timer = window.setTimeout(() => {
      dataSource.getSearch({ q: normalizedQuery })
        .then(result => { if (active) setItems(result.items || []); })
        .catch(reason => { if (active) { setItems([]); setError(reason.message || 'Search is temporarily unavailable.'); } })
        .finally(() => { if (active) setLoading(false); });
    }, DEBOUNCE_MS);

    return () => { active = false; window.clearTimeout(timer); };
  }, [normalizedQuery, open]);

  useEffect(() => {
    setOpen(false);
    setQuery('');
    setActiveIndex(-1);
  }, [location.pathname, location.search]);

  function selectResult(result) {
    navigate(pathFor(result));
    setOpen(false);
    setQuery('');
    setActiveIndex(-1);
  }

  function handleKeyDown(event) {
    if (event.key === 'Escape') {
      setOpen(false);
      setActiveIndex(-1);
    } else if (event.key === 'ArrowDown' && items.length) {
      event.preventDefault();
      setActiveIndex(index => (index + 1) % items.length);
    } else if (event.key === 'ArrowUp' && items.length) {
      event.preventDefault();
      setActiveIndex(index => index <= 0 ? items.length - 1 : index - 1);
    } else if (event.key === 'Enter' && activeIndex >= 0 && items[activeIndex]) {
      event.preventDefault();
      selectResult(items[activeIndex]);
    }
  }

  const showList = open && normalizedQuery.length >= MIN_QUERY_LENGTH;

  return <div className="global-search-shell" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }}>
    <div className="global-search">
      <Icon name="search" size={15}/>
      <input
        type="search"
        aria-label="Search accounts, contacts, and tasks"
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={showList && !loading && !error && items.length ? listId : undefined}
        aria-activedescendant={activeIndex >= 0 ? `${listId}-option-${activeIndex}` : undefined}
        placeholder="Search records…"
        value={query}
        onFocus={() => setOpen(true)}
        onChange={event => { setQuery(event.target.value); setOpen(true); setActiveIndex(-1); }}
        onKeyDown={handleKeyDown}
      />
      {query && <button type="button" className="global-search-clear" aria-label="Clear search" onClick={() => { setQuery(''); setActiveIndex(-1); }}>×</button>}
    </div>
    {open && <div className="global-search-popover">
      {normalizedQuery.length < MIN_QUERY_LENGTH ? <p className="global-search-message">Enter at least 2 characters to search.</p>
        : loading ? <p className="global-search-message" role="status">Searching records…</p>
          : error ? <p className="global-search-message global-search-error" role="alert">{error}</p>
            : items.length ? <div id={listId} role="listbox" aria-label="Search results">{items.map((item, index) => <Link
              id={`${listId}-option-${index}`}
              role="option"
              aria-selected={activeIndex === index}
              className={`global-search-result ${activeIndex === index ? 'global-search-result-active' : ''}`}
              key={`${item.type}-${item.id}`}
              to={pathFor(item)}
              onMouseDown={event => event.preventDefault()}
              onClick={() => { setOpen(false); setQuery(''); }}
            ><span className={`global-search-type global-search-type-${item.type}`}>{item.type === 'account' ? 'A' : item.type === 'contact' ? 'C' : 'T'}</span><span className="global-search-copy"><strong>{item.title}</strong><small>{item.subtitle || item.type}</small></span><span className="global-search-kind">{item.type}</span></Link>)}</div>
              : <p className="global-search-message">No matching active records.</p>}
    </div>}
  </div>;
}
