'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { CalendarClock, AlertCircle, CheckCircle2, Sparkles } from 'lucide-react';
import { Dialog, Button, Badge } from './ui';
import {
  computeNextRuns,
  formatInTimeZone,
  isValidTimeZone,
  parseSchedulePhrase,
  type GeneratedSchedule,
} from '@/lib/scheduleGenerator';

export interface ScheduleGeneratorModalProps {
  open: boolean;
  onClose: () => void;
  /** IANA timezone from the Scheduler Trigger node (defaults to 'UTC'). */
  timezone?: string;
  /** Called with the partial node property updates when the user clicks Apply. */
  onApply: (updates: Record<string, string | number>) => void;
  /** Optional initial text to seed the input when opening. */
  initialPrompt?: string;
}

const EXAMPLE_PHRASES = [
  'every 10 seconds',
  'every Monday at 10am',
  'every hour on Monday',
  'weekdays at 9am',
  'every 15 minutes between 9am and 5pm',
  'once tomorrow at 3pm',
];

function toPropertyUpdates(schedule: GeneratedSchedule): Record<string, string | number> {
  if (schedule.schedule_mode === 'cron' && schedule.cron_expression) {
    return {
      schedule_mode: 'cron',
      cron_expression: schedule.cron_expression,
    };
  }
  if (
    schedule.schedule_mode === 'interval' &&
    schedule.interval_value !== undefined &&
    schedule.interval_unit
  ) {
    return {
      schedule_mode: 'interval',
      interval_value: schedule.interval_value,
      interval_unit: schedule.interval_unit,
    };
  }
  if (schedule.schedule_mode === 'once' && schedule.run_at_iso) {
    return {
      schedule_mode: 'once',
      run_at_iso: schedule.run_at_iso,
    };
  }
  return { schedule_mode: schedule.schedule_mode };
}

