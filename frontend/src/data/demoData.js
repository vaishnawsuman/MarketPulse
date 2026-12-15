// Intentionally local, fictional sample data. Nothing in this module persists.
export const accounts = [
  { id: 'a1', name: 'Vercel', domain: 'vercel.com', industry: 'Developer tools', location: 'San Francisco, CA', employees: '501–1,000', score: 92, tier: 'High', status: 'Customer', initials: 'V', color: 'violet', people: 3, touched: '12 min ago' },
  { id: 'a2', name: 'Linear', domain: 'linear.app', industry: 'Software', location: 'New York, NY', employees: '51–200', score: 84, tier: 'High', status: 'Qualified', initials: 'L', color: 'ink', people: 2, touched: '1 hour ago' },
  { id: 'a3', name: 'Ramp', domain: 'ramp.com', industry: 'Financial services', location: 'New York, NY', employees: '1,001–5,000', score: 77, tier: 'High', status: 'Prospect', initials: 'R', color: 'green', people: 4, touched: '3 hours ago' },
  { id: 'a4', name: 'Figma', domain: 'figma.com', industry: 'Design software', location: 'San Francisco, CA', employees: '1,001–5,000', score: 64, tier: 'Medium', status: 'Qualified', initials: 'F', color: 'orange', people: 2, touched: 'Yesterday' },
  { id: 'a5', name: 'Notion', domain: 'notion.so', industry: 'Productivity', location: 'San Francisco, CA', employees: '501–1,000', score: 53, tier: 'Medium', status: 'Prospect', initials: 'N', color: 'ink', people: 1, touched: 'Yesterday' },
  { id: 'a6', name: 'Webflow', domain: 'webflow.com', industry: 'Software', location: 'San Francisco, CA', employees: '501–1,000', score: 38, tier: 'Low', status: 'Prospect', initials: 'W', color: 'blue', people: 2, touched: '2 days ago' },
  { id: 'a7', name: 'Loom', domain: 'loom.com', industry: 'Communication', location: 'San Francisco, CA', employees: '201–500', score: 31, tier: 'Low', status: 'Inactive', initials: 'L', color: 'purple', people: 1, touched: '4 days ago' },
];

export const contacts = [
  { name: 'Olivia Rhye', title: 'VP of Marketing', account: 'Vercel', email: 'olivia@vercel.com', stage: 'Qualified', initials: 'OR', color: 'pink' },
  { name: 'Phoenix Baker', title: 'Head of Growth', account: 'Linear', email: 'phoenix@linear.app', stage: 'Lead', initials: 'PB', color: 'blue' },
  { name: 'Lana Steiner', title: 'Director, Demand Gen', account: 'Ramp', email: 'lana@ramp.com', stage: 'Qualified', initials: 'LS', color: 'orange' },
  { name: 'Demi Wilkinson', title: 'Marketing Operations', account: 'Figma', email: 'demi@figma.com', stage: 'Lead', initials: 'DW', color: 'green' },
  { name: 'Candice Wu', title: 'VP of Sales', account: 'Notion', email: 'candice@notion.so', stage: 'Customer', initials: 'CW', color: 'purple' },
  { name: 'Natali Craig', title: 'Growth Manager', account: 'Webflow', email: 'natali@webflow.com', stage: 'Lead', initials: 'NC', color: 'pink' },
];

export const activities = [
  { type: 'pricing_page_visit', account: 'Vercel', person: 'Olivia Rhye', when: '12 min ago', icon: '↗', tone: 'purple' },
  { type: 'brochure_download', account: 'Ramp', person: 'Lana Steiner', when: '38 min ago', icon: '↓', tone: 'blue' },
  { type: 'contact_form_submission', account: 'Linear', person: 'Phoenix Baker', when: '1 hour ago', icon: '✉', tone: 'green' },
  { type: 'product_page_visit', account: 'Figma', person: 'Demi Wilkinson', when: '2 hours ago', icon: '◉', tone: 'orange' },
  { type: 'pricing_page_visit', account: 'Notion', person: 'Candice Wu', when: '3 hours ago', icon: '↗', tone: 'purple' },
];

export const tasks = [
  { title: 'Send enterprise pricing overview', account: 'Vercel', due: 'Today, 2:30 PM', priority: 'High', initials: 'OR' },
  { title: 'Follow up on product walkthrough', account: 'Linear', due: 'Today, 4:00 PM', priority: 'Normal', initials: 'PB' },
  { title: 'Share customer success case study', account: 'Ramp', due: 'Tomorrow', priority: 'Normal', initials: 'LS' },
  { title: 'Reconnect after conference', account: 'Figma', due: 'Fri, Oct 25', priority: 'Low', initials: 'DW' },
];
