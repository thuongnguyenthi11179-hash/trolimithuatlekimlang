import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Cpu,
  KeyRound,
  Loader2,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import type { FallbackModelId } from '../lib/aiConfig';
import type { ModelAttemptInfo } from '../lib/geminiService';

export type StepState = 'pending' | 'running' | 'done' | 'error' | 'stopped';

export interface ProcessStepItem {
  label: string;
  state: StepState;
}

interface AiProcessStatusProps {
  steps: ProcessStepItem[];
  progress: number; // 0..100
  status: 'idle' | 'running' | 'success' | 'error';
  attemptInfo: ModelAttemptInfo | null;
  usedModel?: FallbackModelId | null;
  errorMessage: string | null;
  attemptedFailures?: { model: FallbackModelId; error: string }[];
  onRetry?: () => void;
  onOpenApiSettings: () => void;
}

export const AiProcessStatus: React.FC<AiProcessStatusProps> = ({
  steps,
  progress,
  status,
  attemptInfo,
  usedModel,
  errorMessage,
  attemptedFailures,
  onRetry,
  onOpenApiSettings,
}) => {
  if (status === 'idle') return null;

  const isSuccess = status === 'success';
  const isError = status === 'error';
  const isRunning = status === 'running';

  // Progress bar turns green ONLY when the entire process truly succeeds
  const barColor = isSuccess
    ? 'bg-emerald-600'
    : isError
    ? 'bg-rose-600'
    : 'bg-sky-600';

  const clampedProgress = isSuccess ? 100 : Math.min(95, Math.max(5, progress));

  return (
    <div className="space-y-4">
      {/* Progress bar & Step Columns */}
      <div
        className={`p-4 sm:p-5 rounded-2xl border space-y-4 ${
          isError
            ? 'bg-rose-50/70 border-rose-200'
            : isSuccess
            ? 'bg-emerald-50/60 border-emerald-200'
            : 'bg-sky-50/70 border-sky-200'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-semibold">
          <div className="flex items-center gap-2">
            {isRunning && <Loader2 className="w-4 h-4 text-sky-600 animate-spin shrink-0" />}
            {isSuccess && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
            {isError && <XCircle className="w-4 h-4 text-rose-600 shrink-0" />}

            <span
              className={
                isError
                  ? 'text-rose-900'
                  : isSuccess
                  ? 'text-emerald-900'
                  : 'text-sky-950'
              }
            >
              {isRunning && attemptInfo
                ? attemptInfo.attemptIndex > 1
                  ? `Model trước gặp lỗi — Đang tự động chuyển sang dự phòng (${attemptInfo.attemptIndex}/${attemptInfo.totalAttempts}): ${attemptInfo.model}`
                  : `Đang xử lý với model ${attemptInfo.model}...`
                : isRunning
                ? 'Đang kết nối tới Gemini AI...'
                : isSuccess
                ? `Hoàn tất thành công${usedModel ? ` · Model: ${usedModel}` : ''}`
                : 'Quy trình đã dừng do lỗi API'}
            </span>
          </div>

          <span
            className={`font-mono-num font-bold ${
              isError
                ? 'text-rose-700'
                : isSuccess
                ? 'text-emerald-700'
                : 'text-sky-700'
            }`}
          >
            {isError ? 'Đã dừng do lỗi' : `${clampedProgress}%`}
          </span>
        </div>

        {/* Progress Bar */}
        <div className="h-2.5 w-full rounded-full bg-white/80 border border-slate-200/70 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${barColor}`}
            style={{ width: `${clampedProgress}%` }}
          />
        </div>

        {/* Step Status Columns */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {steps.map((step, idx) => {
            const state = step.state;
            let badgeText = 'Đang chờ';
            let cardClass = 'bg-white/80 border-slate-200 text-slate-600';
            let icon = <Clock className="w-4 h-4 text-slate-400 shrink-0" />;

            if (state === 'running') {
              badgeText = 'Đang xử lý...';
              cardClass = 'bg-white border-sky-300 text-sky-900';
              icon = <Loader2 className="w-4 h-4 text-sky-600 animate-spin shrink-0" />;
            } else if (state === 'done') {
              badgeText = 'Hoàn tất';
              cardClass = 'bg-emerald-50 border-emerald-300 text-emerald-900';
              icon = <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />;
            } else if (state === 'error') {
              badgeText = 'Gặp lỗi API';
              cardClass = 'bg-rose-100/80 border-rose-300 text-rose-900';
              icon = <XCircle className="w-4 h-4 text-rose-600 shrink-0" />;
            } else if (state === 'stopped') {
              badgeText = 'Đã dừng do lỗi';
              cardClass = 'bg-rose-50 border-rose-200 text-rose-800';
              icon = <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />;
            }

            return (
              <div
                key={idx}
                className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${cardClass}`}
              >
                <div className="mt-0.5">{icon}</div>
                <div className="min-w-0">
                  <p className="font-bold leading-snug">
                    Bước {idx + 1}: {step.label}
                  </p>
                  <p className="text-[11px] font-semibold mt-0.5 opacity-90">{badgeText}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Verbatim Red API Error Box */}
      {isError && errorMessage && (
        <div className="p-4 sm:p-5 rounded-2xl bg-rose-50 border-2 border-rose-300 text-rose-900 space-y-3">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <p className="font-bold text-sm text-rose-800">
                Tất cả các model AI đều thất bại — Chi tiết lỗi nguyên văn từ API:
              </p>
              <div className="p-3 rounded-xl bg-white border border-rose-200 font-mono-num text-xs text-rose-700 break-words whitespace-pre-wrap">
                {errorMessage}
              </div>

              {attemptedFailures && attemptedFailures.length > 1 && (
                <details className="text-xs text-rose-800 pt-1">
                  <summary className="cursor-pointer font-semibold hover:underline inline-flex items-center gap-1">
                    <Cpu className="w-3.5 h-3.5" />
                    <span>Xem lịch sử tự động fallback ({attemptedFailures.length} model đã thử)</span>
                  </summary>
                  <ul className="mt-2 space-y-1.5 pl-4 list-disc">
                    {attemptedFailures.map((f, i) => (
                      <li key={i} className="break-words">
                        <strong className="font-mono-num">{f.model}:</strong>{' '}
                        <span className="font-mono-num text-rose-700">{f.error}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onOpenApiSettings}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-rose-100 border border-rose-300 text-rose-800 text-xs font-bold transition-colors cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>Đổi API Key / Model (Settings)</span>
            </button>

            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Thử lại bước lỗi</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
