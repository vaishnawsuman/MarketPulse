import { useState } from 'react';
import { Link } from 'react-router-dom';
import PageHeader from '../components/PageHeader';
import DataTable from '../components/DataTable';
import Badge from '../components/Badge';
import RecordDialog from '../components/RecordDialog';
import { ErrorState, LoadingState } from '../components/RemoteState';
import { useRemoteResource } from '../hooks/useRemoteResource';
import { dataSource } from '../data/dataSource';
import { contactFields, contactStages } from '../data/formDefinitions';


function duplicateMessage(duplicates) {
  return duplicates?.length ? `Saved. Possible matching contact${duplicates.length > 1 ? 's' : ''}: ${duplicates.map(item => `${item.firstName} ${item.lastName}`).join(', ')}.` : 'Contact saved.';
}

export default function Contacts({ onToast }) {
  const [search, setSearch] = useState('');
  const [lifecycleStage, setLifecycleStage] = useState('');
  const [accountId, setAccountId] = useState('');
  const [page, setPage] = useState(1);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [dialogRecord, setDialogRecord] = useState(null);
  const resource = useRemoteResource(dataSource.getContacts, { page, limit: 20, search, lifecycleStage, accountId, includeArchived });

  async function save(payload) {
    const result = dialogRecord.id
      ? await dataSource.updateContact(dialogRecord.id, payload)
      : await dataSource.createContact(payload);
    setDialogRecord(null);
    resource.retry();
    onToast(duplicateMessage(result.possibleDuplicates));
  }

  async function archive(row) {
    if (!window.confirm(`Archive ${row.firstName} ${row.lastName}? Existing activity and relationships will be retained.`)) return;
    try { await dataSource.archiveContact(row.id); resource.retry(); onToast('Contact archived.'); }
    catch (error) { onToast(error.message || 'Contact could not be archived.'); }
  }

  async function restore(row) {
    try { await dataSource.restoreContact(row.id); resource.retry(); onToast('Contact restored.'); }
    catch (error) { onToast(error.message || 'Contact could not be restored.'); }
  }

  const data = resource.value;
  const columns = [
    { key: 'name', label: 'CONTACT', render: row => <div className="account-cell"><div className="account-initial account-initial-blue">{row.firstName?.slice(0, 1)?.toUpperCase()}</div><div><Link to={`/contacts/${row.id}`} className="record-link"><b>{row.firstName} {row.lastName}</b></Link><small>{row.jobTitle || 'No title provided'}</small></div></div> },
    { key: 'accountId', label: 'ACCOUNT', render: row => row.accountId?.name ? <Link className="record-link" to={`/accounts/${row.accountId.id}`}>{row.accountId.name}</Link> : '—' },
    { key: 'email', label: 'EMAIL', render: row => row.email || '—' },
    { key: 'lifecycleStage', label: 'LIFECYCLE', render: row => <Badge tone={row.lifecycleStage} dot>{row.lifecycleStage}</Badge> },
    { key: 'ownerUserId', label: 'OWNER', render: row => row.ownerUserId?.name || 'Unassigned' },
    { key: 'actions', label: 'ACTIONS', render: row => <div className="table-actions">{row.archivedAt ? <button className="text-button" onClick={() => restore(row)}>Restore</button> : <><button className="text-button" onClick={() => setDialogRecord(row)}>Edit</button><button className="text-button text-danger" onClick={() => archive(row)}>Archive</button></>}</div> },
  ];

  return <>
    <PageHeader eyebrow="RELATIONSHIP MANAGEMENT" title="Contacts" description="Manage people, including leads, across your customer accounts." action="Add contact" onAction={() => setDialogRecord({})}/>
    <div className="summary-strip"><div><span>{includeArchived ? 'Contacts including archived' : 'Active contacts'}</span><strong>{data?.total ?? '—'}</strong></div><label className="filter-select">Lifecycle<select value={lifecycleStage} onChange={event => { setLifecycleStage(event.target.value); setPage(1); }}><option value="">All stages</option>{contactStages.map(stage => <option value={stage} key={stage}>{stage}</option>)}</select></label><label className="archive-toggle"><input type="checkbox" checked={includeArchived} onChange={event => { setIncludeArchived(event.target.checked); setPage(1); }}/> Include archived</label></div>
    <section className="panel list-panel">
      <div className="list-toolbar business-toolbar"><label className="table-search"><span aria-hidden="true">⌕</span><input aria-label="Search contacts" placeholder="Search contacts…" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }}/></label><label className="reference-filter"><span>Account</span><ReferenceFilter type="account" value={accountId} onChange={value => { setAccountId(value); setPage(1); }}/></label></div>
      {resource.status === 'loading' ? <LoadingState label="Loading contacts…"/> : resource.status === 'error' ? <ErrorState message={resource.error} onRetry={resource.retry}/> : <>
        <DataTable columns={columns} rows={data?.items || []} empty="No contacts match these filters. Create a contact or change your search."/>
        <div className="table-footer"><span>Page {data?.page || 1} · {data?.total || 0} contacts</span><div className="pagination-actions"><button disabled={page <= 1} onClick={() => setPage(value => Math.max(1, value - 1))}>Previous</button><button disabled={!data || page * data.limit >= data.total} onClick={() => setPage(value => value + 1)}>Next</button></div></div>
      </>}
    </section>
    {dialogRecord && <RecordDialog title={dialogRecord.id ? 'Edit contact' : 'Create contact'} fields={contactFields} value={dialogRecord} submitLabel={dialogRecord.id ? 'Save contact' : 'Create contact'} onSubmit={save} onClose={() => setDialogRecord(null)}/>}
  </>;
}

function ReferenceFilter({ type, value, onChange }) {
  const [label, setLabel] = useState('');
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState([]);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const api = type === 'account' ? dataSource.getAccounts : dataSource.getContacts;
  async function load(term) {
    try { const result = await api({ page: 1, limit: 20, search: term }); setOptions(result.items); setError(''); }
    catch (reason) { setOptions([]); setError(reason.message); }
  }
  return <div className="compact-picker"><input aria-label="Filter by account" placeholder={label || 'All accounts'} value={open ? search : label} onFocus={() => { setOpen(true); setSearch(''); load(''); }} onChange={event => { setOpen(true); setSearch(event.target.value); load(event.target.value); }}/>{value && <button type="button" className="reference-clear" aria-label="Clear account filter" onClick={() => { onChange(''); setLabel(''); setSearch(''); }}>×</button>}{open && <div className="reference-options" role="listbox" aria-label="Account filter options">{error && <span className="reference-message">{error}</span>}<button type="button" role="option" onMouseDown={event => event.preventDefault()} onClick={() => { onChange(''); setLabel(''); setOpen(false); }}>All accounts</button>{options.map(option => <button type="button" role="option" key={option.id} onMouseDown={event => event.preventDefault()} onClick={() => { onChange(option.id); setLabel(option.name); setOpen(false); }}>{option.name}</button>)}</div>}</div>;
}
