import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  AI_MODELS,
  GEMINI_API_KEY_URL,
  type GeminiModelId,
} from '../lib/aiConfig';

interface ApiKeyModalProps {
  isOpen: boolean;
  isMandatory: boolean;
  hasDefaultEnvKey?: boolean;
  currentApiKey: string;
  currentModel: GeminiModelId;
  onSave: (apiKey: string, model: GeminiModelId) => void;
  onClearKey: () => void;
  onClose: () => void;
}

export const ApiKeyModal: React.FC<ApiKeyModalProps> = ({
  isOpen,
  isMandatory,
  hasDefaultEnvKey = false,
  currentApiKey,
  currentModel,
  onSave,
  onClearKey,
  onClose,
}) => {
  const [apiKeyInput, setApiKeyInput] = useState(currentApiKey);
  const [selectedModel, setSelectedModel] = useState<GeminiModelId>(currentModel);
  const [showKey, setShowKey] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setApiKeyInput(currentApiKey);
      setSelectedModel(currentModel);
      setValidationError(null);
      setShowKey(false);
    }
  }, [isOpen, currentApiKey, currentModel]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = apiKeyInput.trim();
    if (!trimmed && !hasDefaultEnvKey) {
      setValidationError('Vui lòng nhập Gemini API Key để tiếp tục sử dụng ứng dụng.');
      return;
    }
    if (trimmed && trimmed.length < 15) {
      setValidationError('API Key có vẻ quá ngắn. Vui lòng kiểm tra lại khóa lấy từ Google AI Studio.');
      return;
    }
    setValidationError(null);
    onSave(trimmed, selectedModel);
  };

  const handleBackdropClick = () => {
    if (!isMandatory) {
      onClose();
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm overflow-y-auto"
      onClick={handleBackdropClick}
      role="dialog"
      aria-modal="true"
      aria-labelledby="api-key-modal-title"
    >
      <div
        className="w-full max-w-3xl bg-white rounded-3xl border border-slate-200 shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 bg-gradient-to-r from-sky-600 via-sky-700 to-indigo-700 text-white flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <KeyRound className="w-6 h-6 text-white" />
            </div>
            <div>
              <h2 id="api-key-modal-title" className="font-display text-xl font-bold leading-snug">
                Thiết lập Model &amp; API Key
              </h2>
              <p className="text-xs sm:text-sm text-sky-100 mt-0.5">
                Cấu hình Gemini API Key cá nhân lưu an toàn trên trình duyệt của bạn (localStorage).
              </p>
            </div>
          </div>

          {!isMandatory && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng cửa sổ thiết lập"
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6 max-h-[82vh] overflow-y-auto">
          {isMandatory && (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-sm flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-rose-800">
                  Bắt buộc nhập Gemini API Key trước khi sử dụng ứng dụng
                </p>
                <p className="text-xs sm:text-sm text-rose-700 mt-0.5">
                  Ứng dụng cần khóa Gemini API của bạn để gọi cô giáo AI gợi ý ý tưởng, hướng dẫn thực hành và nhận xét bài vẽ.
                </p>
              </div>
            </div>
          )}

          {hasDefaultEnvKey && !currentApiKey && (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-emerald-900">
                  Ứng dụng đã tích hợp sẵn API Key mặc định — sử dụng được ngay!
                </p>
                <p className="text-xs sm:text-sm text-emerald-800 mt-0.5">
                  Người dùng không cần nhập API Key. Bạn chỉ cần nhập khóa cá nhân bên dưới nếu muốn đổi sang API Key riêng khi hết lượt dùng.
                </p>
              </div>
            </div>
          )}

          {/* Section 1: Model Selection Cards */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <label className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Cpu className="w-4 h-4 text-sky-600" />
                <span>1. Chọn Model AI ưu tiên</span>
              </label>
              <span className="text-xs text-slate-500">
                Tự động chuyển model dự phòng nếu quá tải
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {AI_MODELS.map((model) => {
                const isSelected = selectedModel === model.id;
                return (
                  <button
                    key={model.id}
                    type="button"
                    onClick={() => setSelectedModel(model.id)}
                    className={`relative text-left p-4 rounded-2xl border-2 transition-all cursor-pointer flex flex-col justify-between ${
                      isSelected
                        ? 'border-sky-600 bg-sky-50/70 shadow-sm ring-2 ring-sky-200'
                        : 'border-slate-200 bg-white hover:border-sky-300 hover:bg-slate-50'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold ${
                            model.isDefault
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {model.badge}
                        </span>
                        {isSelected && (
                          <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0" />
                        )}
                      </div>

                      <p className="font-mono-num text-xs font-bold text-slate-900 whitespace-nowrap">
                        {model.id}
                      </p>
                      <p className="text-[11px] font-semibold text-sky-700 mt-1">
                        {model.highlight}
                      </p>
                      <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                        {model.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            <p className="mt-2.5 text-xs text-slate-500 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span>
                Thứ tự dự phòng tự động: <code className="font-mono-num">gemini-3-flash-preview</code> →{' '}
                <code className="font-mono-num">gemini-3-pro-preview</code> →{' '}
                <code className="font-mono-num">gemini-2.5-flash</code>.
              </span>
            </p>
          </div>

          {/* Section 2: API Key Input */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="gemini-api-key-input"
                className="text-sm font-bold text-slate-900 flex items-center gap-2"
              >
                <KeyRound className="w-4 h-4 text-rose-600" />
                <span>
                  {hasDefaultEnvKey
                    ? '2. Nhập Gemini API Key cá nhân (không bắt buộc)'
                    : '2. Nhập Gemini API Key của bạn *'}
                </span>
              </label>

              <a
                href={GEMINI_API_KEY_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-600 hover:text-rose-700 hover:underline"
              >
                <span>Lấy API key tại Google AI Studio</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <div className="relative">
              <input
                id="gemini-api-key-input"
                type={showKey ? 'text' : 'password'}
                value={apiKeyInput}
                onChange={(e) => {
                  setApiKeyInput(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                placeholder="Dán khóa API (AIzaSy... hoặc AQ....) vào đây"
                autoComplete="off"
                spellCheck={false}
                className="w-full pl-4 pr-12 py-3 rounded-xl border border-slate-300 text-sm font-mono-num text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-sky-500"
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                aria-label={showKey ? 'Ẩn API Key' : 'Hiện API Key'}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
              >
                {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {validationError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{validationError}</span>
              </div>
            )}

            {/* Step-by-step guide */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs sm:text-sm text-slate-700">
              <p className="font-bold text-slate-900 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>Hướng dẫn lấy Gemini API Key miễn phí (30 giây):</span>
              </p>
              <ol className="list-decimal pl-5 space-y-1 text-xs sm:text-sm text-slate-600">
                <li>
                  Truy cập{' '}
                  <a
                    href={GEMINI_API_KEY_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-sky-700 underline hover:text-sky-900"
                  >
                    https://aistudio.google.com/api-keys
                  </a>{' '}
                  và đăng nhập bằng tài khoản Google của bạn.
                </li>
                <li>
                  Nhấn nút <strong>Create API key</strong> (Tạo khóa API), sau đó nhấn <strong>Copy</strong> để sao chép khóa API (<code className="font-mono-num">AIza...</code> hoặc <code className="font-mono-num">AQ....</code>).
                </li>
                <li>
                  Dán khóa vào ô phía trên và bấm <strong>Lưu cấu hình</strong>. Khóa chỉ lưu trong trình duyệt của bạn (<code className="font-mono-num">localStorage</code>), không gửi đi bất kỳ máy chủ trung gian nào.
                </li>
              </ol>
            </div>
          </div>

          {/* Actions */}
          <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              {currentApiKey && (
                <button
                  type="button"
                  onClick={() => {
                    onClearKey();
                    setApiKeyInput('');
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Xóa API Key đã lưu</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-3 ml-auto">
              {!isMandatory && (
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold transition-colors cursor-pointer"
                >
                  Đóng
                </button>
              )}
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-bold shadow-sm transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Lưu cấu hình &amp; Bắt đầu</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
