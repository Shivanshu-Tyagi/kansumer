import React from 'react';
import { Card, CardContent } from './ui/card';
import { LucideIcon, ArrowUp, ArrowDown } from 'lucide-react';

interface StatsCardProps {
  title: string;
  value: string | number;
  icon: LucideIcon;
  trend?: {
    value: number;
    isPositive: boolean;
  };
}

/**
 * One consistent neutral treatment for every stat card — no more a
 * different random icon color per card. Trend uses the shared semantic
 * success/destructive tokens, not ad hoc green-600/red-600.
 */
export function StatsCard({ title, value, icon: Icon, trend }: StatsCardProps) {
  return (
    <Card>
      <CardContent className="p-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-muted-foreground mb-1">{title}</p>
            <p className="text-2xl font-semibold font-mono text-foreground">{value}</p>
            {trend && (
              <p
                className={`flex items-center gap-1 text-xs mt-1.5 font-medium ${
                  trend.isPositive ? 'text-[var(--success)]' : 'text-[var(--destructive)]'
                }`}
              >
                {trend.isPositive ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />}
                {Math.abs(trend.value)}%
              </p>
            )}
          </div>
          <div className="p-3 rounded-md bg-secondary">
            <Icon className="h-5 w-5 text-foreground" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
