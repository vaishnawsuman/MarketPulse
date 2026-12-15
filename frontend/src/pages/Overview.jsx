import { Link } from 'react-router-dom';
import PageHeader from '../components/PageHeader';
import Icon from '../components/Icon';
import ActivityTimeline from '../components/ActivityTimeline';
import { ErrorState, LoadingState } from '../components/RemoteState';
import { useRemoteResource } from '../hooks/useRemoteResource';
import { dataSource } from '../data/dataSource';

const metrics = [
  { key: 'accountCount', label: 'Active accounts', icon: 'building', tone: 'purple', to: '/accounts' },
  { key: 'contactCount', label: 'Active contacts', icon: 'users', tone: 'blue', to: '/contacts' },
  { key: 'openTaskCount', label: 'Open tasks', icon: 'check', tone: 'green', to: '/tasks' },
  { key: 'overdueTaskCount', label: 'Overdue tasks', icon: 'clock', tone: 'amber', to: '/tasks?overdue=true' },
];

export default function Overview() {
  const resource = useRemoteResource(dataSource.getOverview);
  return <>
    <PageHeader eyebrow="WORKSPACE SUMMARY" title="Overview" description="A current view of the records and follow-up work in your workspace."/>
    {resource.status === 'loading' ? <LoadingState label="Loading workspace summary…"/> : resource.status === 'error' ? <ErrorState message={resource.error} onRetry={resource.retry}/> : <div className="metric-grid operational-metrics">
      {metrics.map(metric => <Link className="metric-card operational-metric" to={metric.to} key={metric.key}><div className="metric-head"><span>{metric.label}</span><span className={`metric-icon ${metric.tone}-bg`}><Icon name={metric.icon} size={17}/></span></div><div className="metric-value">{resource.value[metric.key]}</div><span className="metric-link">View records <Icon name="arrow" size={13}/></span></Link>)}
    </div>}
    <div className="overview-lower"><ActivityTimeline compact/><section className="panel overview-shortcuts"><div className="panel-heading"><div><h2>Workspace actions</h2><p>Open a record area to continue your work</p></div></div><Link to="/accounts" className="shortcut-link"><span className="metric-icon purple-bg"><Icon name="building" size={17}/></span><span><b>Manage accounts</b><small>Company profiles and lifecycle</small></span><Icon name="arrow" size={15}/></Link><Link to="/contacts" className="shortcut-link"><span className="metric-icon blue-bg"><Icon name="users" size={17}/></span><span><b>Manage contacts</b><small>People and account relationships</small></span><Icon name="arrow" size={15}/></Link><Link to="/tasks" className="shortcut-link"><span className="metric-icon green-bg"><Icon name="check" size={17}/></span><span><b>Manage tasks</b><small>Assignment and follow-through</small></span><Icon name="arrow" size={15}/></Link></section></div>
    <p className="data-note">Counts reflect persisted, non-archived records. Overdue tasks are open or in progress and have a due date before the current time.</p>
  </>;
}
