import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Bot,
  Brush,
  Compass,
  Frame,
  ImagePlus,
  LogIn,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { GeminiModelId } from '../lib/aiConfig';

interface HeaderHeroProps {
  user: User | null;
  isTeacher: boolean;
  hasApiKey: boolean;
  selectedModel: GeminiModelId;
  onOpenApiSettings: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onNavigateSection: (sectionId: string) => void;
}

const NAV_ITEMS = [
  { id: 'khu-vuc-1', label: 'Đồng hành' },
  { id: 'khu-vuc-2', label: 'Ý tưởng' },
  { id: 'khu-vuc-3', label: 'Thực hành' },
  { id: 'khu-vuc-4', label: 'Góp ý bài vẽ' },
  { id: 'khu-vuc-5', label: 'Trưng bày' },
  { id: 'khu-vuc-6', label: 'An toàn AI' },
];

const QUICK_AREAS = [
  {
    id: 'khu-vuc-1',
    num: '01',
    title: 'AI Đồng Hành Cùng Em',
    desc: 'Làm quen với Robot Mĩ thuật và cách học vui cùng AI.',
    icon: Bot,
    bgClass: 'bg-sky-50 hover:bg-sky-100/80 border-sky-200',
    iconBg: 'bg-sky-600 text-white',
  },
  {
    id: 'khu-vuc-2',
    num: '02',
    title: 'AI Gợi Ý Ý Tưởng',
    desc: 'Khơi nguồn 3 ý tưởng sáng tạo, phối màu và bố cục độc đáo.',
    icon: Compass,
    bgClass: 'bg-amber-50 hover:bg-amber-100/80 border-amber-200',
    iconBg: 'bg-amber-500 text-white',
  },
  {
    id: 'khu-vuc-3',
    num: '03',
    title: 'AI Hướng Dẫn Thực Hành',
    desc: 'Luyện vẽ từng bước rõ ràng theo khối lớp từ 1 đến 5.',
    icon: Brush,
    bgClass: 'bg-orange-50 hover:bg-orange-100/80 border-orange-200',
    iconBg: 'bg-orange-500 text-white',
  },
  {
    id: 'khu-vuc-4',
    num: '04',
    title: 'AI Góp Ý Bài Vẽ',
    desc: 'Chụp ảnh hoặc tải tranh lên để cô giáo AI nhận xét thực tế.',
    icon: ImagePlus,
    bgClass: 'bg-rose-50 hover:bg-rose-100/80 border-rose-200',
    iconBg: 'bg-rose-600 text-white',
  },
  {
    id: 'khu-vuc-5',
    num: '05',
    title: 'Không Gian Nghệ Thuật',
    desc: 'Chiêm ngưỡng các tác phẩm tiêu biểu được thầy cô trưng bày.',
    icon: Frame,
    bgClass: 'bg-violet-50 hover:bg-violet-100/80 border-violet-200',
    iconBg: 'bg-violet-600 text-white',
  },
  {
    id: 'khu-vuc-6',
    num: '06',
    title: 'An Toàn Cùng AI',
    desc: 'Học quy tắc bảo mật và chơi trắc nghiệm sáng tạo trung thực.',
    icon: ShieldCheck,
    bgClass: 'bg-emerald-50 hover:bg-emerald-100/80 border-emerald-200',
    iconBg: 'bg-emerald-600 text-white',
  },
];

