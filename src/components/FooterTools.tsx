import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  HelpCircle,
  Loader2,
  Settings2,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { GRADE_LEVELS, type GradeLevel, type SelfRating } from '../types/art';

interface FooterToolsProps {
  user: User | null;
  onSignIn: () => Promise<void>;
}

const TEACHER_PROMPTS = [
  {
    title: 'Tạo ý tưởng bài học Mĩ thuật',
    prompt:
      'Đóng vai giáo viên Mĩ thuật tiểu học, hãy đề xuất 3 ý tưởng dạy học sáng tạo cho học sinh lớp 5 với chủ đề "[Tên chủ đề]" theo hướng phát triển năng lực, khuyến khích học sinh thể hiện góc nhìn cá nhân và sử dụng vật liệu thân thiện.',
  },
  {
    title: 'Hướng dẫn học sinh thực hành',
    prompt:
      'Hãy viết hướng dẫn thực hành vẽ 5 bước (Quan sát – Phác thảo – Bố cục – Tô màu – Hoàn thiện) cho học sinh lớp [1-5] về chủ đề "[Tên chủ đề]" với ngôn ngữ ngắn gọn, truyền cảm hứng và không ép học sinh vẽ theo khuôn mẫu.',
  },
  {
    title: 'Tạo tiêu chí đánh giá sản phẩm',
    prompt:
      'Thiết kế bảng tiêu chí đánh giá (rubric thang 10 điểm, gồm 5 tiêu chí: Nội dung ý tưởng, Bố cục, Đường nét hình ảnh, Màu sắc, Sự sáng tạo và hoàn thiện) phù hợp trình độ học sinh lớp 5 cho bài thực hành "[Tên bài học]".',
  },
  {
    title: 'Nhận xét sản phẩm Mĩ thuật',
    prompt:
      'Hãy đóng vai cô giáo Mĩ thuật tiểu học thân thiện, quan sát bức tranh học sinh gửi lên để viết nhận xét khích lệ: nêu 2 điểm làm tốt cụ thể quan sát được trong tranh, 1 góp ý nhẹ nhàng dễ thực hiện và 1 lời động viên tích cực.',
  },
  {
    title: 'Thiết kế hoạt động trải nghiệm',
    prompt:
      'Xây dựng kế hoạch hoạt động trải nghiệm Mĩ thuật 35 phút cho học sinh tiểu học với chủ đề "[Tên chủ đề]", kết hợp làm việc nhóm, trưng bày góc nghệ thuật lớp học và chia sẻ câu chuyện đằng sau bức tranh.',
  },
  {
    title: 'Tạo phiếu tự đánh giá',
    prompt:
      'Tạo một phiếu tự đánh giá ngắn gọn, dễ thương dành cho học sinh tiểu học sau giờ vẽ tranh gồm 5 câu hỏi tự phản hồi về mức độ hoàn thành, sự yêu thích, cách phối màu và ý tưởng sáng tạo riêng.',
  },
  {
    title: 'Tạo câu hỏi phát triển năng lực sáng tạo',
    prompt:
      'Gợi ý 5 câu hỏi mở kích thích tư duy tưởng tượng và cảm thụ nghệ thuật cho học sinh lớp 5 khi quan sát tranh về chủ đề "[Tên chủ đề]", giúp các em tự kể câu chuyện bằng hình ảnh và màu sắc.',
  },
];

const RATING_OPTIONS: { value: SelfRating; label: string }[] = [
  { value: 'very_good', label: '😊 Em làm rất tốt' },
  { value: 'tried_hard', label: '🙂 Em đã cố gắng' },
  { value: 'need_practice', label: '😐 Em cần luyện tập thêm' },
];

