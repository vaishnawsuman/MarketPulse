const accountStatuses = ['prospect', 'qualified', 'customer', 'inactive'];
const contactStages = ['lead', 'qualified', 'customer', 'inactive'];
const taskStatuses = ['open', 'in_progress', 'completed', 'cancelled'];
const taskPriorities = ['low', 'normal', 'high'];

export const accountFields = [
  { name: 'name', label: 'Account name', required: true, maxLength: 200 },
  { name: 'website', label: 'Website', type: 'url', maxLength: 2048, optional: true },
  { name: 'industry', label: 'Industry', maxLength: 120, optional: true },
  { name: 'size', label: 'Company size', maxLength: 80, optional: true },
  { name: 'status', label: 'Lifecycle', type: 'select', required: true, options: accountStatuses.map(value => ({ value, label: value.replace('_', ' ') })) },
  { name: 'ownerUserId', label: 'Owner', type: 'user', optional: true },
  { name: 'description', label: 'Description', type: 'textarea', maxLength: 4000, wide: true, optional: true },
];

export const contactFields = [
  { name: 'accountId', label: 'Account', type: 'account', required: true },
  { name: 'firstName', label: 'First name', required: true, maxLength: 120 },
  { name: 'lastName', label: 'Last name', required: true, maxLength: 120 },
  { name: 'email', label: 'Email', type: 'email', maxLength: 254, optional: true },
  { name: 'phone', label: 'Phone', type: 'tel', maxLength: 40, optional: true },
  { name: 'jobTitle', label: 'Job title', maxLength: 160, optional: true },
  { name: 'lifecycleStage', label: 'Lifecycle', type: 'select', required: true, options: contactStages.map(value => ({ value, label: value })) },
  { name: 'ownerUserId', label: 'Owner', type: 'user', optional: true },
];

export const taskFields = [
  { name: 'title', label: 'Task title', required: true, maxLength: 240, wide: true },
  { name: 'description', label: 'Description', type: 'textarea', maxLength: 4000, wide: true, optional: true },
  { name: 'status', label: 'Status', type: 'select', required: true, options: taskStatuses.map(value => ({ value, label: value.replace('_', ' ') })) },
  { name: 'priority', label: 'Priority', type: 'select', required: true, options: taskPriorities.map(value => ({ value, label: value })) },
  { name: 'dueAt', label: 'Due date', type: 'date', optional: true },
  { name: 'assignedToUserId', label: 'Assignee', type: 'user', required: true },
  { name: 'accountId', label: 'Related account', type: 'account', optional: true },
  { name: 'contactId', label: 'Related contact', type: 'contact', optional: true },
];

export { accountStatuses, contactStages, taskStatuses, taskPriorities };
