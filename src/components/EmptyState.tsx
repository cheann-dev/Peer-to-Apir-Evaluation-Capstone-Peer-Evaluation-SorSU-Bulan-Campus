import type { ReactNode } from 'react';

interface Props {
  icon?: ReactNode;
  children: ReactNode;
}

export default function EmptyState({ icon, children }: Props) {
  return (
    <div className="card flat empty" style={{ gridColumn: '1 / -1' }}>
      {icon && (
        <div className="empty-icon" aria-hidden="true">
          {icon}
        </div>
      )}
      <div>{children}</div>
    </div>
  );
}
