import EcoIcon from './EcoIcon';

export default function DashboardEmptyState({
  icon = 'recycle',
  title,
  message,
}) {
  return (
    <div className="dashboard-empty-state" role="status">
      <span className="dashboard-empty-icon">
        <EcoIcon name={icon} className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <h3 className="dashboard-empty-title">{title}</h3>
        <p className="dashboard-empty-message">{message}</p>
      </div>
    </div>
  );
}