export default function ScheduleGeneratorModal({
  open,
  onClose,
  timezone = 'UTC',
  onApply,
  initialPrompt = '',
}: ScheduleGeneratorModalProps) {
  const [prompt, setPrompt] = useState(initialPrompt);
  const [referenceNow, setReferenceNow] = useState<Date>(() => new Date());

  // Reset input and refresh the preview clock each time the dialog opens.
  useEffect(() => {
    if (open) {
      setPrompt(initialPrompt);
      setReferenceNow(new Date());
    }
  }, [open, initialPrompt]);

  const effectiveTz = (timezone || '').trim() || 'UTC';

  const trimmedPrompt = prompt.trim();

  const parseResult = useMemo(() => {
    if (!trimmedPrompt) return null;
    return parseSchedulePhrase(trimmedPrompt, effectiveTz, referenceNow);
  }, [trimmedPrompt, effectiveTz, referenceNow]);

  const nextRuns = useMemo(() => {
    if (!parseResult || !parseResult.ok) return [];
    if (!isValidTimeZone(effectiveTz)) return [];
    try {
      return computeNextRuns(parseResult.schedule, effectiveTz, referenceNow, 5);
    } catch {
      return [];
    }
  }, [parseResult, effectiveTz, referenceNow]);

  const canApply = Boolean(parseResult && parseResult.ok);

  const handleApply = () => {
    if (!parseResult || !parseResult.ok) return;
    onApply(toPropertyUpdates(parseResult.schedule));
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidthClassName="max-w-xl"
      title={
        <span className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
          Schedule Generator
        </span>
      }
      description={
        <span>
          Describe when this trigger should run in plain English, or paste a 5-field cron
          expression. Evaluated in timezone{' '}
          <code className="rounded bg-surface-container px-1 py-0.5 font-mono text-foreground">
            {effectiveTz}
          </code>
          .
        </span>
      }
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="default" size="sm" onClick={handleApply} disabled={!canApply}>
            Apply Schedule
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="space-y-2">
          <label
            htmlFor="schedule-generator-input"
            className="block text-xs font-medium text-foreground"
          >
            Schedule description
          </label>
          <input
            id="schedule-generator-input"
            type="text"
            autoFocus
            autoComplete="off"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && canApply) {
                e.preventDefault();
                handleApply();
              }
            }}
            placeholder="e.g. run every Monday at 10am"
            aria-invalid={Boolean(parseResult && !parseResult.ok)}
            aria-describedby="schedule-generator-hint"
            className="w-full rounded-field border border-outline bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/30"
          />
          <p id="schedule-generator-hint" className="text-xs text-muted-foreground">
            Instant rule-based parser — no network call required. Try phrases like:
          </p>
          <div className="flex flex-wrap gap-1.5" aria-label="Example schedule phrases">
            {EXAMPLE_PHRASES.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => setPrompt(example)}
                className="rounded-chip border border-outline-variant bg-surface-container px-2.5 py-1 text-xs text-on-surface-variant transition-colors hover:border-primary/40 hover:bg-primary-container/50 hover:text-foreground cursor-pointer"
              >
                {example}
              </button>
            ))}
          </div>
        </div>

        {/* Empty state */}
        {!trimmedPrompt && (
          <div className="flex items-center gap-2.5 rounded-card border border-dashed border-outline-variant bg-surface-container/40 px-4 py-3 text-xs text-muted-foreground">
            <CalendarClock className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Type a schedule description above to preview the generated config and next runs.</span>
          </div>
        )}

        {/* Error state */}
        {parseResult && !parseResult.ok && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-card border border-destructive/30 bg-error-container px-4 py-3 text-xs text-on-error-container"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
            <span>{parseResult.error}</span>
          </div>
        )}

        {/* Success preview */}
        {parseResult && parseResult.ok && (
          <div
            data-testid="schedule-generator-preview"
            className="space-y-3 rounded-card border border-outline-variant bg-surface-container/50 p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-medium text-foreground">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                <span>Generated schedule</span>
              </div>
              <Badge variant="default">Mode: {parseResult.schedule.schedule_mode}</Badge>
            </div>

            <div className="rounded-field border border-outline-variant bg-card px-3 py-2 font-mono text-xs text-foreground">
              {parseResult.schedule.schedule_mode === 'cron' && (
                <span>cron_expression: {parseResult.schedule.cron_expression}</span>
              )}
              {parseResult.schedule.schedule_mode === 'interval' && (
                <span>
                  every {parseResult.schedule.interval_value} {parseResult.schedule.interval_unit}
                </span>
              )}
              {parseResult.schedule.schedule_mode === 'once' && (
                <span>run_at_iso: {parseResult.schedule.run_at_iso}</span>
              )}
            </div>

            <p className="text-xs text-on-surface-variant">{parseResult.schedule.summary}</p>

            <div className="space-y-1.5 border-t border-outline-variant pt-3">
              <div className="flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
                <span>
                  {parseResult.schedule.schedule_mode === 'once'
                    ? 'Scheduled run'
                    : `Next ${nextRuns.length || 5} runs (${effectiveTz})`}
                </span>
                {parseResult.schedule.schedule_mode === 'interval' && (
                  <span className="font-normal">estimated from now</span>
                )}
              </div>

              {nextRuns.length > 0 ? (
                <ul className="space-y-1 font-mono text-xs text-foreground">
                  {nextRuns.map((ms, idx) => (
                    <li
                      key={`${ms}-${idx}`}
                      className="flex items-center gap-2 rounded bg-card/80 px-2.5 py-1"
                    >
                      <span className="text-muted-foreground">{idx + 1}.</span>
                      <span>
                        {formatInTimeZone(
                          ms,
                          effectiveTz,
                          parseResult.schedule.schedule_mode === 'interval' &&
                            parseResult.schedule.interval_unit === 'seconds',
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-warning">
                  No matching run time found within the next year. Check the day/month combination.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
