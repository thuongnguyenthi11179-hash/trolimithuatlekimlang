import React, { useState } from 'react';
import {
  AlertCircle,
  LayoutGrid,
  Lightbulb,
  Loader2,
  Palette,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { AiProcessStatus, type ProcessStepItem } from './AiProcessStatus';
import type { FallbackModelId, GeminiModelId } from '../lib/aiConfig';
import {
  GeminiApiFailureError,
  MissingApiKeyError,
  generateArtIdeas,
  type ModelAttemptInfo,
} from '../lib/geminiService';
import {
  GRADE_LEVELS,
  SUGGESTED_TOPICS,
  type GradeLevel,
  type IdeasResponse,
} from '../types/art';

interface Zone2IdeasProps {
  apiKey: string;
  selectedModel: GeminiModelId;
  onOpenApiSettings: () => void;
  onUseTopicForPractice: (topic: string, grade: GradeLevel) => void;
}

export const Zone2Ideas: React.FC<Zone2IdeasProps> = ({
  apiKey,
  selectedModel,
  onOpenApiSettings,
  onUseTopicForPractice,
}) => {
  const [gradeLevel, setGradeLevel] = useState<GradeLevel>('Lớp 5');
  const [topic, setTopic] = useState<string>('Ngôi trường mơ ước');
  const [loading, setLoading] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [processStatus, setProcessStatus] = useState<'idle' | 'running' | 'success' | 'error'>('idle');
  const [processProgress, setProcessProgress] = useState(0);
  const [attemptInfo, setAttemptInfo] = useState<ModelAttemptInfo | null>(null);
  const [usedModel, setUsedModel] = useState<FallbackModelId | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [attemptedFailures, setAttemptedFailures] = useState<{ model: FallbackModelId; error: string }[]>([]);
  const [result, setResult] = useState<IdeasResponse | null>(null);
  const [activeFocus, setActiveFocus] = useState<'ideas' | 'colors' | 'composition' | 'refresh'>('ideas');

  const fetchIdeas = async (focusMode: 'ideas' | 'colors' | 'composition' | 'refresh') => {
    const trimmed = topic.trim();
    setValidationError(null);
    if (!trimmed) {
      setValidationError('Em hãy chọn một chủ đề gợi ý hoặc nhập chủ đề em muốn vẽ nhé!');
      return;
    }
    if (!navigator.onLine) {
      setValidationError('Thiết bị đang mất kết nối mạng. Em hãy kiểm tra lại Wi-Fi hoặc mạng di động nhé!');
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
    setActiveFocus(focusMode);

    try {
      const response = await generateArtIdeas({
        topic: trimmed,
        gradeLevel,
        focusMode,
        variationSeed: focusMode === 'refresh' ? String(Date.now()) : '',
        apiKey,
        preferredModel: selectedModel,
        onModelAttempt: (info) => {
          setAttemptInfo(info);
          setProcessProgress(info.attemptIndex === 1 ? 50 : info.attemptIndex === 2 ? 68 : 82);
        },
      });
      setResult(response.data);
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
      label: 'Nhận chủ đề & khối lớp',
      state: processStatus === 'idle' ? 'pending' : 'done',
    },
    {
      label: 'Gọi Gemini AI sáng tạo ý tưởng',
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
      label: 'Hiển thị 3 thẻ ý tưởng & bảng màu',
      state:
        processStatus === 'success'
          ? 'done'
          : processStatus === 'error'
          ? 'stopped'
          : 'pending',
    },
  ];

  return (
    <section id="khu-vuc-2" className="no-print py-14 bg-amber-50/40 border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-col md:flex-row md:items-end md:justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-amber-700 mb-1">
              Khu vực 2 · Khơi nguồn sáng tạo không rập khuôn
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
              AI Gợi Ý Ý Tưởng
            </h2>
          </div>
          <p className="text-sm text-slate-600 max-w-md">
            AI chỉ gợi ý 3 hướng mở để em tham khảo. Em hãy tự do biến tấu nhân vật, màu sắc theo trí tưởng tượng của riêng mình nhé!
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-sm">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6">
            <div className="lg:col-span-4">
              <label className="block text-sm font-semibold text-slate-800 mb-2">
                1. Chọn khối lớp của em
              </label>
              <div className="flex flex-wrap gap-2">
                {GRADE_LEVELS.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGradeLevel(g)}
                    className={`px-3.5 py-2 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      gradeLevel === g
                        ? 'bg-amber-500 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-8">
              <label htmlFor="topic-input-zone2" className="block text-sm font-semibold text-slate-800 mb-2">
                2. Chọn chủ đề gợi ý hoặc nhập chủ đề tự do
              </label>
              <input
                id="topic-input-zone2"
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                maxLength={120}
                placeholder="Ví dụ: Ngôi trường xanh sạch đẹp trong tương lai..."
                className="w-full px-4 py-3 rounded-xl border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500 text-sm sm:text-base mb-3"
              />
              <div className="flex flex-wrap gap-2">
                {SUGGESTED_TOPICS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setTopic(item)}
                    className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      topic === item
                        ? 'bg-sky-600 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-sky-50 hover:text-sky-800'
                    }`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-slate-100">
            <button
              type="button"
              disabled={loading}
              onClick={() => fetchIdeas('ideas')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-white font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {loading && activeFocus === 'ideas' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Lightbulb className="w-4 h-4" />
              )}
              <span>Gợi ý ý tưởng</span>
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => fetchIdeas('colors')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {loading && activeFocus === 'colors' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Palette className="w-4 h-4" />
              )}
              <span>Gợi ý màu sắc</span>
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => fetchIdeas('composition')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-800 font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {loading && activeFocus === 'composition' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <LayoutGrid className="w-4 h-4" />
              )}
              <span>Gợi ý bố cục</span>
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => fetchIdeas('refresh')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {loading && activeFocus === 'refresh' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              <span>Thử ý tưởng khác</span>
            </button>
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
                onRetry={() => fetchIdeas(activeFocus)}
                onOpenApiSettings={onOpenApiSettings}
              />
            </div>
          )}

          {!loading && result && (
            <div className="mt-8 space-y-6">
              <div className="p-4 rounded-2xl bg-sky-50 border border-sky-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-sky-900">{result.introMessage}</p>
                  <p className="text-xs sm:text-sm text-sky-700 mt-1">
                    {result.creativeReminder}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onUseTopicForPractice(topic, gradeLevel)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Thực hành vẽ chủ đề này</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {(result.ideas || []).slice(0, 3).map((idea, index) => (
                  <article
                    key={index}
                    className="bg-slate-50 border border-slate-200 rounded-2xl p-6 flex flex-col justify-between"
                  >
                    <div>
                      <p className="font-mono-num text-xs font-semibold text-amber-700 mb-1">
                        Ý tưởng 0{index + 1} · {gradeLevel}
                      </p>
                      <h3 className="font-display text-lg font-bold text-slate-900 mb-2">
                        {idea.title}
                      </h3>
                      <p className="text-sm text-slate-700 leading-relaxed mb-4">
                        {idea.storyHook}
                      </p>

                      <div className="mb-4">
                        <p className="text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                          Hình ảnh gợi ý
                        </p>
                        <ul className="space-y-1 text-sm text-slate-600 list-disc pl-4">
                          {(idea.visualElements || []).map((el, i) => (
                            <li key={i}>{el}</li>
                          ))}
                        </ul>
                      </div>

                      <div className="mb-4">
                        <p className="text-xs font-bold text-slate-700 uppercase tracking-wide mb-2">
                          Bảng màu gợi ý
                        </p>
                        <div className="space-y-1.5">
                          {(idea.colorPalette || []).map((c, i) => (
                            <div key={i} className="flex items-center gap-2.5 text-xs text-slate-700">
                              <span
                                className="w-4 h-4 rounded-md border border-slate-300 shrink-0"
                                style={{ backgroundColor: /^#[0-9A-Fa-f]{6}$/.test(c.hex) ? c.hex : '#38BDF8' }}
                              />
                              <span className="font-semibold">{c.name}:</span>
                              <span className="text-slate-600">{c.usage}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-200">
                      <p className="text-xs font-bold text-sky-800 mb-1">Gợi ý bố cục:</p>
                      <p className="text-xs sm:text-sm text-slate-600">{idea.compositionTip}</p>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
