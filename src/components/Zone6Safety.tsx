import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  MessageSquareHeart,
  Palette,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  UserCheck,
  XCircle,
} from 'lucide-react';
import type { FallbackModelId, GeminiModelId } from '../lib/aiConfig';
import {
  GeminiApiFailureError,
  MissingApiKeyError,
  generateSafetyFeedback,
  type ModelAttemptInfo,
} from '../lib/geminiService';

interface Zone6SafetyProps {
  apiKey: string;
  selectedModel: GeminiModelId;
  onOpenApiSettings: () => void;
}

interface SafetyRuleCard {
  title: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: string;
}

const SAFETY_RULES: SafetyRuleCard[] = [
  {
    title: 'Giữ bí mật thông tin cá nhân',
    desc: 'Không chia sẻ mật khẩu, địa chỉ nhà, số điện thoại hay thông tin riêng tư của bản thân và gia đình cho AI.',
    icon: Lock,
    tone: 'bg-sky-50 border-sky-200 text-sky-900',
  },
  {
    title: 'Không tải ảnh cá nhân không cần thiết',
    desc: 'Chỉ chụp ảnh bài vẽ trên bàn học; tránh chụp rõ khuôn mặt hoặc đồ vật riêng tư xung quanh không liên quan.',
    icon: EyeOff,
    tone: 'bg-amber-50 border-amber-200 text-amber-900',
  },
  {
    title: 'Không sao chép hoàn toàn từ AI',
    desc: 'Sản phẩm do em tự nghĩ ý tưởng và tự tay vẽ luôn quý giá nhất; không chép nguyên xi nội dung gợi ý.',
    icon: Palette,
    tone: 'bg-rose-50 border-rose-200 text-rose-900',
  },
  {
    title: 'Dùng AI để tham khảo và mở rộng ý tưởng',
    desc: 'Xem AI như một người bạn gợi ý thêm góc nhìn mới để em phát triển câu chuyện cho bức tranh.',
    icon: Sparkles,
    tone: 'bg-violet-50 border-violet-200 text-violet-900',
  },
  {
    title: 'Luôn giữ tư duy sáng tạo của bản thân',
    desc: 'Mỗi nét vẽ ngây thơ và cách phối màu riêng của em đều đáng trân trọng.',
    icon: UserCheck,
    tone: 'bg-emerald-50 border-emerald-200 text-emerald-900',
  },
  {
    title: 'Trao đổi với Thầy Cô khi cần kiểm chứng',
    desc: 'Nếu AI góp ý điều gì em thấy chưa hợp lý hoặc còn băn khoăn, hãy hỏi ngay thầy cô giáo Mĩ thuật nhé!',
    icon: MessageSquareHeart,
    tone: 'bg-orange-50 border-orange-200 text-orange-900',
  },
];

interface QuizItem {
  id: number;
  topicTag: string;
  question: string;
  options: { label: string; isCorrect: boolean; explanation: string }[];
}