export const HeaderHero: React.FC<HeaderHeroProps> = ({
  user,
  isTeacher,
  hasApiKey,
  selectedModel,
  onOpenApiSettings,
  onSignIn,
  onSignOut,
  onNavigateSection,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLinkClick = (id: string) => {
    setMobileMenuOpen(false);
    onNavigateSection(id);
  };

  return (
    <>
      <header className="no-print sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 xl:gap-6">
          <a
            href="#top"
            className="inline-flex items-center gap-2 font-display text-base sm:text-lg font-bold tracking-tight text-sky-900 whitespace-nowrap shrink-0"
          >
            <img
              src="/assets/aistudio/logo_tr__ng_d8cf81b8.jpg"
              alt="Logo Trường Tiểu học Lê Kim Lăng"
              className="w-9 h-9 rounded-full object-contain bg-white border border-slate-200 shrink-0"
            />
            <span>TRỢ LÝ AI MĨ THUẬT</span>
          </a>

          <nav
            aria-label="Điều hướng 6 khu vực chính"
            className="hidden lg:flex items-center gap-3.5 xl:gap-5 text-sm font-medium text-slate-600"
          >
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleLinkClick(item.id)}
                className="hover:text-sky-700 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1"
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenApiSettings}
              title={`Thiết lập Gemini API Key & Model (${selectedModel})`}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors cursor-pointer shrink-0"
            >
              <span className="relative inline-flex items-center justify-center">
                <Settings className="w-4 h-4 text-slate-800" />
                <span
                  className={`absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full ${
                    hasApiKey ? 'bg-emerald-500' : 'bg-rose-600 animate-pulse'
                  }`}
                />
              </span>
              <span className="flex flex-col text-left leading-tight">
                <span className="text-[11px] sm:text-xs font-bold text-slate-900 whitespace-nowrap">
                  Settings (API Key)
                </span>
                <span className="text-[10px] sm:text-[11px] font-bold text-rose-600 whitespace-nowrap">
                  Lấy API key để sử dụng app
                </span>
              </span>
            </button>

            {user ? (
              <button
                type="button"
                onClick={onSignOut}
                title={`Đang đăng nhập: ${user.displayName || user.email || ''}`}
                className="inline-flex items-center gap-2 px-3 sm:px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-4 h-4 text-slate-600" />
                <span className="hidden sm:inline">{isTeacher ? 'Thoát Giáo viên' : 'Đăng xuất'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-2 px-3 sm:px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span className="hidden sm:inline">Đăng nhập Google</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Mở menu điều hướng"
              className="lg:hidden p-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-3 grid grid-cols-2 gap-2">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleLinkClick(item.id)}
                className="text-left px-3 py-2.5 rounded-xl text-sm font-medium text-slate-700 hover:bg-sky-50 hover:text-sky-800 transition-colors cursor-pointer"
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </header>

      <section id="top" className="no-print bg-gradient-to-b from-sky-50 via-white to-slate-50 pt-8 pb-12 border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-between bg-white border border-slate-200 rounded-3xl p-6 sm:p-10 shadow-sm">
              <div>
                <div className="flex items-center gap-4 mb-4">
                  <img
                    src="/assets/aistudio/logo_tr__ng_d8cf81b8.jpg"
                    alt="Logo Trường Tiểu học Lê Kim Lăng"
                    className="w-16 h-16 sm:w-20 sm:h-20 rounded-full object-contain bg-white border border-slate-200 p-0.5 shadow-sm shrink-0"
                  />
                  <div className="space-y-0.5">
                    <p className="text-xs sm:text-sm font-bold tracking-wide text-sky-700">
                      UBND Phường Hòa Xuân
                    </p>
                    <p className="text-sm sm:text-base font-extrabold tracking-wide text-sky-800">
                      Trường TH Lê Kim Lăng
                    </p>
                    <p className="text-xs sm:text-sm font-bold text-rose-600">
                      Dành cho học sinh lớp 5 và giáo viên mĩ thuật
                    </p>
                  </div>
                </div>
                <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-slate-900 leading-tight mb-4 [text-wrap:balance]">
                  TRỢ LÝ AI MĨ THUẬT
                </h1>
                <p className="text-lg sm:text-xl font-semibold text-orange-600 mb-4">
                  “Cùng sáng tạo – Cùng khám phá – Cùng tiến bộ với AI”
                </p>
                <p className="text-base text-slate-600 leading-relaxed max-w-2xl mb-8">
                  Người bạn đồng hành thân thiện giúp em tìm ý tưởng vẽ tranh độc đáo, thực hành từng bước tự tin và nhận lời góp ý chân thành từ cô giáo AI dựa trên chính bức tranh của em.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onNavigateSection('khu-vuc-4')}
                  className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-2xl bg-sky-600 hover:bg-sky-700 text-white font-semibold text-base shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ImagePlus className="w-5 h-5" />
                  <span>Gửi bài vẽ để AI góp ý</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateSection('khu-vuc-1')}
                  className="inline-flex items-center gap-2 px-5 py-3.5 rounded-2xl bg-amber-100 hover:bg-amber-200 text-amber-900 font-semibold text-base transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Bot className="w-5 h-5" />
                  <span>Bắt đầu khám phá</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
              <div className="relative rounded-3xl overflow-hidden border border-sky-200 bg-sky-100 min-h-[220px] flex items-end">
                <img
                  src="/src/assets/images/robot_art_mentor_1796780535676.jpg"
                  alt="Robot Trợ lý Mĩ thuật thân thiện của Trường Tiểu học Lê Kim Lăng"
                  referrerPolicy="no-referrer"
                  className="w-full h-64 lg:h-72 object-cover object-top"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/45 to-transparent p-5 text-white">
                  <p className="font-display font-bold text-lg">Robot Họa Sĩ Mĩ Thuật</p>
                  <p className="text-xs sm:text-sm text-sky-100">
                    Luôn lắng nghe, khen ngợi nét riêng và gợi ý nhẹ nhàng cho từng bức tranh.
                  </p>
                </div>
              </div>

              <div className="relative rounded-3xl overflow-hidden border border-amber-200 bg-amber-50 min-h-[150px] hidden sm:block">
                <img
                  src="/src/assets/images/hero_art_studio_1796780534590.jpg"
                  alt="Góc bàn học Mĩ thuật tiểu học với màu nước và bút chì màu"
                  referrerPolicy="no-referrer"
                  className="w-full h-40 object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/80 via-slate-950/35 to-transparent p-4 text-white">
                  <p className="text-sm font-semibold">Xưởng sáng tạo lớp 5 · An toàn &amp; Trung thực</p>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {QUICK_AREAS.map((area) => {
              const Icon = area.icon;
              return (
                <button
                  key={area.id}
                  type="button"
                  onClick={() => onNavigateSection(area.id)}
                  className={`text-left p-5 rounded-2xl border transition-all duration-150 flex items-start gap-4 cursor-pointer ${area.bgClass}`}
                >
                  <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${area.iconBg}`}>
                    <Icon className="w-6 h-6" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-mono-num text-xs font-semibold text-slate-500 mb-0.5">
                      Khu vực {area.num}
                    </p>
                    <h2 className="font-display text-base font-bold text-slate-900 mb-1">
                      {area.title}
                    </h2>
                    <p className="text-sm text-slate-600 leading-snug">{area.desc}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
};
