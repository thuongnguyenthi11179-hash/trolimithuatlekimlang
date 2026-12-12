import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Brush,
  Camera,
  CheckCircle2,
  Loader2,
  Send,
} from 'lucide-react';
import { AiProcessStatus, type ProcessStepItem } from './AiProcessStatus';
import type { FallbackModelId, GeminiModelId } from '../lib/aiConfig';
import {
  GeminiApiFailureError,
  MissingApiKeyError,
  generatePracticeGuide,
  type ModelAttemptInfo,
} from '../lib/geminiService';
import {
  GRADE_LEVELS,
  SUGGESTED_TOPICS,
  type GradeLevel,
  type PracticeGuideResponse,
} from '../types/art';

interface Zone3PracticeProps {
  apiKey: string;
  selectedModel: GeminiModelId;
  onOpenApiSettings: () => void;
  presetTopic?: string;
  presetGrade?: GradeLevel;
  onGoToReview: (topic: string, grade: GradeLevel, openCamera: boolean) => void;
}

export const Zone3Practice: React.FC<Zone3PracticeProps> = ({
  apiKey,
  selectedModel,
  onOpenApiSettings,
  presetTopic,
  presetGrade,
  onGoToReview,
}) => {
  const [gradeLevel, setGradeLevel] = useState<GradeLevel>(presetGrade || 'Lớp 5');
  const [topic, setTopic] = useState<string>(presetTopic || 'Bảo vệ môi trường');
  const [loading, setLoading] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [processStatus, setProcessStatus] = useState<'idle' | 'running' | 'success' | 'error'>('idle');
  const [processProgress, setProcessProgress] = useState(0);
  const [attemptInfo, setAttemptInfo] = useState<ModelAttemptInfo | null>(null);
  const [usedModel, setUsedModel] = useState<FallbackModelId | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [attemptedFailures, setAttemptedFailures] = useState<{ model: FallbackModelId; error: string }[]>([]);
  const [guide, setGuide] = useState<PracticeGuideResponse | null>(null);
  const [currentStepIdx, setCurrentStepIdx] = useState(0);
  const [completedPractice, setCompletedPractice] = useState(false);

  useEffect(() => {
    if (presetTopic) setTopic(presetTopic);
    if (presetGrade) setGradeLevel(presetGrade);
  }, [presetTopic, presetGrade]);

  const generateGuide = async () => {
    const trimmed = topic.trim();
    setValidationError(null);
    if (!trimmed) {
      setValidationError('Em hãy nhập chủ đề hoặc chọn nội dung muốn thực hành nhé!');
      return;
    }
    if (!navigator.onLine) {
      setValidationError('Mạng đang bị ngắt. Em hãy kiểm tra kết nối Internet rồi thử lại nhé!');
      return;
    }
    if (!apiKey.trim()) {
      onOpenApiSettings();
      return;
    }

    setLoading(true);
    setProcessStatus('running');
    setProcessProgress(35);
    setApiError(null);
    setAttemptedFailures([]);
    setAttemptInfo(null);
    setUsedModel(null);
    setCompletedPractice(false);
    setCurrentStepIdx(0);

    try {
      const response = await generatePracticeGuide({
        topic: trimmed,
        gradeLevel,
        apiKey,
        preferredModel: selectedModel,
        onModelAttempt: (info) => {
          setAttemptInfo(info);
          setProcessProgress(info.attemptIndex === 1 ? 50 : info.attemptIndex === 2 ? 68 : 82);
        },
      });
      setGuide(response.data);
      setUsedModel(response.usedModel);
      setProcessProgress(100);
      setProcessStatus('success');
    } catch (err) {
      if (err instanceof MissingApiKeyError) {
        onOpenApiSettings();
        setProcessStatus('idle');
        return;
      }
      if (err instanceof GeminiApiFailureError) {
        setApiError(err.rawApiError);
        setAttemptedFailures(err.attemptedModels);
      } else {
        setApiError(err instanceof Error ? err.message : String(err));
      }
      setProcessStatus('error');
    } finally {
      setLoading(false);
    }
  };

  const processSteps: ProcessStepItem[] = [
    {
      label: 'Xác nhận khối lớp & chủ đề',
      state: processStatus === 'idle' ? 'pending' : 'done',
    },
    {
      label: 'Gọi Gemini AI soạn 5 bước vẽ',
      state:
        processStatus === 'running'
          ? 'running'
          : processStatus === 'success'
          ? 'done'
          : processStatus === 'error'
          ? 'error'
          : 'pending',
    },
    {
      label: 'Trình bày bài hướng dẫn thực hành',
      state:
        processStatus === 'success'
          ? 'done'
          : processStatus === 'error'
          ? 'stopped'
          : 'pending',
    },
  ];

  const steps = guide?.steps || [];
  const activeStep = steps[currentStepIdx];
  const stepImage =
    currentStepIdx <= 2
      ? '/src/assets/images/guide_observe_sketch_1796780536694.jpg'
      : '/src/assets/images/guide_color_finish_1796780536861.jpg';

  return (
    <section id="khu-vuc-3" className="no-print py-14 bg-white border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-col md:flex-row md:items-end md:justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-orange-600 mb-1">
              Khu vực 3 · Hướng dẫn từng bước rõ ràng, khuyến khích dấu ấn riêng
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
              AI Hướng Dẫn Thực Hành
            </h2>
          </div>
          <p className="text-sm text-slate-600 max-w-md">
            Các bước dưới đây giúp em dễ hình dung trình tự vẽ. Em không cần vẽ giống hệt hình minh họa mà hãy tự do sáng tạo theo cách của em!
          </p>
        </div>

        <div className="bg-orange-50/50 border border-orange-200 rounded-3xl p-6 sm:p-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
            <div className="lg:col-span-4">
              <label className="block text-sm font-semibold text-slate-800 mb-2">
                Chọn khối lớp (Lớp 1 – Lớp 5)
              </label>
              <div className="flex flex-wrap gap-2">
                {GRADE_LEVELS.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGradeLevel(g)}
                    className={`px-3.5 py-2 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      gradeLevel === g
                        ? 'bg-orange-600 text-white'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-orange-100/60'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5">
              <label htmlFor="practice-topic-input" className="block text-sm font-semibold text-slate-800 mb-2">
                Chủ đề thực hành vẽ
              </label>
              <input
                id="practice-topic-input"
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                maxLength={120}
                placeholder="Nhập chủ đề em muốn vẽ..."
                className="w-full px-4 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500 text-sm sm:text-base"
              />
            </div>

            <div className="lg:col-span-3">
              <button
                type="button"
                disabled={loading}
                onClick={generateGuide}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-60 text-white font-semibold text-sm sm:text-base transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Brush className="w-5 h-5" />}
                <span>Tạo bài hướng dẫn 5 bước</span>
              </button>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {SUGGESTED_TOPICS.slice(0, 6).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTopic(t)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  topic === t
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          {validationError && (
            <div className="mt-5 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-start gap-2.5">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <span>{validationError}</span>
            </div>
          )}

          {processStatus !== 'idle' && (
            <div className="mt-6">
              <AiProcessStatus
                steps={processSteps}
                progress={processProgress}
                status={processStatus}
                attemptInfo={attemptInfo}
                usedModel={usedModel}
                errorMessage={apiError}
                attemptedFailures={attemptedFailures}
                onRetry={generateGuide}
                onOpenApiSettings={onOpenApiSettings}
              />
            </div>
          )}

          {!loading && guide && (
            <div className="mt-8 bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-sm">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pb-6 border-b border-slate-200">
                <div className="lg:col-span-7">
                  <p className="text-xs font-semibold text-orange-600 mb-1">
                    Bài thực hành {gradeLevel} · Chủ đề: {topic}
                  </p>
                  <h3 className="font-display text-2xl font-bold text-slate-900 mb-3">
                    {guide.lessonTitle}
                  </h3>
                  <p className="text-sm font-semibold text-slate-800 mb-1.5">Mục tiêu cần đạt:</p>
                  <ul className="space-y-1 text-sm text-slate-600 list-disc pl-5">
                    {(guide.objectives || []).map((obj, idx) => (
                      <li key={idx}>{obj}</li>
                    ))}
                  </ul>
                </div>
                <div className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-2xl p-4">
                  <p className="text-sm font-bold text-slate-900 mb-2">Dụng cụ cần chuẩn bị:</p>
                  <ul className="space-y-1 text-sm text-slate-700 list-disc pl-5 mb-3">
                    {(guide.materials || []).map((mat, idx) => (
                      <li key={idx}>{mat}</li>
                    ))}
                  </ul>
                  <p className="text-xs text-sky-800 font-medium">{guide.creativityTip}</p>
                </div>
              </div>

              {steps.length > 0 && activeStep && (
                <div className="pt-6">
                  <div className="flex flex-wrap gap-2 mb-6">
                    {steps.map((s, idx) => (
                      <button
                        key={s.stepNumber || idx}
                        type="button"
                        onClick={() => setCurrentStepIdx(idx)}
                        className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          idx === currentStepIdx
                            ? 'bg-orange-600 text-white'
                            : idx < currentStepIdx || completedPractice
                            ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        Bước {s.stepNumber || idx + 1}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                    <div className="lg:col-span-6 rounded-2xl overflow-hidden border border-slate-200 bg-slate-50">
                      <img
                        src={stepImage}
                        alt={`Minh họa ${activeStep.stepTitle}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-64 sm:h-72 object-cover"
                      />
                    </div>
                    <div className="lg:col-span-6 flex flex-col justify-between">
                      <div>
                        <p className="font-mono-num text-xs font-bold text-orange-600 mb-1">
                          Bước {activeStep.stepNumber || currentStepIdx + 1} / {steps.length}
                        </p>
                        <h4 className="font-display text-xl sm:text-2xl font-bold text-slate-900 mb-3">
                          {activeStep.stepTitle}
                        </h4>
                        <p className="text-base text-slate-700 leading-relaxed mb-4">
                          {activeStep.instruction}
                        </p>
                        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
                          <strong>Mẹo nhỏ cho em:</strong> {activeStep.actionTip}
                        </div>
                      </div>

                      <div className="mt-6 pt-5 border-t border-slate-100 flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          disabled={currentStepIdx === 0}
                          onClick={() => setCurrentStepIdx((i) => Math.max(0, i - 1))}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-800 text-sm font-semibold transition-colors cursor-pointer"
                        >
                          <ArrowLeft className="w-4 h-4" />
                          <span>Quay lại</span>
                        </button>

                        {currentStepIdx < steps.length - 1 ? (
                          <button
                            type="button"
                            onClick={() =>
                              setCurrentStepIdx((i) => Math.min(steps.length - 1, i + 1))
                            }
                            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold transition-colors cursor-pointer"
                          >
                            <span>Bước tiếp theo</span>
                            <ArrowRight className="w-4 h-4" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setCompletedPractice(true)}
                            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors cursor-pointer"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>Hoàn thành thực hành</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {completedPractice && (
                    <div className="mt-6 p-5 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <p className="font-bold text-emerald-900">
                          Hoan hô! Em đã hoàn thành các bước thực hành vẽ!
                        </p>
                        <p className="text-sm text-emerald-800">
                          Hãy chụp ảnh bức tranh em vừa vẽ để cô giáo AI xem và góp ý nhé.
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-3">
                        <button
                          type="button"
                          onClick={() => onGoToReview(topic, gradeLevel, true)}
                          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Camera className="w-4 h-4" />
                          <span>Chụp ảnh bài vẽ</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onGoToReview(topic, gradeLevel, false)}
                          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Send className="w-4 h-4" />
                          <span>Chuyển sang AI góp ý bài vẽ</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