const SAFETY_QUIZ: QuizItem[] = [
  {
    id: 1,
    topicTag: 'Bảo mật thông tin riêng tư',
    question: 'Khi viết ghi chú gửi cho AI nhận xét bài vẽ, em nên làm gì?',
    options: [
      {
        label: 'Ghi thêm số điện thoại và địa chỉ nhà để AI biết rõ',
        isCorrect: false,
        explanation:
          'Không nên nhé! Em tuyệt đối không ghi địa chỉ nhà, số điện thoại hay mật khẩu khi trò chuyện với AI.',
      },
      {
        label: 'Chỉ ghi tên bài vẽ, chủ đề và điều em muốn hỏi về màu sắc, bố cục',
        isCorrect: true,
        explanation:
          'Chính xác! Chỉ chia sẻ thông tin cần thiết cho việc học Mĩ thuật để bảo vệ sự riêng tư của em.',
      },
    ],
  },
  {
    id: 2,
    topicTag: 'Ảnh chụp bài vẽ an toàn',
    question: 'Trước khi bấm nút chụp ảnh bài vẽ gửi lên ứng dụng, em cần chú ý điều gì?',
    options: [
      {
        label: 'Đặt bức tranh gọn gàng trên bàn đủ sáng, không chụp dính giấy tờ hay ảnh cá nhân',
        isCorrect: true,
        explanation:
          'Tuyệt vời! Chụp gọn bức tranh vừa giúp AI quan sát rõ vừa bảo vệ hình ảnh riêng tư của em.',
      },
      {
        label: 'Chụp cả ảnh chân dung và thẻ học sinh cùng lúc',
        isCorrect: false,
        explanation:
          'Chưa đúng rồi! Chúng ta không nên tải hình ảnh cá nhân hoặc giấy tờ tùy thân lên AI khi không cần thiết.',
      },
    ],
  },
  {
    id: 3,
    topicTag: 'Sáng tạo trung thực',
    question: 'Khi thấy AI gợi ý một ý tưởng rất hay về chủ đề "Thành phố tương lai", em nên:',
    options: [
      {
        label: 'Tham khảo gợi ý rồi vẽ theo trí tưởng tượng và cảm xúc của riêng em',
        isCorrect: true,
        explanation:
          'Đúng rồi! AI giúp em nảy ý tưởng, còn đôi tay và sự sáng tạo của em mới làm nên bức tranh độc đáo.',
      },
      {
        label: 'Nhờ người khác vẽ hộ hoặc sao chép nguyên mẫu rồi nộp bài',
        isCorrect: false,
        explanation:
          'Không nên đâu em! Trung thực và tự tay sáng tạo sẽ giúp em tiến bộ thật sự qua từng tiết học.',
      },
    ],
  },
  {
    id: 4,
    topicTag: 'Kiểm chứng với Giáo viên',
    question: 'Nếu AI chấm nhầm hoặc góp ý một chi tiết mà em thấy chưa phù hợp với ý định bức tranh, em làm gì?',
    options: [
      {
        label: 'Trao đổi trực tiếp với thầy cô giáo Mĩ thuật để thầy cô xem và đánh giá lại',
        isCorrect: true,
        explanation:
          'Rất thông minh! Thầy cô giáo luôn là người hướng dẫn tin cậy và quyết định đánh giá chính thức.',
      },
      {
        label: 'Buồn bã và xóa ngay bức tranh của mình đi',
        isCorrect: false,
        explanation:
          'Đừng buồn nhé! AI có thể đôi lúc nhận diện chưa hết ý nghĩa bức tranh, hãy trao đổi cùng thầy cô để được lắng nghe.',
      },
    ],
  },
  {
    id: 5,
    topicTag: 'Chia sẻ lên Không gian Nghệ thuật',
    question: 'Khi nào bài vẽ của em mới được trưng bày tại Không gian Nghệ thuật chung?',
    options: [
      {
        label: 'Khi có sự đồng ý của em/gia đình và được Giáo viên phê duyệt chọn trưng bày',
        isCorrect: true,
        explanation:
          'Chính xác! Mọi sản phẩm trưng bày công khai đều phải được sự đồng ý và kiểm duyệt an toàn từ thầy cô.',
      },
      {
        label: 'Tự động đăng công khai mọi ảnh chụp ngay khi bấm gửi',
        isCorrect: false,
        explanation:
          'Không đúng! Ứng dụng luôn bảo vệ quyền riêng tư của học sinh và không tự động công khai ảnh của em.',
      },
    ],
  },
];

