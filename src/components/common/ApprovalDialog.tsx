'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, ShieldAlert, X, XCircle } from 'lucide-react';
import { OptimiserWeights, ScenarioResult, TwinSnapshot } from '@/lib/types';
import { useChillGuardStore } from '@/store/useChillGuardStore';

interface ApprovalDialogProps {
  open: boolean;
  mode: 'approved' | 'rejected';
  scenario: ScenarioResult | null;
  snapshot: TwinSnapshot;
  requiredChecks: string[];
  normalizedWeights: OptimiserWeights;
  onClose: () => void;
  onSaved?: () => void;
}

export function ApprovalDialog({
  open,
  mode,
  scenario,
  snapshot,
  requiredChecks,
  normalizedWeights,
  onClose,
  onSaved,
}: ApprovalDialogProps) {
  const recordDecision = useChillGuardStore((s) => s.recordDecision);
  const [checkedMap, setCheckedMap] = useState<Record<number, boolean>>({});
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !scenario) return null;

  const allChecksDone =
    mode === 'rejected' ||
    requiredChecks.every((_, idx) => Boolean(checkedMap[idx]));

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!allChecksDone) return;

    recordDecision({
      operator: 'Operator',
      shipmentId: snapshot.shipmentId,
      snapshotId: snapshot.snapshotId,
      modelVersion: snapshot.modelVersion,
      sourceMix: snapshot.sourceMix,
      chosenScenarioId: scenario.id,
      chosenActionName: scenario.name,
      decisionStatus: mode,
      weights: normalizedWeights,
      requiredHumanChecks: requiredChecks,
      notes:
        notes.trim() ||
        (mode === 'approved'
          ? 'Human safety and logistics checks confirmed by Operator.'
          : 'Operator rejected automated recommendation.'),
    });
    setCheckedMap({});
    setNotes('');
    onSaved?.();
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="approval-dialog-title"
      className="fixed inset-0 z-[1100] flex items-center justify-center bg-[#1B2326]/45 p-4"
    >
      <div className="w-full max-w-lg overflow-hidden rounded-lg border border-[#DDE4E5] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#DDE4E5] bg-[#F5F7F7] px-5 py-3.5">
          <div className="flex items-center gap-2">
            {mode === 'approved' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#1F7A54]" strokeWidth={1.75} />
            ) : (
              <XCircle className="h-4 w-4 shrink-0 text-[#9F1D35]" strokeWidth={1.75} />
            )}
            <h2
              id="approval-dialog-title"
              className="text-sm font-semibold text-[#1B2326]"
            >
              {mode === 'approved'
                ? `Approve Scenario ${scenario.id}: ${scenario.name}`
                : `Reject Scenario ${scenario.id}: ${scenario.name}`}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close approval dialog"
            className="rounded-md p-1.5 text-[#627075] transition-colors hover:bg-[#E7EDED] hover:text-[#1B2326] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66]"
          >
            <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="space-y-4 p-5 text-xs">
          <div className="rounded-md border border-[#E6D4A6] bg-[#FBF5E4] p-3 text-[#6E4900]">
            <div className="flex items-center gap-1.5 font-semibold text-[#9A6700]">
              <ShieldAlert className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>Decision Support Only — Not a Food-Safety Certificate</span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[#6E4900]">
              ChillGuard provides model estimates and simulated outcomes only. It
              does not execute transactions or certify food safety.
            </p>
          </div>

          {mode === 'approved' && (
            <div className="space-y-2">
              <div className="font-semibold text-[#1B2326]">
                Required Human Checks (confirm all to save audit record):
              </div>
              <div className="space-y-2 rounded-md border border-[#DDE4E5] bg-[#F5F7F7] p-3">
                {requiredChecks.map((check, idx) => (
                  <label
                    key={check}
                    className="flex cursor-pointer items-start gap-2.5 text-xs text-[#1B2326]"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(checkedMap[idx])}
                      onChange={(e) =>
                        setCheckedMap((prev) => ({
                          ...prev,
                          [idx]: e.target.checked,
                        }))
                      }
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[#1F5C66]"
                    />
                    <span>{check}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="tabular-nums grid grid-cols-2 gap-2 rounded-md border border-[#DDE4E5] bg-[#F5F7F7] p-3 text-[11px]">
            <div>
              <span className="text-[#627075]">Actor:</span>{' '}
              <span className="font-semibold text-[#1B2326]">Operator</span>
            </div>
            <div>
              <span className="text-[#627075]">Model:</span>{' '}
              <span className="font-mono text-[#1F5C66]">
                {snapshot.modelVersion}
              </span>
            </div>
            <div className="col-span-2">
              <span className="text-[#627075]">Snapshot ID:</span>{' '}
              <span className="font-mono text-[#1B2326]">
                {snapshot.snapshotId}
              </span>
            </div>
            <div className="col-span-2">
              <span className="text-[#627075]">Source Mix:</span>{' '}
              <span className="font-mono text-[#1B2326]">
                {snapshot.sourceMix.simulatedPct}% SIM /{' '}
                {snapshot.sourceMix.estimatedPct}% EST /{' '}
                {snapshot.sourceMix.liveApiPct}% LIVE /{' '}
                {snapshot.sourceMix.fallbackPct}% FALLBACK
              </span>
            </div>
          </div>

          <div>
            <label
              htmlFor="approval-notes"
              className="mb-1 block font-medium text-[#4B585C]"
            >
              Operator Notes (optional)
            </label>
            <textarea
              id="approval-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Record physical thermometer reading, dispatch contact, or reason..."
              className="w-full rounded-md border border-[#CBD5D7] bg-white px-3 py-2 text-[#1B2326] placeholder:text-[#8E9BA0] focus:border-[#1F5C66] focus:outline-none focus:ring-2 focus:ring-[#1F5C66]/20"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-md border border-[#DDE4E5] bg-white px-4 font-medium text-[#1B2326] transition-colors hover:bg-[#F5F7F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!allChecksDone}
              className={`h-9 rounded-md px-4 font-medium text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66] disabled:cursor-not-allowed ${
                mode === 'approved'
                  ? 'bg-[#1F5C66] hover:bg-[#153F46] disabled:bg-[#5E7C82]'
                  : 'bg-[#9F1D35] hover:bg-[#7F1529] disabled:bg-[#B25C6A]'
              }`}
            >
              {mode === 'approved'
                ? 'Confirm Approval & Save Audit'
                : 'Confirm Rejection & Log'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
