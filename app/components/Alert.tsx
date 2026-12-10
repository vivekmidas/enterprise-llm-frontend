import React, { ReactNode } from 'react';
import { AlertCircle, CheckCircle, Info, AlertTriangle, X } from 'lucide-react';

export type AlertType = 'success' | 'error' | 'warning' | 'info';

export interface AlertProps {
  type: AlertType;
  title?: string;
  message: ReactNode;
  onClose?: () => void;
  dismissible?: boolean;
  className?: string;
}

const typeConfig = {
  success: {
    icon: CheckCircle,
    bg: 'bg-success-container',
    border: 'border-success/25',
    text: 'text-on-success-container',
    iconColor: 'text-success',
    role: 'status' as const,
  },
  error: {
    icon: AlertCircle,
    bg: 'bg-error-container',
    border: 'border-destructive/25',
    text: 'text-on-error-container',
    iconColor: 'text-destructive',
    role: 'alert' as const,
  },
  warning: {
    icon: AlertTriangle,
    bg: 'bg-warning-container',
    border: 'border-warning/25',
    text: 'text-on-warning-container',
    iconColor: 'text-warning',
    role: 'alert' as const,
  },
  info: {
    icon: Info,
    bg: 'bg-info-container',
    border: 'border-info/25',
    text: 'text-on-info-container',
    iconColor: 'text-info',
    role: 'status' as const,
  },
};

export const Alert: React.FC<AlertProps> = ({
  type,
  title,
  message,
  onClose,
  dismissible = false,
  className = '',
}) => {
  const config = typeConfig[type];
  const IconComponent = config.icon;

  return (
    <div
      role={config.role}
      aria-live={config.role === 'alert' ? 'assertive' : 'polite'}
      className={`animate-fade-in rounded-card border ${config.bg} ${config.border} ${config.text} p-4 ${className}`}
    >
      <div className="flex gap-3">
        <IconComponent className={`h-5 w-5 shrink-0 ${config.iconColor}`} aria-hidden="true" />
        <div className="flex-1 min-w-0">
          {title && <h3 className="font-semibold text-sm mb-1">{title}</h3>}
          <div className="text-sm">{message}</div>
        </div>
        {dismissible && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Dismiss alert"
            className={`shrink-0 rounded-md p-0.5 ${config.iconColor} hover:opacity-75 transition-opacity cursor-pointer`}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
};

export const AlertSuccess: React.FC<Omit<AlertProps, 'type'>> = (props) => (
  <Alert type="success" {...props} />
);

export const AlertError: React.FC<Omit<AlertProps, 'type'>> = (props) => (
  <Alert type="error" {...props} />
);

export const AlertWarning: React.FC<Omit<AlertProps, 'type'>> = (props) => (
  <Alert type="warning" {...props} />
);

export const AlertInfo: React.FC<Omit<AlertProps, 'type'>> = (props) => (
  <Alert type="info" {...props} />
);
