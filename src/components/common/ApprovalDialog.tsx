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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-lg rounded-2xl border border-white/[0.1] bg-[#0B1322] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
          <div className="flex items-center gap-2">
            {mode === 'approved' ? (
              <CheckCircle2 className="h-5 w-5 text-[#28D7C0]" />
            ) : (
              <XCircle className="h-5 w-5 text-[#FF5470]" />
            )}
            <h2
              id="approval-dialog-title"
              className="text-sm font-semibold text-[#E6EEF8]"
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
            className="rounded-lg p-1 text-[#8FA3BF] hover:bg-[#111C30] hover:text-[#E6EEF8]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="space-y-4 p-5 text-xs">
          <div className="rounded-xl border border-[#F5B942]/30 bg-[#F5B942]/10 p-3 text-[#E6EEF8]">
            <div className="flex items-center gap-1.5 font-semibold text-[#F5B942]">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>Decision Support Only — Not a Food-Safety Certificate</span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[#E6EEF8]/85">
              ChillGuard provides model estimates and simulated outcomes only. It
              does not execute transactions or certify food safety.
            </p>
          </div>

          {mode === 'approved' && (
            <div className="space-y-2">
              <div className="font-semibold text-[#E6EEF8]">
                Required Human Checks (confirm all to save audit record):
              </div>
              <div className="space-y-2 rounded-xl border border-white/[0.06] bg-[#111C30] p-3">
                {requiredChecks.map((check, idx) => (
                  <label
                    key={check}
                    className="flex cursor-pointer items-start gap-2.5 text-xs text-[#E6EEF8]"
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
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[#28D7C0]"
                    />
                    <span>{check}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 rounded-xl border border-white/[0.06] bg-[#080D18] p-3 text-[11px]">
            <div>
              <span className="text-[#8FA3BF]">Actor:</span>{' '}
              <span className="font-semibold text-[#E6EEF8]">Operator</span>
            </div>
            <div>
              <span className="text-[#8FA3BF]">Model:</span>{' '}
              <span className="font-mono text-[#28D7C0]">
                {snapshot.modelVersion}
              </span>
            </div>
            <div className="col-span-2">
              <span className="text-[#8FA3BF]">Snapshot ID:</span>{' '}
              <span className="font-mono text-[#E6EEF8]">
                {snapshot.snapshotId}
              </span>
            </div>
            <div className="col-span-2">
              <span className="text-[#8FA3BF]">Source Mix:</span>{' '}
              <span className="font-mono text-[#E6EEF8]">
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
              className="mb-1 block font-medium text-[#8FA3BF]"
            >
              Operator Notes (optional)
            </label>
            <textarea
              id="approval-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Record physical thermometer reading, dispatch contact, or reason..."
              className="w-full rounded-lg border border-white/[0.1] bg-[#111C30] px-3 py-2 text-[#E6EEF8] focus:border-[#28D7C0] focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-white/10 px-4 py-2 font-medium text-[#8FA3BF] hover:text-[#E6EEF8]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!allChecksDone}
              className={`rounded-lg px-4 py-2 font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                mode === 'approved'
                  ? 'bg-[#28D7C0] text-[#080D18] hover:bg-[#28D7C0]/90'
                  : 'bg-[#FF5470] text-white hover:bg-[#FF5470]/90'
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
