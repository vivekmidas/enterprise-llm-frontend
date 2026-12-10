import React from 'react';
import { ArrowUp, ArrowDown } from 'lucide-react';
import { Card } from '@components/ui/card';

interface MetricCardProps {
  title: string;
  value: string | number;
  unit?: string;
  trend?: number;
  isPositive?: boolean;
  subtext?: string;
  icon?: React.ReactNode;
}

export function MetricCard({
  title,
  value,
  unit,
  trend,
  isPositive = true,
  subtext,
  icon,
}: MetricCardProps) {
  const trendIsGood = isPositive ? trend! > 0 : trend! < 0;

  return (
    <Card className="border-l-4 border-l-primary p-6 transition-shadow hover:shadow-sm">
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center gap-3">
          {icon && (
            <div className="p-2 rounded-field bg-primary-container text-on-primary-container">
              {icon}
            </div>
          )}
          <h3 className="text-sm font-medium text-muted-foreground">{title}</h3>
        </div>
        {trend !== undefined && (
          <div
            className={`flex items-center gap-1 text-xs font-semibold tabular-nums ${
              trendIsGood ? 'text-success' : 'text-destructive'
            }`}
          >
            {trendIsGood ? (
              <ArrowUp className="h-3 w-3" aria-hidden="true" />
            ) : (
              <ArrowDown className="h-3 w-3" aria-hidden="true" />
            )}
            {Math.abs(trend)}%
          </div>
        )}
      </div>

      <div className="mb-2">
        <p className="text-3xl font-bold text-card-foreground tabular-nums">
          {value}
          {unit && <span className="text-lg text-muted-foreground ml-1">{unit}</span>}
        </p>
      </div>

      {subtext && <p className="text-xs text-muted-foreground">{subtext}</p>}
    </Card>
  );
}
