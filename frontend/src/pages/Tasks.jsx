import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import PageHeader from '../components/PageHeader';
import Badge from '../components/Badge';
import RecordDialog from '../components/RecordDialog';
import { ErrorState, LoadingState } from '../components/RemoteState';
import { useRemoteResource } from '../hooks/useRemoteResource';
import { useAuth } from '../auth/AuthProvider';
import { dataSource } from '../data/dataSource';
import { taskFields, taskStatuses } from '../data/formDefinitions';

function dateLabel(value) {
  if (!value) return 'No due date';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Invalid date' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date);
}

export default function Tasks({ onToast }) {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [assignment, setAssignment] = useState('all');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [overdue, setOverdue] = useState(searchParams.get('overdue') === 'true');
  const [page, setPage] = useState(1);
  const [dialogRecord, setDialogRecord] = useState(null);
  const resource = useRemoteResource(dataSource.getTasks, {
    page, limit: 20, search, status, includeArchived, overdue,
      assignedToUserId: assignment === 'mine' ? user?.id : undefined,
  });
  const data = resource.value;

  async function save(payload) {
    if (dialogRecord.id) await dataSource.updateTask(dialogRecord.id, payload);
    else await dataSource.createTask(payload);
    setDialogRecord(null);
    resource.retry();
    onToast(dialogRecord.id ? 'Task updated.' : 'Task created.');
  }

  async function setStatusFor(task, nextStatus) {
    try {
      await dataSource.updateTask(task.id, { status: nextStatus });
      resource.retry();
      onToast(nextStatus === 'completed' ? 'Task completed.' : 'Task reopened.');
    } catch (error) { onToast(error.message || 'Task could not be updated.'); }
  }

  async function archive(task) {
    if (!window.confirm(`Archive “${task.title}”? The task and its relationships will be retained.`)) return;
    try { await dataSource.archiveTask(task.id); resource.retry(); onToast('Task archived.'); }
    catch (error) { onToast(error.message || 'Task could not be archived.'); }
  }

  async function restore(task) {
    try { await dataSource.restoreTask(task.id); resource.retry(); onToast('Task restored.'); }
    catch (error) { onToast(error.message || 'Task could not be restored.'); }
  }

  return <>
    <PageHeader eyebrow="TEAM FOLLOW-THROUGH" title="Tasks" description="Create, assign, and track the work that moves account conversations forward." action="Create task" onAction={() => setDialogRecord({ status: 'open', priority: 'normal' })}/>
    <div className="summary-strip"><div><span>{assignment === 'mine' ? 'My tasks' : 'Workspace tasks'}</span><strong>{data?.total ?? '—'}</strong></div><label className="archive-toggle"><input type="checkbox" checked={includeArchived} onChange={event => { setIncludeArchived(event.target.checked); setPage(1); }}/> Include archived</label></div>
    <section className="panel list-panel">
      <div className="list-toolbar business-toolbar task-toolbar"><label className="table-search"><span aria-hidden="true">⌕</span><input aria-label="Search tasks" placeholder="Search tasks…" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }}/></label><label className="filter-select">Status<select value={status} onChange={event => { setStatus(event.target.value); setPage(1); }}><option value="">All statuses</option>{taskStatuses.map(value => <option key={value} value={value}>{value.replace('_', ' ')}</option>)}</select></label><label className="filter-select">Due date<select value={overdue ? 'overdue' : 'all'} onChange={event => { const value = event.target.value === 'overdue'; setOverdue(value); setPage(1); if (value) setStatus(''); setSearchParams(value ? { overdue: 'true' } : {}); }}><option value="all">Any date</option><option value="overdue">Overdue</option></select></label><label className="filter-select">Assigned<select value={assignment} onChange={event => { setAssignment(event.target.value); setPage(1); }}><option value="all">Everyone</option><option value="mine">Assigned to me</option></select></label></div>
      {resource.status === 'loading' ? <LoadingState label="Loading tasks…"/> : resource.status === 'error' ? <ErrorState message={resource.error} onRetry={resource.retry}/> : <>
        <div className="table-wrap"><table><thead><tr><th scope="col">TASK</th><th scope="col">RELATED TO</th><th scope="col">ASSIGNEE</th><th scope="col">DUE</th><th scope="col">PRIORITY</th><th scope="col">STATUS</th><th scope="col">ACTIONS</th></tr></thead><tbody>{(data?.items || []).map(task => <tr key={task.id} className={task.status === 'completed' ? 'task-row-complete' : ''}>
          <td><div className="task-title-cell"><strong>{task.title}</strong>{task.description && <small>{task.description}</small>}</div></td>
          <td>{task.accountId?.id ? <Link className="record-link" to={`/accounts/${task.accountId.id}`}>{task.accountId.name}</Link> : task.contactId?.id ? <Link className="record-link" to={`/contacts/${task.contactId.id}`}>{task.contactId.firstName} {task.contactId.lastName}</Link> : '—'}</td>
          <td>{task.assignedToUserId?.name || 'Inactive user'}</td><td>{dateLabel(task.dueAt)}</td><td><Badge tone={task.priority}>{task.priority}</Badge></td><td><Badge tone={task.status} dot>{task.status.replace('_', ' ')}</Badge></td>
          <td><div className="table-actions">{task.archivedAt ? <button className="text-button" onClick={() => restore(task)}>Restore</button> : <><button className="text-button" onClick={() => setDialogRecord(task)}>Edit</button>{task.status === 'completed' ? <button className="text-button" onClick={() => setStatusFor(task, 'open')}>Reopen</button> : <button className="text-button" onClick={() => setStatusFor(task, 'completed')}>Complete</button>}<button className="text-button text-danger" onClick={() => archive(task)}>Archive</button></>}</div></td>
        </tr>)}</tbody></table>{!data?.items?.length && <div className="empty-state"><strong>No tasks found</strong><span>Create a task or adjust your filters.</span></div>}</div>
        <div className="table-footer"><span>Page {data?.page || 1} · {data?.total || 0} tasks</span><div className="pagination-actions"><button disabled={page <= 1} onClick={() => setPage(value => Math.max(1, value - 1))}>Previous</button><button disabled={!data || page * data.limit >= data.total} onClick={() => setPage(value => value + 1)}>Next</button></div></div>
      </>}
    </section>
    {dialogRecord && <RecordDialog title={dialogRecord.id ? 'Edit task' : 'Create task'} fields={taskFields} value={dialogRecord} submitLabel={dialogRecord.id ? 'Save task' : 'Create task'} onSubmit={save} onClose={() => setDialogRecord(null)}/>}
  </>;
}
