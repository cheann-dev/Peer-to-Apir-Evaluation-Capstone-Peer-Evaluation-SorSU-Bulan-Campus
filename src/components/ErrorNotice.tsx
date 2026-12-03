import { AlertTriangle } from 'lucide-react';

interface Props {
  message: string;
  onRetry?: () => void;
}

export default function ErrorNotice({ message, onRetry }: Props) {
  return (
    <div className="notice warn" role="alert" style={{ marginBottom: '1rem' }}>
      <AlertTriangle className="ico" size={18} strokeWidth={1.75} aria-hidden="true" />
      <p style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
        <span>{message}</span>
        {onRetry && (
          <button type="button" className="btn sm secondary" onClick={onRetry}>
            Try again
          </button>
        )}
      </p>
    </div>
  );
}
