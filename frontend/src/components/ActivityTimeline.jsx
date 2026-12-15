import { useCallback, useState } from 'react';
import { useRemoteResource } from '../hooks/useRemoteResource';
import { dataSource } from '../data/dataSource';
import PageHeader from './PageHeader';
import RecordDialog from './RecordDialog';
import { ErrorState, LoadingState } from './RemoteState';

const activityFields = [
  { name: 'eventType', label: 'Activity type', type: 'select', required: true, options: [
    { value: 'note', label: 'Note' }, { value: 'call', label: 'Call logged' }, { value: 'email', label: 'Email logged' }, { value: 'meeting', label: 'Meeting' },
  ] },
  { name: 'summary', label: 'Summary', required: true, maxLength: 240, wide: true, placeholder: 'What happened?' },
  { name: 'details', label: 'Details', type: 'textarea', maxLength: 4000, wide: true, optional: true },
];

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Time unavailable' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export default function ActivityTimeline({ accountId, contactId, onToast, compact = false }) {
  const [dialog, setDialog] = useState(false);
  const params = { page: 1, limit: 30 };
  const loader = useCallback(query => accountId
    ? dataSource.getAccountActivity(accountId, query)
    : contactId ? dataSource.getContactActivity(contactId, query) : dataSource.getActivity(query), [accountId, contactId]);
  const listResource = useRemoteResource(loader, params);

  async function submit(payload) {
    const result = accountId
      ? await dataSource.createAccountActivity(accountId, payload)
      : await dataSource.createContactActivity(contactId, payload);
    setDialog(false);
    listResource.retry();
    onToast('Activity logged successfully.');
    return result;
  }

  if (listResource.status === 'loading') return <section className="panel activity-feed-panel"><LoadingState label="Loading activity…"/></section>;
  if (listResource.status === 'error') return <section className="panel activity-feed-panel"><ErrorState message={listResource.error} onRetry={listResource.retry}/></section>;
  const items = listResource.value?.items || [];
  return <section className={`panel activity-feed-panel ${compact ? 'activity-feed-compact' : ''}`}>
    <div className="panel-heading activity-feed-heading"><div><h2>{accountId || contactId ? 'Activity timeline' : 'Recent activity'}</h2><p>Manually logged notes, calls, emails, and meetings</p></div>{(accountId || contactId) && <button className="button button-primary" type="button" onClick={() => setDialog(true)}>Log activity</button>}</div>
    {items.length ? <ol className="activity-feed">{items.map((item, index) => <li className="activity-feed-row" key={item.id || item._id || index}>
      <span className={`activity-type-mark activity-type-${item.eventType}`} aria-hidden="true">{item.eventType === 'call' ? 'C' : item.eventType === 'email' ? 'E' : item.eventType === 'meeting' ? 'M' : item.eventType === 'note' ? 'N' : '•'}</span>
      <div className="activity-feed-copy"><strong>{item.summary || item.eventType?.replaceAll('_', ' ')}</strong><p>{item.details || item.metadata?.description || ''}</p><small>{item.contactId?.firstName ? `${item.contactId.firstName} ${item.contactId.lastName} · ` : ''}{item.createdByUserId?.name || 'Recorded activity'}</small></div>
      <time dateTime={item.occurredAt}>{formatDate(item.occurredAt)}</time>
    </li>)}</ol> : <div className="empty-state"><strong>No activity yet</strong><span>Manually logged notes, calls, emails, and meetings will appear here.</span></div>}
    {dialog && <RecordDialog title="Log activity" fields={activityFields} submitLabel="Save activity" onSubmit={submit} onClose={() => setDialog(false)}/>}
  </section>;
}
