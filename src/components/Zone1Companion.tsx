import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, HelpCircle, Lightbulb, Sparkles, XCircle } from 'lucide-react';

interface Zone1CompanionProps {
  onStartExplore: () => void;
}

interface MiniQuestion {
  id: number;
  question: string;
  options: { label: string; isCorrect: boolean; explanation: string }[];
}

const MINI_QUESTIONS: MiniQuestion[] = [
  {
    id: 1,
    question: 'Khi học môn Mĩ thuật, Trí tuệ nhân tạo (AI) giống như điều gì nhất?',
    options: [
      {
        label: 'Một người bạn gợi ý ý tưởng và nhận xét giúp em vẽ đẹp hơn',
        isCorrect: true,
        explanation:
          'Đúng rồi! AI đóng vai trò người bạn hỗ trợ gợi ý cách phối màu, bố cục và nhận xét bài vẽ để em tự sáng tạo.',
      },
      {
        label: 'Một chiếc máy vẽ thay hoàn toàn để em không cần cầm bút',
        isCorrect: false,
        explanation:
          'Chưa chính xác nhé! Trí tưởng tượng và đôi tay khéo léo của chính em mới tạo nên tác phẩm nghệ thuật thật sự.',
      },
    ],
  },
  {
    id: 2,
    question: 'Khi AI gợi ý 3 ý tưởng vẽ tranh cho em, em nên làm thế nào?',
    options: [
      {
        label: 'Phải vẽ giống y hệt 100% như lời AI mô tả',
        isCorrect: false,
        explanation:
          'Không cần giống y hệt đâu em! Em có thể chọn chi tiết em thích và thêm câu chuyện riêng của mình.',
      },
      {
        label: 'Tham khảo gợi ý rồi sáng tạo thêm nhân vật, màu sắc theo ý thích của em',
        isCorrect: true,
        explanation:
          'Tuyệt vời! Sáng tạo theo dấu ấn riêng luôn giúp bức tranh của em sinh động và đáng yêu nhất.',
      },
    ],
  },
  {
    id: 3,
    question: 'Sau khi AI góp ý và chấm điểm tham khảo bài vẽ, ai là người đánh giá chính thức?',
    options: [
      {
        label: 'Thầy cô giáo Mĩ thuật xem lại, điều chỉnh và xác nhận kết quả',
        isCorrect: true,
        explanation:
          'Chính xác! Điểm của AI chỉ mang tính tham khảo; thầy cô giáo luôn là người đồng hành và xác nhận kết quả cuối cùng.',
      },
      {
        label: 'AI tự động quyết định mọi điểm số mà thầy cô không cần xem',
        isCorrect: false,
        explanation:
          'Chưa đúng rồi! Thầy cô giáo luôn xem xét bài vẽ của em và đưa ra đánh giá chính thức.',
      },
    ],
  },
];

