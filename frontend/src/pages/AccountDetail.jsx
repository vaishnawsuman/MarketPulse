import { useCallback, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import PageHeader from '../components/PageHeader';
import Badge from '../components/Badge';
import RecordDialog from '../components/RecordDialog';
import ActivityTimeline from '../components/ActivityTimeline';
import { ErrorState, LoadingState } from '../components/RemoteState';
import { useRemoteResource } from '../hooks/useRemoteResource';
import { dataSource } from '../data/dataSource';
import { accountFields } from '../data/formDefinitions';
import AccountBrief from '../components/AccountBrief';

export default function AccountDetail({ onToast }) {
  const { id } = useParams();
  const [editing, setEditing] = useState(false);
  const loader = useCallback(async () => {
    const [account, contacts, tasks] = await Promise.all([
      dataSource.getAccount(id), dataSource.getContacts({ accountId: id, page: 1, limit: 20 }), dataSource.getTasks({ accountId: id, page: 1, limit: 10 }),
    ]);
    return { account, contacts, tasks };
  }, [id]);
  const resource = useRemoteResource(loader);

  async function save(payload) {
    await dataSource.updateAccount(id, payload);
    setEditing(false);
    resource.retry();
    onToast('Account updated.');
  }

  async function archive() {
    if (!window.confirm(`Archive ${resource.value.account.name}? Existing records and relationships will be retained.`)) return;
    try { await dataSource.archiveAccount(id); resource.retry(); onToast('Account archived.'); }
    catch (error) { onToast(error.message || 'Account could not be archived.'); }
  }

  async function restore() {
    try { await dataSource.restoreAccount(id); resource.retry(); onToast('Account restored.'); }
    catch (error) { onToast(error.message || 'Account could not be restored.'); }
  }

  if (resource.status === 'loading') return <LoadingState label="Loading account…"/>;
  if (resource.status === 'error') return <ErrorState message={resource.error} onRetry={resource.retry}/>;
  const { account, contacts, tasks } = resource.value;
  return <>
    <div className="detail-back"><Link to="/accounts">← All accounts</Link></div>
    <PageHeader eyebrow="ACCOUNT DETAILS" title={account.name} description={account.website || 'No website provided'} action={account.archivedAt ? 'Restore account' : 'Edit account'} actionIcon={account.archivedAt ? 'check' : 'edit'} onAction={account.archivedAt ? restore : () => setEditing(true)}/>
    {account.archivedAt && <div className="notice-banner" role="status"><strong>Archived account</strong><span>It is hidden from default lists and cannot be used for new relationships.</span></div>}
    <div className="detail-layout">
      <div className="detail-main">
        <section className="panel detail-card"><div className="panel-heading"><div><h2>Account profile</h2><p>Company information and current lifecycle</p></div><Badge tone={account.status} dot>{account.status}</Badge></div><dl className="detail-grid">
          <div><dt>Industry</dt><dd>{account.industry || 'Not provided'}</dd></div><div><dt>Company size</dt><dd>{account.size || 'Not provided'}</dd></div><div><dt>Owner</dt><dd>{account.ownerUserId?.name || 'Unassigned'}</dd></div><div><dt>Website</dt><dd>{account.website || 'Not provided'}</dd></div><div className="detail-grid-wide"><dt>Description</dt><dd>{account.description || 'No description provided.'}</dd></div>
        </dl>{!account.archivedAt && <button className="text-button text-danger" onClick={archive}>Archive account</button>}</section>
        {!account.archivedAt && <AccountBrief account={account}/>}
        <section className="panel detail-card"><div className="panel-heading"><div><h2>Contacts</h2><p>People associated with this account</p></div><Link className="button button-secondary" to="/contacts">Manage contacts</Link></div>
          {contacts.items.length ? <ul className="related-list">{contacts.items.map(contact => <li key={contact.id}><span className="account-initial account-initial-blue">{contact.firstName.slice(0, 1).toUpperCase()}</span><span><Link className="record-link" to={`/contacts/${contact.id}`}><b>{contact.firstName} {contact.lastName}</b></Link><small>{contact.jobTitle || contact.email || 'Contact'}</small></span><Badge tone={contact.lifecycleStage}>{contact.lifecycleStage}</Badge></li>)}</ul> : <div className="empty-state"><strong>No contacts yet</strong><span>Add contacts from the Contacts page.</span></div>}
        </section>
        <section className="panel detail-card"><div className="panel-heading"><div><h2>Related tasks</h2><p>Follow-up work connected to this account</p></div><Link className="text-link" to="/tasks">View tasks</Link></div>
          {tasks.items.length ? <ul className="related-list">{tasks.items.map(task => <li key={task.id}><span className="task-status-mark" aria-hidden="true"/ ><span><b>{task.title}</b><small>{task.assignedToUserId?.name || 'Unassigned'} · {task.dueAt ? new Date(task.dueAt).toLocaleDateString() : 'No due date'}</small></span><Badge tone={task.status}>{task.status.replace('_', ' ')}</Badge></li>)}</ul> : <div className="empty-state"><strong>No related tasks</strong><span>Tasks linked to this account will appear here.</span></div>}
        </section>
      </div>
      <div className="detail-side"><ActivityTimeline accountId={id} onToast={onToast}/></div>
    </div>
    {editing && <RecordDialog title="Edit account" fields={accountFields} value={account} submitLabel="Save account" onSubmit={save} onClose={() => setEditing(false)}/>}
  </>;
}