export const FooterTools: React.FC<FooterToolsProps> = ({ user, onSignIn }) => {
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [showSetupGuide, setShowSetupGuide] = useState(false);

  // Self-assessment state
  const [studentName, setStudentName] = useState('');
  const [className, setClassName] = useState('5A');
  const [gradeLevel, setGradeLevel] = useState<GradeLevel>('Lớp 5');
  const [completedProduct, setCompletedProduct] = useState<SelfRating>('very_good');
  const [likesProduct, setLikesProduct] = useState<SelfRating>('very_good');
  const [appropriateColors, setAppropriateColors] = useState<SelfRating>('tried_hard');
  const [ownCreativeIdea, setOwnCreativeIdea] = useState<SelfRating>('very_good');
  const [improvementGoal, setImprovementGoal] = useState('');
  const [favoritePart, setFavoritePart] = useState('');

  const [savingSelf, setSavingSelf] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const handleCopyPrompt = async (idx: number, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      window.setTimeout(() => setCopiedIdx(null), 2000);
    } catch {
      setCopiedIdx(null);
    }
  };

  const handleSaveSelfAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedNotice(null);

    if (!studentName.trim() || !className.trim()) {
      setSavedNotice('Em hãy nhập Họ và tên cùng Lớp trước khi lưu phiếu nhé!');
      return;
    }

    if (!user) {
      await onSignIn();
      return;
    }

    if (!user.emailVerified) {
      setSavedNotice('Tài khoản Google chưa xác minh email nên chưa thể lưu lên hệ thống.');
      return;
    }

    setSavingSelf(true);
    const id = `sa_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const path = `selfAssessments/${id}`;
    try {
      await setDoc(doc(db, 'selfAssessments', id), {
        ownerId: user.uid,
        studentName: studentName.trim().slice(0, 80),
        className: className.trim().slice(0, 30),
        gradeLevel,
        completedProduct,
        likesProduct,
        appropriateColors,
        ownCreativeIdea,
        improvementGoal: improvementGoal.trim().slice(0, 400),
        favoritePart: favoritePart.trim().slice(0, 400),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSavedNotice('Đã lưu Phiếu tự đánh giá của em thành công! Thầy cô luôn ghi nhận sự cố gắng của em.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    } finally {
      setSavingSelf(false);
    }
  };

  const renderRatingGroup = (
    title: string,
    value: SelfRating,
    onChange: (val: SelfRating) => void
  ) => (
    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
      <p className="text-sm font-semibold text-slate-900">{title}</p>
      <div className="flex flex-wrap gap-2">
        {RATING_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
              value === opt.value
                ? 'bg-sky-600 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-sky-50'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <footer className="no-print bg-slate-50 pt-14 pb-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* 1. Teacher Prompt Library */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-sm">
            <div className="flex items-center gap-2.5 mb-2">
              <BookOpen className="w-5 h-5 text-sky-700" />
              <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
                Thư Viện Câu Lệnh AI Dành Cho Giáo Viên
              </h2>
            </div>
            <p className="text-sm text-slate-600 mb-6">
              Bộ câu lệnh mẫu chuẩn sư phạm giúp thầy cô soạn bài, tạo rubric và thiết kế hoạt động trải nghiệm Mĩ thuật tiểu học nhanh chóng.
            </p>

            <div className="space-y-3">
              {TEACHER_PROMPTS.map((item, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2"
                >
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="font-semibold text-sm text-slate-900">
                      0{idx + 1}. {item.title}
                    </h3>
                    <button
                      type="button"
                      onClick={() => handleCopyPrompt(idx, item.prompt)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-sky-50 hover:border-sky-300 text-xs font-semibold text-slate-800 shrink-0 cursor-pointer"
                    >
                      {copiedIdx === idx ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span className="text-emerald-700">Đã sao chép</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Sao chép câu lệnh</span>
                        </>
                      )}
                    </button>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    {item.prompt}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* 2. Student Self-Assessment Form */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-sm">
            <div className="flex items-center gap-2.5 mb-2">
              <ClipboardCheck className="w-5 h-5 text-amber-600" />
              <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
                Phiếu Tự Đánh Giá Của Học Sinh
              </h2>
            </div>
            <p className="text-sm text-slate-600 mb-6">
              Em hãy tự nhìn lại quá trình vẽ tranh hôm nay và chia sẻ cảm nhận thật lòng của mình nhé!
            </p>

            <form onSubmit={handleSaveSelfAssessment} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-1">
                  <label htmlFor="sa-name" className="block text-xs font-semibold text-slate-700 mb-1">
                    Họ và tên *
                  </label>
                  <input
                    id="sa-name"
                    type="text"
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    maxLength={80}
                    placeholder="Tên của em"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="sa-class" className="block text-xs font-semibold text-slate-700 mb-1">
                    Lớp *
                  </label>
                  <input
                    id="sa-class"
                    type="text"
                    value={className}
                    onChange={(e) => setClassName(e.target.value)}
                    maxLength={30}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="sa-grade" className="block text-xs font-semibold text-slate-700 mb-1">
                    Khối
                  </label>
                  <select
                    id="sa-grade"
                    value={gradeLevel}
                    onChange={(e) => setGradeLevel(e.target.value as GradeLevel)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    {GRADE_LEVELS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {renderRatingGroup(
                '1. Em có hoàn thành sản phẩm không?',
                completedProduct,
                setCompletedProduct
              )}
              {renderRatingGroup(
                '2. Em có thích sản phẩm của mình không?',
                likesProduct,
                setLikesProduct
              )}
              {renderRatingGroup(
                '3. Em đã sử dụng màu sắc phù hợp chưa?',
                appropriateColors,
                setAppropriateColors
              )}
              {renderRatingGroup(
                '4. Em có ý tưởng sáng tạo riêng không?',
                ownCreativeIdea,
                setOwnCreativeIdea
              )}

              <div>
                <label htmlFor="sa-improve" className="block text-sm font-semibold text-slate-900 mb-1.5">
                  5. Em muốn cải thiện điều gì ở bài vẽ tiếp theo?
                </label>
                <input
                  id="sa-improve"
                  type="text"
                  value={improvementGoal}
                  onChange={(e) => setImprovementGoal(e.target.value)}
                  maxLength={400}
                  placeholder="Ví dụ: Em muốn tô màu đều tay hơn và vẽ thêm cảnh vật ở nền..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label htmlFor="sa-favorite" className="block text-sm font-semibold text-slate-900 mb-1.5">
                  Điều em thích nhất ở bài vẽ của mình là...
                </label>
                <textarea
                  id="sa-favorite"
                  rows={2}
                  value={favoritePart}
                  onChange={(e) => setFavoritePart(e.target.value)}
                  maxLength={400}
                  placeholder="Chia sẻ chi tiết em ưng ý nhất trong bức tranh..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={savingSelf}
                className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-white font-bold text-sm sm:text-base transition-colors cursor-pointer"
              >
                {savingSelf ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                <span>
                  {user ? 'LƯU PHIẾU TỰ ĐÁNH GIÁ' : 'ĐĂNG NHẬP GOOGLE ĐỂ LƯU PHIẾU'}
                </span>
              </button>

              {savedNotice && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm">
                  {savedNotice}
                </div>
              )}
            </form>
          </div>
        </div>

        {/* Teacher Configuration Guide & School Footer */}
        <div className="pt-8 border-t border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4 text-sm text-slate-600">
          <div>
            <p className="font-display font-bold text-slate-900">
              TRỢ LÝ AI MĨ THUẬT – TRƯỜNG TIỂU HỌC LÊ KIM LĂNG
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              “Cùng sáng tạo – Cùng khám phá – Cùng tiến bộ với AI” · Bảo vệ quyền riêng tư và an toàn học sinh.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowSetupGuide((prev) => !prev)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-800 text-xs font-semibold self-start cursor-pointer"
          >
            <Settings2 className="w-4 h-4 text-sky-700" />
            <span>Hướng dẫn cấu hình dành cho Giáo viên</span>
          </button>
        </div>

        {showSetupGuide && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 text-sm text-slate-700 space-y-3">
            <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-sky-700" />
              <span>Hướng dẫn 3 bước đơn giản dành cho Giáo viên (không cần biết lập trình)</span>
            </h3>
            <p>
              <strong>Bước 1 – Nhập khóa AI Gemini:</strong> Truy cập{' '}
              <a
                href="https://aistudio.google.com/api-keys"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-sky-700 underline"
              >
                https://aistudio.google.com/api-keys
              </a>{' '}
              để tạo khóa API miễn phí, sau đó nhấn nút <strong>Settings (API Key)</strong> trên thanh tiêu đề để dán khóa và chọn Model AI (khóa được lưu trực tiếp trong trình duyệt <code>localStorage</code>).
            </p>
            <p>
              <strong>Bước 2 – Đăng nhập quyền Giáo viên:</strong> Nhấn nút <strong>Đăng nhập Google</strong> ở góc trên bên phải bằng tài khoản Gmail giáo viên chủ quản để mở tab <em>Chế độ Giáo viên</em>, chỉnh sửa nhận xét, xác nhận điểm chính thức và chọn tranh tiêu biểu trưng bày.
            </p>
            <p>
              <strong>Bước 3 – Bảo vệ quyền riêng tư học sinh:</strong> Ảnh bài vẽ học sinh chỉ lưu bản thu nhỏ khi gia đình/học sinh tích chọn đồng ý. Giáo viên có thể xuất phiếu nhận xét PDF trực tiếp bằng nút <em>In / Xuất phiếu PDF</em> hoặc tải tệp HTML lưu trữ hồ sơ lớp học.
            </p>
          </div>
        )}
      </div>
    </footer>
  );
};
