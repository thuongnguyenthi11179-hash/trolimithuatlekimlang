import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Expand,
  Frame,
  GraduationCap,
  ImagePlus,
  Loader2,
  LockKeyhole,
  RefreshCw,
  Trash2,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import {
  BOOTSTRAPPED_TEACHER_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  fileToDataUrl,
  isAllowedImageFile,
  prepareArtworkFromDataUrl,
  type PreparedArtworkImages,
} from '../lib/imageUtils';
import {
  deleteLocalGalleryItem,
  getLocalGalleryItems,
  saveLocalGalleryItem,
  type LocalGalleryItem,
} from '../lib/localGalleryStorage';
import {
  GRADE_LEVELS,
  SUGGESTED_TOPICS,
  type ArtworkSubmissionDoc,
  type GalleryArtworkDoc,
  type GradeLevel,
} from '../types/art';

interface Zone5GalleryProps {
  user: User | null;
  authReady: boolean;
  isTeacher: boolean;
  refreshSignal: number;
  onSignIn: () => Promise<void>;
  onSwitchAccount: () => Promise<void>;
  onOpenTeacherMode: () => void;
}

interface ExhibitionCardItem {
  id: string;
  submissionId?: string;
  artworkTitle: string;
  topic: string;
  gradeLevel: GradeLevel;
  classLabel: string;
  displayAuthor: string;
  curatorIntro: string;
  thumbnailDataUrl: string;
  totalScore: number;
  isDemoSample?: boolean;
  isLocalUpload?: boolean;
}

const CLUB_SAMPLE_WORKS: ExhibitionCardItem[] = [
  {
    id: 'sample_club_1',
    artworkTitle: 'Vườn hoa nắng mai của Câu lạc bộ',
    topic: 'Thiên nhiên quanh em',
    gradeLevel: 'Lớp 5',
    classLabel: 'Mẫu CLB',
    displayAuthor: 'Tư liệu minh họa CLB Mĩ thuật',
    curatorIntro:
      'Bức tranh minh họa cách phối màu nước tươi sáng, bố cục đường chân trời mềm mại và các mảng hoa rực rỡ.',
    thumbnailDataUrl: '/src/assets/images/guide_color_finish_1796780536861.jpg',
    totalScore: 9.5,
    isDemoSample: true,
  },
  {
    id: 'sample_club_2',
    artworkTitle: 'Góc bàn sáng tạo buổi sáng',
    topic: 'Ngôi trường mơ ước',
    gradeLevel: 'Lớp 5',
    classLabel: 'Mẫu CLB',
    displayAuthor: 'Tư liệu minh họa CLB Mĩ thuật',
    curatorIntro:
      'Không gian trưng bày mẫu giới thiệu góc học tập đầy màu sắc, khuyến khích học sinh sáng tạo theo cảm nhận riêng.',
    thumbnailDataUrl: '/src/assets/images/hero_art_studio_1796780534590.jpg',
    totalScore: 9.0,
    isDemoSample: true,
  },
];

function sanitizeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`;
}

function formatClassLabel(rawClass: string): string {
  const cleaned = rawClass.trim();
  if (!cleaned) return 'Lớp học';
  return cleaned.toLowerCase().startsWith('lớp') ? cleaned : `Lớp ${cleaned}`;
}

export const Zone5Gallery: React.FC<Zone5GalleryProps> = ({
  user,
  authReady,
  isTeacher,
  refreshSignal,
  onOpenTeacherMode,
}) => {
  const [galleryItems, setGalleryItems] = useState<GalleryArtworkDoc[]>([]);
  const [localGalleryItems, setLocalGalleryItems] = useState<LocalGalleryItem[]>([]);
  const [pendingSubmissions, setPendingSubmissions] = useState<ArtworkSubmissionDoc[]>([]);
  const [myPendingSubmissions, setMyPendingSubmissions] = useState<ArtworkSubmissionDoc[]>([]);
  const [loadingPending, setLoadingPending] = useState(false);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [selectedGrade, setSelectedGrade] = useState<string>('Tất cả');
  const [selectedTopic, setSelectedTopic] = useState<string>('Tất cả');
  const [zoomItem, setZoomItem] = useState<ExhibitionCardItem | null>(null);

  // Upload modal state
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [studentName, setStudentName] = useState('');
  const [className, setClassName] = useState('5A');
  const [gradeLevel, setGradeLevel] = useState<GradeLevel>('Lớp 5');
  const [lessonTitle, setLessonTitle] = useState('');
  const [topic, setTopic] = useState('Thiên nhiên quanh em');
  const [curatorIntro, setCuratorIntro] = useState('');
  const [consentChecked, setConsentChecked] = useState(true);
  const [preparedUpload, setPreparedUpload] = useState<PreparedArtworkImages | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadGallery = useCallback(async () => {
    try {
      const localList = await getLocalGalleryItems();
      setLocalGalleryItems(localList);
    } catch (localErr) {
      console.warn('Could not load local gallery items:', localErr);
    }

    try {
      const q = query(collection(db, 'gallery'), orderBy('createdAt', 'desc'), limit(30));
      const snap = await getDocs(q);
      const list = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<GalleryArtworkDoc, 'id'>),
      }));
      setGalleryItems(list);
    } catch (err) {
      console.warn('Could not load cloud gallery items (continuing with local gallery):', err);
    }
  }, []);

  const loadPendingSubmissions = useCallback(async () => {
    if (!authReady || !user) {
      setPendingSubmissions([]);
      setMyPendingSubmissions([]);
      return;
    }

    const publishedIds = new Set(galleryItems.map((g) => g.submissionId));

    if (isTeacher) {
      setLoadingPending(true);
      try {
        const q = query(collection(db, 'submissions'), orderBy('createdAt', 'desc'), limit(30));
        const snap = await getDocs(q);
        const pending = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ArtworkSubmissionDoc, 'id'>),
          }))
          .filter(
            (sub) =>
              sub.hasImageConsent &&
              Boolean(sub.thumbnailDataUrl) &&
              !publishedIds.has(sub.id)
          );
        setPendingSubmissions(pending);
        setMyPendingSubmissions([]);
      } catch (err) {
        console.warn('Could not load teacher pending submissions:', err);
      } finally {
        setLoadingPending(false);
      }
      return;
    }

    if (user.emailVerified) {
      setLoadingPending(true);
      try {
        const q = query(
          collection(db, 'submissions'),
          where('ownerId', '==', user.uid),
          limit(20)
        );
        const snap = await getDocs(q);
        const mine = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ArtworkSubmissionDoc, 'id'>),
          }))
          .filter(
            (sub) =>
              sub.hasImageConsent &&
              Boolean(sub.thumbnailDataUrl) &&
              !publishedIds.has(sub.id)
          );
        setMyPendingSubmissions(mine);
        setPendingSubmissions([]);
      } catch (err) {
        console.warn('Could not load student pending submissions:', err);
      } finally {
        setLoadingPending(false);
      }
    }
  }, [authReady, user, isTeacher, galleryItems]);

  useEffect(() => {
    loadGallery();
  }, [loadGallery, refreshSignal]);

  useEffect(() => {
    loadPendingSubmissions();
  }, [loadPendingSubmissions]);

  const handleRemoveFromGallery = async (item: ExhibitionCardItem) => {
    if (item.isDemoSample) return;
    if (!item.isLocalUpload && !isTeacher) return;

    const confirmed = window.confirm(
      `Bạn có chắc muốn gỡ tác phẩm "${item.artworkTitle}" khỏi Không gian Nghệ thuật không?`
    );
    if (!confirmed) return;

    if (item.isLocalUpload) {
      try {
        await deleteLocalGalleryItem(item.id);
      } catch (err) {
        console.warn('Failed to delete local gallery item:', err);
      }
      setLocalGalleryItems((prev) => prev.filter((x) => x.id !== item.id));
    }

    if (isTeacher && galleryItems.some((g) => g.id === item.id)) {
      try {
        await deleteDoc(doc(db, 'gallery', item.id));
        setGalleryItems((prev) => prev.filter((x) => x.id !== item.id));
      } catch (err) {
        console.warn('Failed to delete cloud gallery item:', err);
      }
    }

    if (zoomItem?.id === item.id) setZoomItem(null);
  };

  const handleSelectImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);

    if (!isAllowedImageFile(file)) {
      setUploadError('Định dạng ảnh chưa đúng. Vui lòng chọn tệp JPG, JPEG, PNG hoặc WEBP.');
      return;
    }

    try {
      const rawUrl = await fileToDataUrl(file);
      const prepared = await prepareArtworkFromDataUrl(rawUrl);
      setPreparedUpload(prepared);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Không thể đọc tệp ảnh đã chọn.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const resetUploadForm = () => {
    setStudentName('');
    setClassName('5A');
    setGradeLevel('Lớp 5');
    setLessonTitle('');
    setTopic('Thiên nhiên quanh em');
    setCuratorIntro('');
    setConsentChecked(true);
    setPreparedUpload(null);
    setUploadError(null);
  };

  const handleSubmitUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);
    setUploadSuccess(null);

    const cleanStudent = studentName.trim();
    const cleanClass = className.trim();
    const cleanLesson = lessonTitle.trim();
    const cleanTopic = topic.trim() || cleanLesson;

    if (!cleanStudent) {
      setUploadError('Vui lòng nhập họ và tên học sinh.');
      return;
    }
    if (!cleanClass) {
      setUploadError('Vui lòng nhập lớp của học sinh (ví dụ: 5A).');
      return;
    }
    if (!cleanLesson) {
      setUploadError('Vui lòng nhập tên bài học / tên tác phẩm.');
      return;
    }
    if (!preparedUpload) {
      setUploadError('Vui lòng chọn ảnh bài vẽ từ thiết bị.');
      return;
    }
    if (!consentChecked) {
      setUploadError('Cần xác nhận sự đồng ý của học sinh / phụ huynh trước khi tải bài lên.');
      return;
    }

    setUploading(true);
    const subId = sanitizeId('sub');
    const galId = sanitizeId('gal');
    const formattedClass = formatClassLabel(cleanClass);

    try {
      const introText =
        curatorIntro.trim() ||
        `Sản phẩm bài học "${cleanLesson}" do em ${cleanStudent} (${formattedClass}) thực hiện.`;

      const newLocalItem: LocalGalleryItem = {
        id: galId,
        submissionId: subId,
        artworkTitle: cleanLesson.slice(0, 120),
        topic: cleanTopic.slice(0, 120),
        gradeLevel,
        classLabel: formattedClass.slice(0, 40),
        displayAuthor: `${cleanStudent} · ${formattedClass}`.slice(0, 60),
        curatorIntro: introText.slice(0, 500),
        thumbnailDataUrl: preparedUpload.previewDataUrl,
        totalScore: 0,
        createdAtMs: Date.now(),
        isLocalUpload: true,
      };

      // Always save directly to local browser gallery (works without Google login)
      await saveLocalGalleryItem(newLocalItem, preparedUpload.thumbnailDataUrl);
      setLocalGalleryItems((prev) => [newLocalItem, ...prev.filter((item) => item.id !== galId)]);

      // Ensure the newly uploaded artwork is immediately visible under active filters
      if (selectedGrade !== 'Tất cả' && selectedGrade !== gradeLevel) {
        setSelectedGrade('Tất cả');
      }
      if (selectedTopic !== 'Tất cả' && selectedTopic !== cleanTopic) {
        setSelectedTopic('Tất cả');
      }

      // Optional best-effort cloud sync when already signed in as verified Teacher
      if (isTeacher && user && user.emailVerified) {
        try {
          await setDoc(doc(db, 'submissions', subId), {
            ownerId: user.uid,
            studentName: cleanStudent.slice(0, 80),
            className: cleanClass.slice(0, 30),
            gradeLevel,
            artworkTitle: cleanLesson.slice(0, 120),
            topic: cleanTopic.slice(0, 120),
            studentNote: 'Tải lên từ Không gian Nghệ thuật',
            hasImageConsent: true,
            thumbnailDataUrl: preparedUpload.thumbnailDataUrl,
            aiGeneralComment: introText.slice(0, 1500),
            aiStrengths: [],
            aiImprovements: [],
            aiSuggestionComposition: '',
            aiSuggestionColor: '',
            aiSuggestionDetail: '',
            aiEncouragement: '',
            scoreContentIdeas: 0,
            scoreComposition: 0,
            scoreLinesShapes: 0,
            scoreColor: 0,
            scoreCreativityCompletion: 0,
            scoreTotal: 0,
            teacherComment: '',
            teacherName: '',
            status: 'ai_reviewed',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          await setDoc(doc(db, 'gallery', galId), {
            submissionId: subId,
            artworkTitle: cleanLesson.slice(0, 120),
            topic: cleanTopic.slice(0, 120),
            gradeLevel,
            classLabel: formattedClass.slice(0, 40),
            displayAuthor: `${cleanStudent} · ${formattedClass}`.slice(0, 60),
            curatorIntro: introText.slice(0, 500),
            thumbnailDataUrl: preparedUpload.thumbnailDataUrl,
            totalScore: 0,
            publishedByUid: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          await loadGallery();
        } catch (cloudErr) {
          console.warn('Cloud sync skipped (artwork saved locally):', cloudErr);
        }
      }

      setUploadSuccess(
        `Đã tải và trưng bày bài "${cleanLesson}" của em ${cleanStudent} (${formattedClass}) lên Không gian Nghệ thuật!`
      );
      resetUploadForm();
      setUploadModalOpen(false);
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : 'Không thể lưu ảnh bài vẽ. Vui lòng thử lại với ảnh dung lượng nhỏ hơn.'
      );
    } finally {
      setUploading(false);
    }
  };

  const handleApprovePendingToGallery = async (sub: ArtworkSubmissionDoc) => {
    if (!isTeacher || !user) return;
    const galId = sanitizeId('gal');
    const galPath = `gallery/${galId}`;
    const formattedClass = formatClassLabel(sub.className);
    setApprovingId(sub.id);
    try {
      await setDoc(doc(db, 'gallery', galId), {
        submissionId: sub.id,
        artworkTitle: sub.artworkTitle.slice(0, 120),
        topic: sub.topic.slice(0, 120),
        gradeLevel: sub.gradeLevel,
        classLabel: formattedClass.slice(0, 40),
        displayAuthor: `${sub.studentName} · ${formattedClass}`.slice(0, 60),
        curatorIntro: (
          sub.aiGeneralComment ||
          `Sản phẩm bài học "${sub.artworkTitle}" của em ${sub.studentName} (${formattedClass}).`
        ).slice(0, 500),
        thumbnailDataUrl: sub.thumbnailDataUrl,
        totalScore: sub.scoreTotal > 0 ? sub.scoreTotal : 10,
        publishedByUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await loadGallery();
      setUploadSuccess(`Đã duyệt trưng bày bài "${sub.artworkTitle}" của em ${sub.studentName}!`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, galPath);
    } finally {
      setApprovingId(null);
    }
  };

  const allUploadedItems: ExhibitionCardItem[] = useMemo(() => {
    const seenIds = new Set<string>();
    const seenSubmissionIds = new Set<string>();
    const merged: ExhibitionCardItem[] = [];

    for (const item of localGalleryItems) {
      seenIds.add(item.id);
      if (item.submissionId) seenSubmissionIds.add(item.submissionId);
      merged.push(item);
    }

    for (const item of galleryItems) {
      if (seenIds.has(item.id)) continue;
      if (item.submissionId && seenSubmissionIds.has(item.submissionId)) continue;
      seenIds.add(item.id);
      merged.push(item);
    }

    return merged;
  }, [localGalleryItems, galleryItems]);

  const combinedItems: ExhibitionCardItem[] = useMemo(() => {
    if (allUploadedItems.length > 0) return allUploadedItems;
    return CLUB_SAMPLE_WORKS;
  }, [allUploadedItems]);

  const availableTopics = useMemo(() => {
    const set = new Set<string>(combinedItems.map((i) => i.topic));
    return ['Tất cả', ...Array.from(set)];
  }, [combinedItems]);

  const filteredItems = useMemo(() => {
    return combinedItems.filter((item) => {
      const matchGrade = selectedGrade === 'Tất cả' || item.gradeLevel === selectedGrade;
      const matchTopic = selectedTopic === 'Tất cả' || item.topic === selectedTopic;
      return matchGrade && matchTopic;
    });
  }, [combinedItems, selectedGrade, selectedTopic]);

  return (
    <section id="khu-vuc-5" className="no-print py-14 bg-violet-50/40 border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-violet-700 mb-1">
              Khu vực 5 · Triển lãm sản phẩm tiêu biểu được Giáo viên phê duyệt
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
              Trưng Bày Không Gian Nghệ Thuật
            </h2>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-white border border-violet-200 text-xs text-slate-600 max-w-sm">
              <LockKeyhole className="w-4 h-4 text-violet-700 shrink-0 mt-0.5" />
              <span>
                Tải ảnh bài vẽ trực tiếp lên Không gian Nghệ thuật không cần đăng nhập Google; chỉ đăng khi có sự đồng ý.
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setUploadError(null);
                setUploadModalOpen(true);
              }}
              className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-violet-600 hover:bg-violet-700 text-white font-bold text-sm shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Tải bài lên</span>
            </button>
          </div>
        </div>

        {uploadSuccess && (
          <div className="mb-6 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>{uploadSuccess}</span>
            </div>
            <button
              type="button"
              onClick={() => setUploadSuccess(null)}
              className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Teacher Management Panel OR Student Pending View & Teacher Access Guide */}
        {isTeacher ? (
          <div className="mb-6 bg-white border-2 border-violet-300 rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <UserCheck className="w-5 h-5 text-violet-700 shrink-0 mt-0.5" />
                <div>
                  <p className="font-display text-sm sm:text-base font-bold text-violet-950">
                    Quản lý bài học sinh nộp chờ Giáo viên duyệt ({pendingSubmissions.length})
                  </p>
                  <p className="text-xs text-slate-600">
                    Đang đăng nhập quyền Giáo viên ({user?.email}). Bấm <strong>Duyệt trưng bày</strong> để đưa tranh học sinh lên Không gian Nghệ thuật bên dưới.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={loadPendingSubmissions}
                  disabled={loadingPending}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingPending ? 'animate-spin' : ''}`} />
                  <span>Làm mới</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenTeacherMode}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                >
                  <GraduationCap className="w-3.5 h-3.5" />
                  <span>Chế độ Giáo viên (Khu vực 4)</span>
                </button>
              </div>
            </div>

            {loadingPending ? (
              <div className="py-4 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Đang tải danh sách bài học sinh đã nộp...</span>
              </div>
            ) : pendingSubmissions.length === 0 ? (
              <div className="p-3.5 rounded-xl bg-violet-50/50 border border-violet-100 text-xs text-slate-600">
                Hiện không có bài mới nào chờ duyệt trưng bày. Tất cả bài học sinh gửi có sự đồng ý ảnh sẽ hiện ngay tại đây hoặc trong <strong>Khu vực 4 → Chế độ Giáo viên</strong>.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {pendingSubmissions.map((sub) => (
                  <div
                    key={sub.id}
                    className="p-3 rounded-xl bg-violet-50/60 border border-violet-200 flex items-center gap-3"
                  >
                    <img
                      src={sub.thumbnailDataUrl}
                      alt={sub.artworkTitle}
                      className="w-16 h-16 rounded-lg object-cover border border-violet-200 shrink-0 bg-white"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-slate-900 truncate">{sub.artworkTitle}</p>
                      <p className="text-xs text-slate-700 truncate">
                        {sub.studentName} · {formatClassLabel(sub.className)}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {sub.gradeLevel} · {sub.topic}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={approvingId === sub.id}
                      onClick={() => handleApprovePendingToGallery(sub)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {approvingId === sub.id && <Loader2 className="w-3 h-3 animate-spin" />}
                      <span>Duyệt trưng bày</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="mb-6 space-y-4">
            {user && myPendingSubmissions.length > 0 && (
              <div className="bg-white border border-amber-200 rounded-2xl p-4 sm:p-5 space-y-3 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                    <p className="font-display text-sm font-bold text-slate-900">
                      Bài em vừa tải lên đang chờ Giáo viên duyệt ({myPendingSubmissions.length})
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={loadPendingSubmissions}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 hover:underline cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingPending ? 'animate-spin' : ''}`} />
                    <span>Làm mới</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {myPendingSubmissions.map((sub) => (
                    <div
                      key={sub.id}
                      className="p-3 rounded-xl bg-amber-50/60 border border-amber-200 flex items-center gap-3"
                    >
                      <img
                        src={sub.thumbnailDataUrl}
                        alt={sub.artworkTitle}
                        className="w-16 h-16 rounded-lg object-cover border border-amber-200 shrink-0 bg-white"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-slate-900 truncate">
                          {sub.artworkTitle}
                        </p>
                        <p className="text-xs text-slate-700 truncate">
                          {sub.studentName} · {formatClassLabel(sub.className)}
                        </p>
                        <span className="inline-block mt-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[11px] font-semibold">
                          Chờ Giáo viên duyệt
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="bg-white border border-violet-200 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Upload className="w-5 h-5 text-violet-700 shrink-0 mt-0.5" />
                <div className="text-xs sm:text-sm text-slate-700 space-y-1">
                  <p className="font-bold text-slate-900">
                    Tải bài vẽ trưng bày ngay — không cần đăng nhập Google
                  </p>
                  <p>
                    Thầy cô và học sinh có thể bấm nút <strong>Tải bài lên</strong> để đăng ảnh tác phẩm hiển thị trực tiếp tại Không gian Nghệ thuật này. Đăng nhập tài khoản Giáo viên ({BOOTSTRAPPED_TEACHER_EMAIL}) là tùy chọn nếu muốn đồng bộ hoặc duyệt bài nộp từ <strong>Khu vực 4</strong>.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setUploadError(null);
                    setUploadModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Tải ảnh lên ngay</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenTeacherMode}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  <GraduationCap className="w-3.5 h-3.5" />
                  <span>Mở Chế độ Giáo viên</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Exhibition filters by Grade & Topic */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 mb-8 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-500 mr-1 whitespace-nowrap">
              Triển lãm theo khối:
            </span>
            {['Tất cả', ...GRADE_LEVELS].map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setSelectedGrade(g)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedGrade === g
                    ? 'bg-violet-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {g}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label htmlFor="gallery-topic-filter" className="text-xs font-bold text-slate-500 whitespace-nowrap">
              Theo chủ đề:
            </label>
            <select
              id="gallery-topic-filter"
              value={selectedTopic}
              onChange={(e) => setSelectedTopic(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
            >
              {availableTopics.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>

        {allUploadedItems.length === 0 && (
          <p className="text-xs sm:text-sm text-violet-900 mb-5 font-medium">
            Chưa có bài vẽ học sinh nào được tải lên — hãy nhấn nút <strong>Tải bài lên</strong> để trưng bày tranh ngay, hoặc tham khảo các tranh mẫu của Câu lạc bộ Mĩ thuật bên dưới.
          </p>
        )}

        {filteredItems.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-3xl p-10 text-center">
            <Frame className="w-10 h-10 text-slate-400 mx-auto mb-3" />
            <p className="font-semibold text-slate-800">
              Chưa có tác phẩm nào thuộc bộ lọc đã chọn.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredItems.map((item) => (
              <article
                key={item.id}
                className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm flex flex-col justify-between"
              >
                <div>
                  <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden group">
                    <img
                      src={item.thumbnailDataUrl}
                      alt={item.artworkTitle}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <button
                      type="button"
                      onClick={() => setZoomItem(item)}
                      aria-label={`Phóng to tác phẩm ${item.artworkTitle}`}
                      className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900/80 hover:bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Expand className="w-3.5 h-3.5" />
                      <span>Phóng to</span>
                    </button>
                  </div>

                  <div className="p-5">
                    <p className="text-xs text-slate-500 mb-1">
                      {item.gradeLevel} · {item.classLabel} · Chủ đề: {item.topic}
                    </p>
                    <h3 className="font-display text-lg font-bold text-slate-900 mb-1.5">
                      {item.artworkTitle}
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed mb-3">
                      {item.curatorIntro}
                    </p>
                  </div>
                </div>

                <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">{item.displayAuthor}</span>
                  <div className="flex items-center gap-3">
                    {item.totalScore > 0 && (
                      <span className="font-mono-num font-bold text-violet-700">
                        {item.totalScore} / 10 điểm
                      </span>
                    )}
                    {!item.isDemoSample && (item.isLocalUpload || isTeacher) && (
                      <button
                        type="button"
                        onClick={() => handleRemoveFromGallery(item)}
                        title="Gỡ khỏi trưng bày"
                        className="text-rose-600 hover:text-rose-800 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Upload Artwork Modal */}
      {uploadModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white z-10">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Tải bài lên Không gian Nghệ thuật
                </h3>
                <p className="text-xs text-slate-500">
                  Điền thông tin tên học sinh, lớp, tên bài học và chọn ảnh để trưng bày ngay (không cần đăng nhập Google).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUploadModalOpen(false)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitUpload} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="gal-student-name" className="block text-sm font-semibold text-slate-800 mb-1">
                    Họ và tên học sinh *
                  </label>
                  <input
                    id="gal-student-name"
                    type="text"
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    maxLength={80}
                    placeholder="Ví dụ: Trần Bảo Ngọc"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="gal-class" className="block text-sm font-semibold text-slate-800 mb-1">
                      Lớp *
                    </label>
                    <input
                      id="gal-class"
                      type="text"
                      value={className}
                      onChange={(e) => setClassName(e.target.value)}
                      maxLength={30}
                      placeholder="5A"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
                    />
                  </div>
                  <div>
                    <label htmlFor="gal-grade" className="block text-sm font-semibold text-slate-800 mb-1">
                      Khối lớp *
                    </label>
                    <select
                      id="gal-grade"
                      value={gradeLevel}
                      onChange={(e) => setGradeLevel(e.target.value as GradeLevel)}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                    >
                      {GRADE_LEVELS.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="gal-lesson-title" className="block text-sm font-semibold text-slate-800 mb-1">
                    Tên bài học / Tên tác phẩm *
                  </label>
                  <input
                    id="gal-lesson-title"
                    type="text"
                    value={lessonTitle}
                    onChange={(e) => setLessonTitle(e.target.value)}
                    maxLength={120}
                    placeholder="Ví dụ: Ngôi trường mơ ước"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
                  />
                </div>
                <div>
                  <label htmlFor="gal-topic" className="block text-sm font-semibold text-slate-800 mb-1">
                    Chủ đề Mĩ thuật
                  </label>
                  <input
                    id="gal-topic"
                    type="text"
                    list="gal-topic-suggestions"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    maxLength={120}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
                  />
                  <datalist id="gal-topic-suggestions">
                    {SUGGESTED_TOPICS.map((t) => (
                      <option key={t} value={t} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div>
                <label htmlFor="gal-intro" className="block text-sm font-semibold text-slate-800 mb-1">
                  Lời giới thiệu ngắn về bài vẽ (không bắt buộc)
                </label>
                <textarea
                  id="gal-intro"
                  rows={2}
                  value={curatorIntro}
                  onChange={(e) => setCuratorIntro(e.target.value)}
                  maxLength={500}
                  placeholder="Chia sẻ ngắn gọn điều em tâm đắc trong bức tranh..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  Ảnh bài vẽ (JPG, PNG, WEBP) *
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  onChange={handleSelectImageFile}
                  className="hidden"
                />
                {preparedUpload ? (
                  <div className="space-y-2.5">
                    <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-50 p-2">
                      <img
                        src={preparedUpload.previewDataUrl}
                        alt="Xem trước bài vẽ tải lên"
                        className="w-full max-h-56 object-contain rounded-xl mx-auto"
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="text-xs font-semibold text-violet-700 hover:underline cursor-pointer"
                      >
                        Chọn ảnh khác
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreparedUpload(null)}
                        className="text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                      >
                        Xóa ảnh
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full rounded-2xl border border-dashed border-violet-300 bg-violet-50/60 hover:bg-violet-50 p-6 text-center transition-colors cursor-pointer"
                  >
                    <ImagePlus className="w-8 h-8 text-violet-600 mx-auto mb-2" />
                    <p className="text-sm font-semibold text-violet-900">
                      Nhấn để chọn ảnh bài vẽ từ máy hoặc điện thoại
                    </p>
                    <p className="text-xs text-slate-500 mt-1">Hỗ trợ JPG, JPEG, PNG, WEBP</p>
                  </button>
                )}
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentChecked}
                  onChange={(e) => setConsentChecked(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-violet-600 shrink-0"
                />
                <span>
                  Xác nhận đã có sự đồng ý của học sinh / phụ huynh để lưu ảnh bài vẽ và trưng bày tại Không gian Nghệ thuật của trường.
                </span>
              </label>

              {uploadError && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{uploadError}</span>
                </div>
              )}

              <div className="pt-2 flex flex-wrap items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setUploadModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
                >
                  {uploading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                  <span>
                    {uploading ? 'Đang tải bài lên...' : 'Đăng lên Không gian Nghệ thuật'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Lightbox Zoom Modal */}
      {zoomItem && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-3xl w-full overflow-hidden shadow-2xl border border-slate-200">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  {zoomItem.artworkTitle}
                </h3>
                <p className="text-xs text-slate-500">
                  {zoomItem.displayAuthor} · {zoomItem.gradeLevel} · Chủ đề: {zoomItem.topic}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setZoomItem(null)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 bg-slate-50">
              <img
                src={zoomItem.thumbnailDataUrl}
                alt={zoomItem.artworkTitle}
                referrerPolicy="no-referrer"
                className="w-full max-h-[65vh] object-contain rounded-2xl mx-auto"
              />
              <p className="mt-4 text-sm text-slate-700 leading-relaxed">
                {zoomItem.curatorIntro}
              </p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
