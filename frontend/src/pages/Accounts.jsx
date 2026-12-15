import { useState } from 'react';
import { Link } from 'react-router-dom';
import PageHeader from '../components/PageHeader';
import DataTable from '../components/DataTable';
import Badge from '../components/Badge';
import RecordDialog from '../components/RecordDialog';
import { ErrorState, LoadingState } from '../components/RemoteState';
import { useRemoteResource } from '../hooks/useRemoteResource';
import { dataSource } from '../data/dataSource';
import { accountFields, accountStatuses } from '../data/formDefinitions';

function duplicateMessage(duplicates) {
  return duplicates?.length ? `Saved. Possible matching account${duplicates.length > 1 ? 's' : ''}: ${duplicates.map(item => item.name).join(', ')}.` : 'Account saved.';
}

export default function Accounts({ onToast }) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [dialogRecord, setDialogRecord] = useState(null);
  const resource = useRemoteResource(dataSource.getAccounts, { page, limit: 20, search, status, includeArchived });

  async function save(payload) {
    const result = dialogRecord
      ? await dataSource.updateAccount(dialogRecord.id, payload)
      : await dataSource.createAccount(payload);
    setDialogRecord(null);
    resource.retry();
    onToast(duplicateMessage(result.possibleDuplicates));
  }

  async function archive(row) {
    if (!window.confirm(`Archive ${row.name}? Existing relationships and activity will be retained.`)) return;
    try { await dataSource.archiveAccount(row.id); resource.retry(); onToast('Account archived.'); }
    catch (error) { onToast(error.message || 'Account could not be archived.'); }
  }

  async function restore(row) {
    try { await dataSource.restoreAccount(row.id); resource.retry(); onToast('Account restored.'); }
    catch (error) { onToast(error.message || 'Account could not be restored.'); }
  }

  const data = resource.value;
  const columns = [
    { key: 'name', label: 'ACCOUNT', render: row => <div className="account-cell"><div className="account-initial">{row.name?.slice(0, 1)?.toUpperCase()}</div><div><Link to={`/accounts/${row.id}`} className="record-link"><b>{row.name}</b></Link><small>{row.website || 'No website provided'}</small></div></div> },
    { key: 'industry', label: 'INDUSTRY', render: row => row.industry || '—' },
    { key: 'size', label: 'COMPANY SIZE', render: row => row.size || '—' },
    { key: 'status', label: 'LIFECYCLE', render: row => <Badge tone={row.status} dot>{row.status}</Badge> },
    { key: 'ownerUserId', label: 'OWNER', render: row => row.ownerUserId?.name || 'Unassigned' },
    { key: 'actions', label: 'ACTIONS', render: row => <div className="table-actions">{row.archivedAt ? <button className="text-button" onClick={() => restore(row)}>Restore</button> : <><button className="text-button" onClick={() => setDialogRecord(row)}>Edit</button><button className="text-button text-danger" onClick={() => archive(row)}>Archive</button></>}</div> },
  ];

  return <>
    <PageHeader eyebrow="REVENUE INTELLIGENCE" title="Accounts" description="Manage the companies in your workspace and their lifecycle." action="Add account" onAction={() => setDialogRecord({})}/>
    <div className="summary-strip"><div><span>{includeArchived ? 'Accounts including archived' : 'Active accounts'}</span><strong>{data?.total ?? '—'}</strong></div><div><span>Available lifecycles</span><strong>{accountStatuses.length}</strong></div><label className="archive-toggle"><input type="checkbox" checked={includeArchived} onChange={event => { setIncludeArchived(event.target.checked); setPage(1); }}/> Include archived</label></div>
    <section className="panel list-panel">
      <div className="list-toolbar business-toolbar"><label className="table-search"><span aria-hidden="true">⌕</span><input aria-label="Search accounts" placeholder="Search accounts…" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }}/></label><label className="filter-select">Lifecycle<select value={status} onChange={event => { setStatus(event.target.value); setPage(1); }}><option value="">All statuses</option>{accountStatuses.map(value => <option value={value} key={value}>{value}</option>)}</select></label></div>
      {resource.status === 'loading' ? <LoadingState label="Loading accounts…"/> : resource.status === 'error' ? <ErrorState message={resource.error} onRetry={resource.retry}/> : <>
        <DataTable columns={columns} rows={data?.items || []} empty="No accounts match these filters. Create an account or change your search."/>
        <div className="table-footer"><span>Page {data?.page || 1} · {data?.total || 0} accounts</span><div className="pagination-actions"><button disabled={page <= 1} onClick={() => setPage(value => Math.max(1, value - 1))}>Previous</button><button disabled={!data || page * data.limit >= data.total} onClick={() => setPage(value => value + 1)}>Next</button></div></div>
      </>}
    </section>
    {dialogRecord && <RecordDialog title={dialogRecord.id ? 'Edit account' : 'Create account'} fields={accountFields} value={dialogRecord} submitLabel={dialogRecord.id ? 'Save account' : 'Create account'} onSubmit={save} onClose={() => setDialogRecord(null)}/>}
  </>;
}
