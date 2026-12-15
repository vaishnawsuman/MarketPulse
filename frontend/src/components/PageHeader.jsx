import Icon from './Icon';
export default function PageHeader({ eyebrow, title, description, action, onAction, actionIcon = 'plus' }) {
  return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>{action && <button className="button button-primary" onClick={onAction}><Icon name={actionIcon} size={16}/>{action}</button>}</div>;
}
