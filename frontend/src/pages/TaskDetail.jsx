import { useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import PageHeader from '../components/PageHeader';
import Badge from '../components/Badge';
import { ErrorState, LoadingState } from '../components/RemoteState';
import { useRemoteResource } from '../hooks/useRemoteResource';
import { dataSource } from '../data/dataSource';

function dateLabel(value) {
  if (!value) return 'No due date';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Date unavailable' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date);
}

export default function TaskDetail() {
  const { id } = useParams();
  const loader = useCallback(() => dataSource.getTask(id), [id]);
  const resource = useRemoteResource(loader);
  if (resource.status === 'loading') return <LoadingState label="Loading task…"/>;
  if (resource.status === 'error') return <ErrorState message={resource.error} onRetry={resource.retry}/>;
  const task = resource.value;
  return <>
    <div className="detail-back"><Link to="/tasks">← All tasks</Link></div>
    <PageHeader eyebrow="TASK DETAILS" title={task.title} description={task.description || 'Task record'} />
    {task.archivedAt && <div className="notice-banner" role="status"><strong>Archived task</strong><span>This task is hidden from the default task list.</span></div>}
    <section className="panel detail-card task-detail-card">
      <div className="panel-heading"><div><h2>Task summary</h2><p>Assignment and follow-through details</p></div><Badge tone={task.status} dot>{task.status.replace('_', ' ')}</Badge></div>
      <dl className="detail-grid">
        <div><dt>Priority</dt><dd><Badge tone={task.priority}>{task.priority}</Badge></dd></div>
        <div><dt>Due date</dt><dd>{dateLabel(task.dueAt)}</dd></div>
        <div><dt>Assignee</dt><dd>{task.assignedToUserId?.name || 'Inactive user'}</dd></div>
        <div><dt>Created by</dt><dd>{task.createdByUserId?.name || 'Unavailable'}</dd></div>
        <div><dt>Related account</dt><dd>{task.accountId?.id ? <Link className="record-link" to={`/accounts/${task.accountId.id}`}>{task.accountId.name}</Link> : 'None'}</dd></div>
        <div><dt>Related contact</dt><dd>{task.contactId?.id ? <Link className="record-link" to={`/contacts/${task.contactId.id}`}>{task.contactId.firstName} {task.contactId.lastName}</Link> : 'None'}</dd></div>
        <div><dt>Created</dt><dd>{dateLabel(task.createdAt)}</dd></div>
        {task.completedAt && <div><dt>Completed</dt><dd>{dateLabel(task.completedAt)}</dd></div>}
        <div className="detail-grid-wide"><dt>Description</dt><dd>{task.description || 'No description provided.'}</dd></div>
      </dl>
    </section>
  </>;
}