export const Zone6Safety: React.FC<Zone6SafetyProps> = ({
  apiKey,
  selectedModel,
  onOpenApiSettings,
}) => {
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [aiPraise, setAiPraise] = useState<string | null>(null);
  const [loadingFeedback, setLoadingFeedback] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackAttempt, setFeedbackAttempt] = useState<ModelAttemptInfo | null>(null);
  const [usedModel, setUsedModel] = useState<FallbackModelId | null>(null);

  const answeredCount = Object.keys(answers).length;
  const correctCount = SAFETY_QUIZ.reduce((acc, q) => {
    const idx = answers[q.id];
    if (idx !== undefined && q.options[idx]?.isCorrect) return acc + 1;
    return acc;
  }, 0);

  const requestAiFeedback = async (currentAnswers: Record<number, number>) => {
    const score = SAFETY_QUIZ.reduce((acc, q) => {
      const i = currentAnswers[q.id];
      return i !== undefined && q.options[i]?.isCorrect ? acc + 1 : acc;
    }, 0);
    const missedTopics = SAFETY_QUIZ.filter((q) => {
      const i = currentAnswers[q.id];
      return i !== undefined && !q.options[i]?.isCorrect;
    }).map((q) => q.topicTag);

    if (!navigator.onLine) {
      setFeedbackError('Thiết bị đang mất kết nối mạng.');
      return;
    }
    if (!apiKey.trim()) {
      setFeedbackError('Chưa có Gemini API Key. Vui lòng nhập API key trong Settings để nhận lời khen từ Robot AI.');
      return;
    }

    setLoadingFeedback(true);
    setFeedbackError(null);
    setFeedbackAttempt(null);
    setUsedModel(null);

    try {
      const res = await generateSafetyFeedback({
        score,
        total: SAFETY_QUIZ.length,
        missedTopics,
        apiKey,
        preferredModel: selectedModel,
        onModelAttempt: (info) => setFeedbackAttempt(info),
      });
      setAiPraise(res.data.feedback);
      setUsedModel(res.usedModel);
    } catch (err) {
      if (err instanceof MissingApiKeyError) {
        onOpenApiSettings();
        return;
      }
      if (err instanceof GeminiApiFailureError) {
        setFeedbackError(err.rawApiError);
      } else {
        setFeedbackError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      setLoadingFeedback(false);
    }
  };

  const handleSelectOption = async (qId: number, optIdx: number) => {
    const nextAnswers = { ...answers, [qId]: optIdx };
    setAnswers(nextAnswers);

    if (Object.keys(nextAnswers).length === SAFETY_QUIZ.length && !aiPraise) {
      await requestAiFeedback(nextAnswers);
    }
  };

  const resetQuiz = () => {
    setAnswers({});
    setAiPraise(null);
    setFeedbackError(null);
    setFeedbackAttempt(null);
    setUsedModel(null);
  };

  return (
    <section id="khu-vuc-6" className="no-print py-14 bg-emerald-50/40 border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center mb-10">
          <div className="lg:col-span-7">
            <p className="text-sm font-semibold text-emerald-700 mb-1">
              Khu vực 6 · Công dân số nhí văn minh &amp; trung thực
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 mb-3">
              An Toàn Cùng AI
            </h2>
            <p className="text-base text-slate-600 leading-relaxed">
              Sử dụng AI thông minh là biết bảo vệ thông tin riêng tư của bản thân, giữ vững sự sáng tạo trung thực và luôn lắng nghe hướng dẫn của thầy cô giáo.
            </p>
          </div>
          <div className="lg:col-span-5">
            <div className="rounded-3xl overflow-hidden border border-emerald-200 bg-white shadow-sm">
              <img
                src="/src/assets/images/safety_shield_art_1796780535598.jpg"
                alt="Robot Mĩ thuật bên chiếc khiên bảo vệ an toàn số"
                referrerPolicy="no-referrer"
                className="w-full h-52 object-cover"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-12">
          {SAFETY_RULES.map((rule, idx) => {
            const Icon = rule.icon;
            return (
              <div
                key={idx}
                className={`rounded-2xl border p-5 ${rule.tone}`}
              >
                <div className="flex items-center gap-3 mb-2.5">
                  <div className="w-9 h-9 rounded-xl bg-white/80 flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="font-display text-base font-bold">{rule.title}</h3>
                </div>
                <p className="text-sm opacity-90 leading-relaxed">{rule.desc}</p>
              </div>
            );
          })}
        </div>

        {/* Interactive Safety Quiz */}
        <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 mb-6">
            <div>
              <h3 className="font-display text-xl font-bold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-6 h-6 text-emerald-600" />
                <span>Trò chơi trắc nghiệm: “Em sử dụng AI như thế nào cho an toàn?”</span>
              </h3>
              <p className="text-sm text-slate-600 mt-1">
                Chọn đáp án đúng nhất cho 5 tình huống quen thuộc khi học Mĩ thuật cùng AI.
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <span className="font-mono-num text-sm font-bold text-emerald-700">
                Đúng {correctCount} / {SAFETY_QUIZ.length}
              </span>
              <button
                type="button"
                onClick={resetQuiz}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Chơi lại</span>
              </button>
            </div>
          </div>

          <div className="space-y-4">
            {SAFETY_QUIZ.map((q) => {
              const selectedIdx = answers[q.id];
              const chosenOpt = selectedIdx !== undefined ? q.options[selectedIdx] : null;
              return (
                <div key={q.id} className="p-5 rounded-2xl bg-slate-50 border border-slate-200">
                  <p className="font-semibold text-slate-900 mb-3">
                    Tình huống {q.id}: {q.question}
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {q.options.map((opt, idx) => {
                      const isPicked = selectedIdx === idx;
                      let style =
                        'bg-white border-slate-200 text-slate-700 hover:border-emerald-400 hover:bg-emerald-50/60';
                      if (isPicked) {
                        style = opt.isCorrect
                          ? 'bg-emerald-50 border-emerald-500 text-emerald-950 font-semibold'
                          : 'bg-rose-50 border-rose-400 text-rose-950 font-semibold';
                      }
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => handleSelectOption(q.id, idx)}
                          className={`text-left p-3.5 rounded-xl border text-sm transition-colors cursor-pointer ${style}`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                  {chosenOpt && (
                    <div
                      className={`mt-3 p-3 rounded-xl text-sm flex items-start gap-2 ${
                        chosenOpt.isCorrect
                          ? 'bg-emerald-100/80 text-emerald-900'
                          : 'bg-amber-100/80 text-amber-900'
                      }`}
                    >
                      {chosenOpt.isCorrect ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      )}
                      <span>{chosenOpt.explanation}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {answeredCount === SAFETY_QUIZ.length && (
            <div className="mt-6 p-5 rounded-2xl bg-sky-50 border border-sky-200 flex items-start gap-4">
              <img
                src="/src/assets/images/robot_art_mentor_1796780535676.jpg"
                alt="Robot khen ngợi học sinh"
                referrerPolicy="no-referrer"
                className="w-14 h-14 rounded-2xl object-cover border border-sky-200 shrink-0"
              />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-display font-bold text-sky-950">
                    Hoàn thành thử thách An toàn cùng AI ({correctCount}/{SAFETY_QUIZ.length} câu đúng)!
                  </p>
                  {usedModel && (
                    <span className="font-mono-num text-[11px] font-semibold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800">
                      Model: {usedModel}
                    </span>
                  )}
                  {feedbackError && (
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-rose-100 text-rose-800">
                      Lời khen AI: Đã dừng do lỗi
                    </span>
                  )}
                </div>

                {loadingFeedback ? (
                  <p className="text-sm text-sky-800 flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>
                      {feedbackAttempt && feedbackAttempt.attemptIndex > 1
                        ? `Đang chuyển sang model dự phòng (${feedbackAttempt.model})...`
                        : `Robot Mĩ thuật đang gửi lời khen tới em${feedbackAttempt ? ` (${feedbackAttempt.model})` : ''}...`}
                    </span>
                  </p>
                ) : feedbackError ? (
                  <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 space-y-2.5">
                    <div className="flex items-start gap-2 text-xs">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-rose-800 mb-1">
                          Không thể tạo lời khen AI (chi tiết lỗi API):
                        </p>
                        <p className="font-mono-num text-rose-700 break-words whitespace-pre-wrap">
                          {feedbackError}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={onOpenApiSettings}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-rose-300 hover:bg-rose-100 text-rose-800 text-xs font-bold cursor-pointer"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>Đổi API Key / Model</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => requestAiFeedback(answers)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Thử lại</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-sky-900 leading-relaxed">
                    {aiPraise ||
                      'Chúc mừng em đã hoàn thành bài trắc nghiệm! Hãy luôn ghi nhớ giữ bí mật thông tin cá nhân, tự tay sáng tạo và trao đổi với thầy cô giáo khi cần nhé.'}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