export const Zone1Companion: React.FC<Zone1CompanionProps> = ({ onStartExplore }) => {
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});

  return (
    <section id="khu-vuc-1" className="no-print py-14 bg-white border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-8">
          <p className="text-sm font-semibold text-sky-700 mb-1">
            Khu vực 1 · Làm quen với người bạn thông minh
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            AI Đồng Hành Cùng Em
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5 bg-sky-50 border border-sky-200 rounded-3xl p-6 sm:p-8">
            <div className="flex items-center gap-4 mb-5">
              <img
                src="/src/assets/images/robot_art_mentor_1796780535676.jpg"
                alt="Robot Mĩ thuật chào hỏi học sinh"
                referrerPolicy="no-referrer"
                className="w-20 h-20 rounded-2xl object-cover border border-sky-200 shrink-0"
              />
              <div>
                <h3 className="font-display text-xl font-bold text-slate-900">
                  Xin chào bạn nhỏ Lê Kim Lăng!
                </h3>
                <p className="text-sm text-sky-800">Mình là Robot Trợ lý Mĩ thuật lớp 5</p>
              </div>
            </div>

            <div className="space-y-4 text-sm sm:text-base text-slate-700 leading-relaxed">
              <p>
                <strong>AI (Trí tuệ nhân tạo) là gì?</strong> Em hãy tưởng tượng AI giống như một cuốn sổ tay thông minh biết lắng nghe, quan sát bức tranh em vẽ và trò chuyện gợi ý cho em thật nhiều điều hay.
              </p>
              <p>
                <strong>AI giúp gì cho em trong giờ Mĩ thuật?</strong> AI giúp em nảy ra ý tưởng mới khi còn băn khoăn, hướng dẫn 5 bước vẽ dễ hiểu, và nhận xét thật chân thành để bức tranh của em ngày càng đẹp hơn.
              </p>
            </div>

            <div className="mt-6 pt-6 border-t border-sky-200/80 space-y-2.5 text-sm text-slate-700">
              <p className="font-semibold text-slate-900">4 bước sử dụng ứng dụng thật dễ:</p>
              <p>01. Chọn chủ đề em thích ở Khu vực 2 để nhận 3 gợi ý sáng tạo.</p>
              <p>02. Xem hướng dẫn 5 bước thực hành vẽ tại Khu vực 3.</p>
              <p>03. Chụp ảnh hoặc tải bài vẽ lên Khu vực 4 để cô giáo AI góp ý.</p>
              <p>04. Tự đánh giá sản phẩm và ghi nhớ quy tắc An toàn cùng AI.</p>
            </div>

            <button
              type="button"
              onClick={onStartExplore}
              className="mt-7 w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-sky-600 hover:bg-sky-700 text-white font-semibold text-sm sm:text-base transition-colors cursor-pointer"
            >
              <span>Bắt đầu khám phá</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-bold text-slate-900 flex items-center gap-2">
                <HelpCircle className="w-5 h-5 text-amber-500" />
                <span>Câu hỏi tương tác nhanh: Hiểu đúng về AI</span>
              </h3>
              <span className="font-mono-num text-xs font-semibold text-slate-500">
                Đã trả lời {Object.keys(selectedAnswers).length}/{MINI_QUESTIONS.length}
              </span>
            </div>

            <div className="space-y-4">
              {MINI_QUESTIONS.map((q) => {
                const chosenIdx = selectedAnswers[q.id];
                const chosenOption = chosenIdx !== undefined ? q.options[chosenIdx] : null;
                return (
                  <div
                    key={q.id}
                    className="bg-slate-50 border border-slate-200 rounded-2xl p-5"
                  >
                    <p className="font-semibold text-slate-900 mb-3">
                      Câu {q.id}: {q.question}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {q.options.map((opt, idx) => {
                        const isSelected = chosenIdx === idx;
                        let btnStyle =
                          'bg-white border-slate-200 text-slate-700 hover:border-sky-400 hover:bg-sky-50';
                        if (isSelected) {
                          btnStyle = opt.isCorrect
                            ? 'bg-emerald-50 border-emerald-500 text-emerald-900 font-semibold'
                            : 'bg-rose-50 border-rose-400 text-rose-900 font-semibold';
                        }
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() =>
                              setSelectedAnswers((prev) => ({ ...prev, [q.id]: idx }))
                            }
                            className={`text-left p-3.5 rounded-xl border text-sm transition-colors cursor-pointer ${btnStyle}`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>

                    {chosenOption && (
                      <div
                        className={`mt-3 p-3.5 rounded-xl text-sm flex items-start gap-2.5 ${
                          chosenOption.isCorrect
                            ? 'bg-emerald-100/70 text-emerald-900'
                            : 'bg-amber-100/70 text-amber-900'
                        }`}
                      >
                        {chosenOption.isCorrect ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                        ) : (
                          <XCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                        )}
                        <span>{chosenOption.explanation}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
