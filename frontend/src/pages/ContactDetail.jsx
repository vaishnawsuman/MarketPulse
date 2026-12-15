import { useCallback, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import PageHeader from '../components/PageHeader';
import Badge from '../components/Badge';
import RecordDialog from '../components/RecordDialog';
import ActivityTimeline from '../components/ActivityTimeline';
import { ErrorState, LoadingState } from '../components/RemoteState';
import { useRemoteResource } from '../hooks/useRemoteResource';
import { dataSource } from '../data/dataSource';
import { contactFields } from '../data/formDefinitions';

export default function ContactDetail({ onToast }) {
  const { id } = useParams();
  const [editing, setEditing] = useState(false);
  const loader = useCallback(() => dataSource.getContact(id), [id]);
  const resource = useRemoteResource(loader);

  async function save(payload) {
    await dataSource.updateContact(id, payload);
    setEditing(false);
    resource.retry();
    onToast('Contact updated.');
  }

  async function archive(contact) {
    if (!window.confirm(`Archive ${contact.firstName} ${contact.lastName}? Existing activity will be retained.`)) return;
    try { await dataSource.archiveContact(id); resource.retry(); onToast('Contact archived.'); }
    catch (error) { onToast(error.message || 'Contact could not be archived.'); }
  }

  async function restore() {
    try { await dataSource.restoreContact(id); resource.retry(); onToast('Contact restored.'); }
    catch (error) { onToast(error.message || 'Contact could not be restored.'); }
  }

  if (resource.status === 'loading') return <LoadingState label="Loading contact…"/>;
  if (resource.status === 'error') return <ErrorState message={resource.error} onRetry={resource.retry}/>;
  const contact = resource.value;
  return <>
    <div className="detail-back"><Link to="/contacts">← All contacts</Link></div>
    <PageHeader eyebrow="CONTACT DETAILS" title={`${contact.firstName} ${contact.lastName}`} description={contact.jobTitle || 'Contact record'} action={contact.archivedAt ? 'Restore contact' : 'Edit contact'} actionIcon={contact.archivedAt ? 'check' : 'edit'} onAction={contact.archivedAt ? restore : () => setEditing(true)}/>
    {contact.archivedAt && <div className="notice-banner" role="status"><strong>Archived contact</strong><span>It is hidden from default lists and cannot be used for new relationships.</span></div>}
    <div className="detail-layout">
      <div className="detail-main">
        <section className="panel detail-card"><div className="panel-heading"><div><h2>Contact profile</h2><p>Person and account relationship</p></div><Badge tone={contact.lifecycleStage} dot>{contact.lifecycleStage}</Badge></div><dl className="detail-grid">
          <div><dt>Account</dt><dd>{contact.accountId?.name ? <Link to={`/accounts/${contact.accountId.id}`} className="record-link">{contact.accountId.name}</Link> : 'Account unavailable'}</dd></div><div><dt>Owner</dt><dd>{contact.ownerUserId?.name || 'Unassigned'}</dd></div><div><dt>Email</dt><dd>{contact.email ? <a href={`mailto:${contact.email}`}>{contact.email}</a> : 'Not provided'}</dd></div><div><dt>Phone</dt><dd>{contact.phone ? <a href={`tel:${contact.phone}`}>{contact.phone}</a> : 'Not provided'}</dd></div>
        </dl>{!contact.archivedAt && <button className="text-button text-danger" onClick={() => archive(contact)}>Archive contact</button>}</section>
      </div>
      <div className="detail-side"><ActivityTimeline contactId={id} onToast={onToast}/></div>
    </div>
    {editing && <RecordDialog title="Edit contact" fields={contactFields} value={contact} submitLabel="Save contact" onSubmit={save} onClose={() => setEditing(false)}/>}
  </>;
}
