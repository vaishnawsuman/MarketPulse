import PageHeader from '../components/PageHeader';
import ActivityTimeline from '../components/ActivityTimeline';

export default function Activity() {
  return <>
    <PageHeader eyebrow="CUSTOMER HISTORY" title="Activity" description="Review manually logged notes, calls, emails, and meetings across your workspace."/>
    <ActivityTimeline compact/>
  </>;
}
