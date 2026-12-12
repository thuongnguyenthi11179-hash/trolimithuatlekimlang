import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  AlertCircle,
  Bot,
  Camera,
  CheckCircle2,
  Download,
  FileCheck2,
  Frame,
  GraduationCap,
  ImagePlus,
  Loader2,
  LogIn,
  Printer,
  RefreshCw,
  Save,
  ShieldAlert,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { AiProcessStatus, type ProcessStepItem } from './AiProcessStatus';
import type { FallbackModelId, GeminiModelId } from '../lib/aiConfig';
import {
  GeminiApiFailureError,
  MissingApiKeyError,
  analyzeDrawing,
  type ModelAttemptInfo,
} from '../lib/geminiService';
import { BOOTSTRAPPED_TEACHER_EMAIL, db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  downloadReportHtml,
  fileToDataUrl,
  isAllowedImageFile,
  prepareArtworkFromDataUrl,
  type PreparedArtworkImages,
} from '../lib/imageUtils';
import {
  GRADE_LEVELS,
  SUGGESTED_TOPICS,
  type ArtworkSubmissionDoc,
  type DrawingAnalysisResult,
  type GradeLevel,
} from '../types/art';

interface Zone4ReviewProps {
  apiKey: string;
  selectedModel: GeminiModelId;
  onOpenApiSettings: () => void;
  user: User | null;
  authReady: boolean;
  isTeacher: boolean;
  presetTopic?: string;
  presetGrade?: GradeLevel;
  triggerCameraSignal?: number;
  openTeacherModeSignal?: number;
  onSignIn: () => Promise<void>;
  onSwitchAccount: () => Promise<void>;
  onGalleryUpdated: () => void;
}

const RUBRIC_CRITERIA = [
  { key: 'contentIdeas', label: 'Nội dung, ý tưởng', max: 2 },
  { key: 'composition', label: 'Bố cục', max: 2 },
  { key: 'linesShapes', label: 'Hình ảnh, đường nét', max: 2 },
  { key: 'color', label: 'Màu sắc', max: 2 },
  { key: 'creativityCompletion', label: 'Sự sáng tạo và hoàn thiện', max: 2 },
] as const;

function sanitizeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`;
}

export const Zone4Review: React.FC<Zone4ReviewProps> = ({
  apiKey,
  selectedModel,
  onOpenApiSettings,
  user,
  authReady,
  isTeacher,
  presetTopic,
  presetGrade,
  triggerCameraSignal,
  openTeacherModeSignal,
  onSignIn,
  onSwitchAccount,
  onGalleryUpdated,
}) => {
  const [mode, setMode] = useState<'student' | 'teacher'>('student');

  // Student form fields
  const [studentName, setStudentName] = useState('');
  const [className, setClassName] = useState('5A');
  const [gradeLevel, setGradeLevel] = useState<GradeLevel>(presetGrade || 'Lớp 5');
  const [artworkTitle, setArtworkTitle] = useState('');
  const [topic, setTopic] = useState(presetTopic || 'Ngôi trường mơ ước');
  const [studentNote, setStudentNote] = useState('');
  const [hasImageConsent, setHasImageConsent] = useState(false);

  // Image & Camera state
  const [preparedImages, setPreparedImages] = useState<PreparedArtworkImages | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedPreview, setCapturedPreview] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const resultPanelRef = useRef<HTMLDivElement | null>(null);

  // AI Analysis state
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState(0);
  const [analysisStatus, setAnalysisStatus] = useState<'idle' | 'running' | 'success' | 'error'>('idle');
  const [analysisAttemptInfo, setAnalysisAttemptInfo] = useState<ModelAttemptInfo | null>(null);
  const [analysisUsedModel, setAnalysisUsedModel] = useState<FallbackModelId | null>(null);
  const [analysisValidationError, setAnalysisValidationError] = useState<string | null>(null);
  const [analysisApiError, setAnalysisApiError] = useState<string | null>(null);
  const [analysisFailedAttempts, setAnalysisFailedAttempts] = useState<
    { model: FallbackModelId; error: string }[]
  >([]);
  const [analysisResult, setAnalysisResult] = useState<DrawingAnalysisResult | null>(null);

  // Saving state
  const [savingSubmission, setSavingSubmission] = useState(false);
  const [savedSubmissionId, setSavedSubmissionId] = useState<string | null>(null);
  const [saveFeedbackMsg, setSaveFeedbackMsg] = useState<string | null>(null);

  // Student's own previous submissions
  const [mySubmissions, setMySubmissions] = useState<ArtworkSubmissionDoc[]>([]);

  // Teacher mode state
  const [teacherSubmissions, setTeacherSubmissions] = useState<ArtworkSubmissionDoc[]>([]);
  const [loadingTeacherList, setLoadingTeacherList] = useState(false);
  const [selectedSubmission, setSelectedSubmission] = useState<ArtworkSubmissionDoc | null>(null);
  const [editGeneralComment, setEditGeneralComment] = useState('');
  const [editTeacherComment, setEditTeacherComment] = useState('');
  const [editTeacherName, setEditTeacherName] = useState('');
  const [editScores, setEditScores] = useState({
    contentIdeas: 0,
    composition: 0,
    linesShapes: 0,
    color: 0,
    creativityCompletion: 0,
  });
  const [confirmingTeacher, setConfirmingTeacher] = useState(false);
  const [teacherActionMsg, setTeacherActionMsg] = useState<string | null>(null);

  // Publish to gallery modal/panel state
  const [galleryDisplayAuthor, setGalleryDisplayAuthor] = useState('');
  const [galleryCuratorIntro, setGalleryCuratorIntro] = useState('');
  const [publishingGallery, setPublishingGallery] = useState(false);

  useEffect(() => {
    if (presetTopic) setTopic(presetTopic);
    if (presetGrade) setGradeLevel(presetGrade);
  }, [presetTopic, presetGrade]);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  const openCamera = useCallback(async () => {
    setCameraError(null);
    setCapturedPreview(null);
    setCameraOpen(true);
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Trình duyệt hiện tại không hỗ trợ mở camera trực tiếp.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch (err) {
      setCameraError(
        err instanceof Error
          ? `Không thể truy cập camera (${err.message}). Em hãy cấp quyền camera hoặc dùng nút "Tải ảnh bài vẽ lên" nhé.`
          : 'Không thể mở camera trên thiết bị này.'
      );
    }
  }, []);

  useEffect(() => {
    if (triggerCameraSignal && triggerCameraSignal > 0) {
      setMode('student');
      openCamera();
    }
  }, [triggerCameraSignal, openCamera]);

  useEffect(() => {
    if (openTeacherModeSignal && openTeacherModeSignal > 0) {
      setMode('teacher');
    }
  }, [openTeacherModeSignal]);

  useEffect(() => {
    return () => {
      stopCameraStream();
    };
  }, [stopCameraStream]);

  // Animated progress bar while Gemini Vision analyzes (never reaches 100% until real success)
  useEffect(() => {
    if (!analyzing) {
      return;
    }
    setAnalysisProgress((prev) => (prev < 30 ? 30 : prev));
    const interval = window.setInterval(() => {
      setAnalysisProgress((prev) => (prev < 88 ? prev + 5 : prev));
    }, 650);
    return () => window.clearInterval(interval);
  }, [analyzing]);

  // Load user's own submissions or teacher queue when auth is ready
  const loadSubmissions = useCallback(async () => {
    if (!authReady || !user) {
      setMySubmissions([]);
      setTeacherSubmissions([]);
      return;
    }

    if (isTeacher) {
      setLoadingTeacherList(true);
      try {
        const q = query(
          collection(db, 'submissions'),
          orderBy('createdAt', 'desc'),
          limit(30)
        );
        const snap = await getDocs(q);
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ArtworkSubmissionDoc, 'id'>),
        }));
        setTeacherSubmissions(list);
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'submissions');
      } finally {
        setLoadingTeacherList(false);
      }
    } else if (user.emailVerified) {
      try {
        const q = query(
          collection(db, 'submissions'),
          where('ownerId', '==', user.uid),
          limit(15)
        );
        const snap = await getDocs(q);
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ArtworkSubmissionDoc, 'id'>),
        }));
        setMySubmissions(list);
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'submissions');
      }
    }
  }, [authReady, user, isTeacher]);

  useEffect(() => {
    loadSubmissions();
  }, [loadSubmissions]);

  const handleCapturePhoto = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 960;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    setCapturedPreview(dataUrl);
  };

  const handleConfirmCapturedPhoto = async () => {
    if (!capturedPreview) return;
    try {
      const prepared = await prepareArtworkFromDataUrl(capturedPreview);
      setPreparedImages(prepared);
      setAnalysisResult(null);
      setAnalysisValidationError(null);
      setAnalysisApiError(null);
      setAnalysisStatus('idle');
      setAnalysisProgress(0);
      setSavedSubmissionId(null);
      stopCameraStream();
      setCameraOpen(false);
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'Lỗi xử lý ảnh chụp.');
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAnalysisValidationError(null);
    setAnalysisApiError(null);

    if (!isAllowedImageFile(file)) {
      setAnalysisValidationError('Định dạng ảnh chưa đúng. Em vui lòng chọn tệp JPG, JPEG, PNG hoặc WEBP nhé!');
      return;
    }

    try {
      const rawUrl = await fileToDataUrl(file);
      const prepared = await prepareArtworkFromDataUrl(rawUrl);
      setPreparedImages(prepared);
      setAnalysisResult(null);
      setAnalysisStatus('idle');
      setAnalysisProgress(0);
      setSavedSubmissionId(null);
      setSaveFeedbackMsg(null);
    } catch (err) {
      setAnalysisValidationError(err instanceof Error ? err.message : 'Không thể xử lý ảnh đã tải lên.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleClearImage = () => {
    setPreparedImages(null);
    setAnalysisResult(null);
    setAnalysisValidationError(null);
    setAnalysisApiError(null);
    setAnalysisStatus('idle');
    setAnalysisProgress(0);
    setSavedSubmissionId(null);
    setSaveFeedbackMsg(null);
  };

  const handleAnalyzeDrawing = async () => {
    setAnalysisValidationError(null);
    setAnalysisApiError(null);
    setAnalysisFailedAttempts([]);
    setSaveFeedbackMsg(null);

    if (!preparedImages) {
      setAnalysisValidationError('Em chưa chụp ảnh hoặc tải ảnh bài vẽ lên! Hãy chọn ảnh bài vẽ trước khi nhờ cô giáo AI nhận xét nhé.');
      return;
    }
    if (!navigator.onLine) {
      setAnalysisValidationError('Thiết bị đang ngoại tuyến (mất kết nối mạng). Em hãy bật lại mạng rồi nhấn nhận xét nhé!');
      return;
    }
    if (!apiKey.trim()) {
      onOpenApiSettings();
      return;
    }

    const effectiveStudentName = studentName.trim() || 'Em học sinh';
    const effectiveClassName = className.trim() || '5A';
    const effectiveArtworkTitle = artworkTitle.trim() || 'Sản phẩm Mĩ thuật';
    const effectiveTopic = topic.trim() || 'Tự chọn';

    setAnalyzing(true);
    setAnalysisStatus('running');
    setAnalysisProgress(35);
    setAnalysisAttemptInfo(null);
    setAnalysisUsedModel(null);
    window.setTimeout(() => {
      resultPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 100);

    try {
      const response = await analyzeDrawing({
        imageBase64: preparedImages.visionBase64,
        mimeType: preparedImages.visionMimeType,
        studentName: effectiveStudentName,
        className: effectiveClassName,
        gradeLevel,
        artworkTitle: effectiveArtworkTitle,
        topic: effectiveTopic,
        studentNote: studentNote.trim(),
        apiKey,
        preferredModel: selectedModel,
        onModelAttempt: (info) => {
          setAnalysisAttemptInfo(info);
          setAnalysisProgress((prev) =>
            Math.max(prev, info.attemptIndex === 1 ? 45 : info.attemptIndex === 2 ? 65 : 80)
          );
        },
      });

      setAnalysisProgress(100);
      setAnalysisStatus('success');
      setAnalysisUsedModel(response.usedModel);
      setAnalysisResult(response.data);
      setSavedSubmissionId(null);
      window.setTimeout(() => {
        resultPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    } catch (err) {
      if (err instanceof MissingApiKeyError) {
        onOpenApiSettings();
        setAnalysisStatus('idle');
        setAnalysisProgress(0);
        return;
      }
      if (err instanceof GeminiApiFailureError) {
        setAnalysisApiError(err.rawApiError);
        setAnalysisFailedAttempts(err.attemptedModels);
      } else {
        setAnalysisApiError(err instanceof Error ? err.message : String(err));
      }
      setAnalysisStatus('error');
    } finally {
      setAnalyzing(false);
    }
  };

  const analysisSteps: ProcessStepItem[] = [
    {
      label: 'Chuẩn bị ảnh & thông tin bài vẽ',
      state: preparedImages ? 'done' : 'pending',
    },
    {
      label: 'Gemini Vision quan sát & chấm 5 tiêu chí',
      state:
        analysisStatus === 'running'
          ? 'running'
          : analysisStatus === 'success'
          ? 'done'
          : analysisStatus === 'error'
          ? 'error'
          : 'pending',
    },
    {
      label: 'Hoàn thiện phiếu nhận xét & bảng điểm',
      state:
        analysisStatus === 'success'
          ? 'done'
          : analysisStatus === 'error'
          ? 'stopped'
          : 'pending',
    },
  ];

  const handleSaveToTeacher = async () => {
    if (!analysisResult || !analysisResult.isReadable) return;
    setSaveFeedbackMsg(null);

    if (!user) {
      await onSignIn();
      return;
    }
    if (!user.emailVerified) {
      setSaveFeedbackMsg('Tài khoản Google chưa xác minh email nên chưa thể lưu hồ sơ.');
      return;
    }

    setSavingSubmission(true);
    const subId = sanitizeId('sub');
    const path = `submissions/${subId}`;
    try {
      const payload = {
        ownerId: user.uid,
        studentName: (studentName.trim() || 'Em học sinh').slice(0, 80),
        className: (className.trim() || '5A').slice(0, 30),
        gradeLevel,
        artworkTitle: (artworkTitle.trim() || 'Sản phẩm Mĩ thuật').slice(0, 120),
        topic: (topic.trim() || 'Tự chọn').slice(0, 120),
        studentNote: studentNote.trim().slice(0, 400),
        hasImageConsent,
        thumbnailDataUrl:
          hasImageConsent && preparedImages ? preparedImages.thumbnailDataUrl : '',
        aiGeneralComment: analysisResult.generalComment.slice(0, 1500),
        aiStrengths: analysisResult.strengths.slice(0, 10),
        aiImprovements: analysisResult.improvements.slice(0, 10),
        aiSuggestionComposition: analysisResult.suggestionComposition.slice(0, 800),
        aiSuggestionColor: analysisResult.suggestionColor.slice(0, 800),
        aiSuggestionDetail: analysisResult.suggestionDetail.slice(0, 800),
        aiEncouragement: analysisResult.encouragement.slice(0, 600),
        scoreContentIdeas: analysisResult.scores.contentIdeas,
        scoreComposition: analysisResult.scores.composition,
        scoreLinesShapes: analysisResult.scores.linesShapes,
        scoreColor: analysisResult.scores.color,
        scoreCreativityCompletion: analysisResult.scores.creativityCompletion,
        scoreTotal: analysisResult.scores.total,
        teacherComment: '',
        teacherName: '',
        status: 'ai_reviewed',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(doc(db, 'submissions', subId), payload);
      setSavedSubmissionId(subId);
      setSaveFeedbackMsg('Đã lưu phiếu nhận xét và gửi tới Giáo viên thành công!');
      await loadSubmissions();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    } finally {
      setSavingSubmission(false);
    }
  };

  const selectSubmissionForTeacher = (item: ArtworkSubmissionDoc) => {
    setSelectedSubmission(item);
    setEditGeneralComment(item.aiGeneralComment);
    setEditTeacherComment(item.teacherComment || '');
    setEditTeacherName(item.teacherName || user?.displayName || 'Cô giáo Mĩ thuật');
    setEditScores({
      contentIdeas: item.scoreContentIdeas,
      composition: item.scoreComposition,
      linesShapes: item.scoreLinesShapes,
      color: item.scoreColor,
      creativityCompletion: item.scoreCreativityCompletion,
    });
    setGalleryDisplayAuthor(`Học sinh lớp ${item.className}`);
    setGalleryCuratorIntro(item.aiEncouragement || item.aiGeneralComment.slice(0, 220));
    setTeacherActionMsg(null);
  };

  const editedTotalScore =
    Math.round(
      (editScores.contentIdeas +
        editScores.composition +
        editScores.linesShapes +
        editScores.color +
        editScores.creativityCompletion) *
        100
    ) / 100;

  const handleTeacherConfirm = async () => {
    if (!selectedSubmission || !isTeacher) return;
    setConfirmingTeacher(true);
    setTeacherActionMsg(null);
    const path = `submissions/${selectedSubmission.id}`;
    try {
      await updateDoc(doc(db, 'submissions', selectedSubmission.id), {
        aiGeneralComment: editGeneralComment.trim().slice(0, 1500),
        scoreContentIdeas: editScores.contentIdeas,
        scoreComposition: editScores.composition,
        scoreLinesShapes: editScores.linesShapes,
        scoreColor: editScores.color,
        scoreCreativityCompletion: editScores.creativityCompletion,
        scoreTotal: editedTotalScore,
        teacherComment: editTeacherComment.trim().slice(0, 1500),
        teacherName: (editTeacherName.trim() || 'Giáo viên Mĩ thuật').slice(0, 80),
        status: 'teacher_confirmed',
        updatedAt: serverTimestamp(),
      });
      setTeacherActionMsg('Giáo viên đã xác nhận đánh giá chính thức thành công!');
      await loadSubmissions();
      setSelectedSubmission((prev) =>
        prev
          ? {
              ...prev,
              aiGeneralComment: editGeneralComment.trim(),
              scoreContentIdeas: editScores.contentIdeas,
              scoreComposition: editScores.composition,
              scoreLinesShapes: editScores.linesShapes,
              scoreColor: editScores.color,
              scoreCreativityCompletion: editScores.creativityCompletion,
              scoreTotal: editedTotalScore,
              teacherComment: editTeacherComment.trim(),
              teacherName: editTeacherName.trim() || 'Giáo viên Mĩ thuật',
              status: 'teacher_confirmed',
            }
          : null
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    } finally {
      setConfirmingTeacher(false);
    }
  };

  const handlePublishToGallery = async () => {
    if (!selectedSubmission || !isTeacher || !user) return;
    if (!selectedSubmission.hasImageConsent || !selectedSubmission.thumbnailDataUrl) {
      setTeacherActionMsg(
        'Bài vẽ này chưa có sự đồng ý lưu ảnh của học sinh/phụ huynh nên không thể đưa lên trưng bày công khai.'
      );
      return;
    }

    setPublishingGallery(true);
    setTeacherActionMsg(null);
    const galleryId = sanitizeId('gal');
    const path = `gallery/${galleryId}`;
    try {
      await setDoc(doc(db, 'gallery', galleryId), {
        submissionId: selectedSubmission.id,
        artworkTitle: selectedSubmission.artworkTitle.slice(0, 120),
        topic: selectedSubmission.topic.slice(0, 120),
        gradeLevel: selectedSubmission.gradeLevel,
        classLabel: selectedSubmission.className.slice(0, 40),
        displayAuthor: (galleryDisplayAuthor.trim() || `Học sinh lớp ${selectedSubmission.className}`).slice(0, 60),
        curatorIntro: (galleryCuratorIntro.trim() || selectedSubmission.aiGeneralComment).slice(0, 500),
        thumbnailDataUrl: selectedSubmission.thumbnailDataUrl,
        totalScore: editedTotalScore,
        publishedByUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTeacherActionMsg('Đã đưa tác phẩm vào Không gian Trưng bày Nghệ thuật (Khu vực 5)!');
      onGalleryUpdated();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    } finally {
      setPublishingGallery(false);
    }
  };

  const renderScoreBar = (label: string, score: number, max = 2) => {
    const pct = Math.min(100, Math.max(0, (score / max) * 100));
    return (
      <div key={label} className="space-y-1.5">
        <div className="flex items-center justify-between text-sm">
          <span className="font-medium text-slate-800">{label}</span>
          <span className="font-mono-num font-bold text-slate-900">
            {score} / {max}
          </span>
        </div>
        <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
          <div
            className="h-full rounded-full bg-sky-600 transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    );
  };

  return (
    <section id="khu-vuc-4" className="py-16 bg-rose-50/40 border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="no-print mb-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-rose-700 mb-1">
              Khu vực 4 · Phân tích hình ảnh thực tế bằng Gemini Vision
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
              EM HÃY GỬI BÀI VẼ ĐỂ CÔ GIÁO AI GÓP Ý NHÉ!
            </h2>
          </div>

          <div className="inline-flex p-1 rounded-2xl bg-white border border-slate-200 shadow-sm self-start">
            <button
              type="button"
              onClick={() => setMode('student')}
              className={`px-4 py-2 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'student'
                  ? 'bg-rose-600 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Học sinh gửi bài vẽ
            </button>
            <button
              type="button"
              onClick={() => setMode('teacher')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'teacher'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <GraduationCap className="w-4 h-4" />
              <span>Chế độ Giáo viên</span>
            </button>
          </div>
        </div>

        {mode === 'student' && (
          <div className="space-y-8">
            <div className="no-print grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left: Student Information & Upload/Camera */}
              <div className="lg:col-span-6 bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-sm space-y-5">
                <h3 className="font-display text-xl font-bold text-slate-900">
                  Thông tin sản phẩm Mĩ thuật
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="s-name" className="block text-sm font-semibold text-slate-800 mb-1.5">
                      Họ và tên học sinh *
                    </label>
                    <input
                      id="s-name"
                      type="text"
                      value={studentName}
                      onChange={(e) => setStudentName(e.target.value)}
                      maxLength={80}
                      placeholder="Ví dụ: Nguyễn Minh Anh"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="s-class" className="block text-sm font-semibold text-slate-800 mb-1.5">
                        Lớp *
                      </label>
                      <input
                        id="s-class"
                        type="text"
                        value={className}
                        onChange={(e) => setClassName(e.target.value)}
                        maxLength={30}
                        placeholder="5A"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                      />
                    </div>
                    <div>
                      <label htmlFor="s-grade" className="block text-sm font-semibold text-slate-800 mb-1.5">
                        Khối lớp *
                      </label>
                      <select
                        id="s-grade"
                        value={gradeLevel}
                        onChange={(e) => setGradeLevel(e.target.value as GradeLevel)}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-rose-500"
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
                    <label htmlFor="s-title" className="block text-sm font-semibold text-slate-800 mb-1.5">
                      Tên bài vẽ *
                    </label>
                    <input
                      id="s-title"
                      type="text"
                      value={artworkTitle}
                      onChange={(e) => setArtworkTitle(e.target.value)}
                      maxLength={120}
                      placeholder="Ví dụ: Giờ ra chơi sân trường"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                    />
                  </div>
                  <div>
                    <label htmlFor="s-topic" className="block text-sm font-semibold text-slate-800 mb-1.5">
                      Chủ đề thực hiện *
                    </label>
                    <input
                      id="s-topic"
                      type="text"
                      list="topic-suggestions"
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                      maxLength={120}
                      placeholder="Chọn hoặc nhập chủ đề..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                    />
                    <datalist id="topic-suggestions">
                      {SUGGESTED_TOPICS.map((t) => (
                        <option key={t} value={t} />
                      ))}
                    </datalist>
                  </div>
                </div>

                <div>
                  <label htmlFor="s-note" className="block text-sm font-semibold text-slate-800 mb-1.5">
                    Điều em muốn cô giáo AI chú ý thêm (không bắt buộc)
                  </label>
                  <textarea
                    id="s-note"
                    rows={2}
                    value={studentNote}
                    onChange={(e) => setStudentNote(e.target.value)}
                    maxLength={400}
                    placeholder="Ví dụ: Em muốn hỏi cách tô bầu trời buổi chiều cho đẹp hơn..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>

                <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200 cursor-pointer text-xs sm:text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={hasImageConsent}
                    onChange={(e) => setHasImageConsent(e.target.checked)}
                    className="mt-1 w-4 h-4 accent-rose-600 shrink-0"
                  />
                  <span>
                    <strong>Quyền riêng tư &amp; Đồng ý lưu ảnh:</strong> Chỉ tích chọn nếu em và gia đình đồng ý lưu bản thu nhỏ của bài vẽ để Giáo viên xem xét, xác nhận đánh giá và có thể trưng bày tại Không gian Nghệ thuật (không bao giờ đăng ảnh cá nhân nhạy cảm).
                  </span>
                </label>
              </div>

              {/* Right: Camera / File Upload & Analyze Button */}
              <div className="lg:col-span-6 bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-sm space-y-5">
                <h3 className="font-display text-xl font-bold text-slate-900">
                  Hình ảnh bài vẽ thực tế
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <button
                    type="button"
                    onClick={openCamera}
                    className="flex items-center justify-center gap-2.5 px-5 py-4 rounded-2xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm sm:text-base transition-colors cursor-pointer"
                  >
                    <Camera className="w-5 h-5" />
                    <span>CHỤP ẢNH BÀI VẼ</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center justify-center gap-2.5 px-5 py-4 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm sm:text-base transition-colors cursor-pointer"
                  >
                    <Upload className="w-5 h-5" />
                    <span>TẢI ẢNH BÀI VẼ LÊN</span>
                  </button>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </div>

                {preparedImages ? (
                  <div className="space-y-3">
                    <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-100">
                      <img
                        src={preparedImages.previewDataUrl}
                        alt="Ảnh xem trước bài vẽ của học sinh"
                        className="w-full max-h-72 object-contain mx-auto bg-slate-900/5"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs sm:text-sm font-semibold cursor-pointer"
                      >
                        <RefreshCw className="w-4 h-4" />
                        <span>Thay ảnh khác</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleClearImage}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs sm:text-sm font-semibold cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>Xóa ảnh</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
                    <ImagePlus className="w-10 h-10 text-slate-400 mx-auto mb-2" />
                    <p className="text-sm font-semibold text-slate-700">
                      Chưa có ảnh bài vẽ nào được chọn
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Hỗ trợ ảnh JPG, JPEG, PNG, WEBP. Hãy chụp ở nơi đủ sáng và ngay ngắn để cô giáo AI quan sát rõ nhất nhé!
                    </p>
                  </div>
                )}

                <button
                  type="button"
                  disabled={analyzing}
                  onClick={handleAnalyzeDrawing}
                  className="w-full flex items-center justify-center gap-2.5 px-6 py-4 rounded-2xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-bold text-base shadow-sm transition-colors cursor-pointer"
                >
                  {analyzing ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <Bot className="w-5 h-5" />
                  )}
                  <span>NHỜ CÔ GIÁO AI NHẬN XÉT BÀI VẼ</span>
                </button>

                {analysisValidationError && (
                  <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-start gap-2.5">
                    <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                    <span>{analysisValidationError}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Persistent AI Teacher Feedback Stage */}
            <div ref={resultPanelRef} className="space-y-6">
              {analysisStatus !== 'idle' && (
                <div className="no-print">
                  <AiProcessStatus
                    steps={analysisSteps}
                    progress={analysisProgress}
                    status={analysisStatus}
                    attemptInfo={analysisAttemptInfo}
                    usedModel={analysisUsedModel}
                    errorMessage={analysisApiError}
                    attemptedFailures={analysisFailedAttempts}
                    onRetry={handleAnalyzeDrawing}
                    onOpenApiSettings={onOpenApiSettings}
                  />
                </div>
              )}

              {analysisStatus === 'idle' && !analysisResult && (
                <div className="no-print bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-sm flex flex-col sm:flex-row items-center gap-6">
                  <img
                    src="/src/assets/images/robot_art_mentor_1796780535676.jpg"
                    alt="Cô giáo AI sẵn sàng nhận xét bài vẽ"
                    referrerPolicy="no-referrer"
                    className="w-20 h-20 rounded-2xl object-cover border border-sky-200 shrink-0"
                  />
                  <div>
                    <p className="text-xs font-bold text-rose-700 uppercase tracking-wide mb-1">
                      Mục Cô giáo AI nhận xét bài vẽ
                    </p>
                    <h3 className="font-display text-xl font-bold text-slate-900">
                      Phiếu nhận xét &amp; Chấm điểm 5 tiêu chí sẽ hiển thị tại đây
                    </h3>
                    <p className="text-sm text-slate-600 mt-1">
                      Sau khi tải ảnh hoặc chụp ảnh bài vẽ xong, em hãy bấm nút đỏ <strong>“NHỜ CÔ GIÁO AI NHẬN XÉT BÀI VẼ”</strong> ở trên để cô giáo AI quan sát tranh thực tế, viết nhận xét chi tiết và gợi ý điểm tham khảo nhé!
                    </p>
                  </div>
                </div>
              )}

              {analysisResult && !analysisResult.isReadable && (
                <div className="no-print bg-amber-50 border border-amber-300 rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <ShieldAlert className="w-7 h-7 text-amber-700 shrink-0 mt-0.5" />
                    <div>
                      <h3 className="font-display text-lg font-bold text-amber-950">
                        Cô giáo AI chưa nhìn rõ bài vẽ của em
                      </h3>
                      <p className="text-sm text-amber-900 mt-1">
                        {analysisResult.retakeReason ||
                          'Ảnh hiện tại hơi mờ, thiếu sáng hoặc chưa chụp trọn bức tranh nên chưa đủ căn cứ nhận xét chính xác. Em hãy chụp lại rõ hơn nhé!'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={openCamera}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Chụp lại ngay</span>
                  </button>
                </div>
              )}

              {analysisResult && analysisResult.isReadable && (
                <div className="print-sheet bg-white border border-slate-200 rounded-3xl p-6 sm:p-10 shadow-sm space-y-6">
                  <div className="border-b border-slate-200 pb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <p className="text-xs font-bold tracking-wide text-sky-700 uppercase">
                        Trường Tiểu học Lê Kim Lăng · Trợ lý AI Mĩ thuật
                      </p>
                      <h3 className="font-display text-2xl font-bold text-slate-900 mt-1">
                        PHIẾU NHẬN XÉT SẢN PHẨM MĨ THUẬT
                      </h3>
                      <p className="text-sm text-slate-600 mt-1">
                        Học sinh: <strong>{studentName.trim() || 'Em học sinh'}</strong> · Lớp{' '}
                        {className.trim() || '5A'} ({gradeLevel}) · Bài vẽ:{' '}
                        <strong>{artworkTitle.trim() || 'Sản phẩm Mĩ thuật'}</strong> · Chủ đề:{' '}
                        {topic.trim() || 'Tự chọn'}
                      </p>
                    </div>

                  <div className="bg-sky-50 border border-sky-200 rounded-2xl px-5 py-3 text-center shrink-0">
                    <p className="text-xs font-semibold text-sky-800">Điểm AI tham khảo</p>
                    <p className="font-mono-num text-2xl font-bold text-sky-900">
                      {analysisResult.scores.total} / 10
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                  <div className="lg:col-span-7 space-y-5">
                    {analysisResult.observedSummary && (
                      <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-sm text-slate-700">
                        <strong className="text-slate-900">Những gì cô quan sát được trong tranh:</strong>{' '}
                        {analysisResult.observedSummary}
                      </div>
                    )}

                    <div>
                      <h4 className="font-display text-base font-bold text-slate-900 mb-1.5">
                        1. Nhận xét chung
                      </h4>
                      <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
                        {analysisResult.generalComment}
                      </p>
                    </div>

                    <div>
                      <h4 className="font-display text-base font-bold text-emerald-800 mb-2">
                        2. Những điểm em đã làm tốt
                      </h4>
                      <ul className="space-y-1.5 text-sm text-slate-700 list-disc pl-5">
                        {analysisResult.strengths.map((s, idx) => (
                          <li key={idx}>{s}</li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <h4 className="font-display text-base font-bold text-amber-800 mb-2">
                        3. Những điều em có thể cải thiện
                      </h4>
                      <ul className="space-y-1.5 text-sm text-slate-700 list-disc pl-5">
                        {analysisResult.improvements.map((s, idx) => (
                          <li key={idx}>{s}</li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <h4 className="font-display text-base font-bold text-sky-800 mb-2">
                        4. Gợi ý để bài vẽ đẹp hơn
                      </h4>
                      <div className="space-y-2 text-sm text-slate-700">
                        <p>
                          <strong>Về bố cục:</strong> {analysisResult.suggestionComposition}
                        </p>
                        <p>
                          <strong>Về phối màu:</strong> {analysisResult.suggestionColor}
                        </p>
                        <p>
                          <strong>Về chi tiết:</strong> {analysisResult.suggestionDetail}
                        </p>
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200">
                      <h4 className="font-display text-sm font-bold text-amber-900 mb-1">
                        5. Lời động viên của cô giáo AI
                      </h4>
                      <p className="text-sm sm:text-base text-amber-950 italic">
                        “{analysisResult.encouragement}”
                      </p>
                    </div>
                  </div>

                  <div className="lg:col-span-5 space-y-5">
                    {preparedImages && (
                      <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-50 p-2">
                        <img
                          src={preparedImages.previewDataUrl}
                          alt={`Bài vẽ ${artworkTitle}`}
                          className="w-full max-h-56 object-contain rounded-xl"
                        />
                      </div>
                    )}

                    <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-4">
                      <h4 className="font-display text-base font-bold text-slate-900">
                        Bảng điểm đánh giá 5 tiêu chí
                      </h4>
                      {RUBRIC_CRITERIA.map((c) =>
                        renderScoreBar(c.label, analysisResult.scores[c.key], c.max)
                      )}
                      <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
                        <span className="font-bold text-slate-900">Tổng điểm (tham khảo)</span>
                        <span className="font-mono-num text-xl font-bold text-sky-700">
                          {analysisResult.scores.total} / 10
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">
                        Lưu ý: Điểm AI chỉ mang tính tham khảo. Giáo viên Mĩ thuật sẽ xem xét, điều chỉnh và xác nhận kết quả chính thức.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="no-print pt-5 border-t border-slate-200 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={savingSubmission || Boolean(savedSubmissionId)}
                    onClick={handleSaveToTeacher}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
                  >
                    {savingSubmission ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Save className="w-4 h-4" />
                    )}
                    <span>
                      {savedSubmissionId
                        ? 'Đã gửi tới Giáo viên'
                        : user
                        ? 'Lưu & Gửi bài tới Giáo viên'
                        : 'Đăng nhập Google để gửi Giáo viên'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    <span>In / Xuất phiếu PDF</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      downloadReportHtml({
                        studentName: studentName.trim() || 'Em học sinh',
                        className: className.trim() || '5A',
                        gradeLevel,
                        artworkTitle: artworkTitle.trim() || 'Sản phẩm Mĩ thuật',
                        topic: topic.trim() || 'Tự chọn',
                        generalComment: analysisResult.generalComment,
                        strengths: analysisResult.strengths,
                        improvements: analysisResult.improvements,
                        suggestionComposition: analysisResult.suggestionComposition,
                        suggestionColor: analysisResult.suggestionColor,
                        suggestionDetail: analysisResult.suggestionDetail,
                        encouragement: analysisResult.encouragement,
                        scores: analysisResult.scores,
                        statusLabel: 'AI đã nhận xét (Tham khảo)',
                        thumbnailDataUrl: preparedImages?.thumbnailDataUrl,
                      })
                    }
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold transition-colors cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Tải phiếu về máy</span>
                  </button>
                </div>

                {saveFeedbackMsg && (
                  <div className="no-print p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{saveFeedbackMsg}</span>
                  </div>
                )}
              </div>
              )}
            </div>

            {/* Logged-in student's submitted history */}
            {user && !isTeacher && mySubmissions.length > 0 && (
              <div className="no-print bg-white border border-slate-200 rounded-3xl p-6">
                <h3 className="font-display text-lg font-bold text-slate-900 mb-4">
                  Bài vẽ em đã gửi gần đây
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {mySubmissions.map((sub) => (
                    <div
                      key={sub.id}
                      className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2"
                    >
                      <p className="font-bold text-slate-900">{sub.artworkTitle}</p>
                      <p className="text-xs text-slate-500">
                        {sub.gradeLevel} · Lớp {sub.className} · {sub.topic}
                      </p>
                      <p className="font-mono-num text-sm font-bold text-sky-700">
                        Điểm: {sub.scoreTotal} / 10 ·{' '}
                        {sub.status === 'teacher_confirmed'
                          ? 'Giáo viên đã xác nhận'
                          : 'Chờ giáo viên xem'}
                      </p>
                      {sub.teacherComment && (
                        <p className="text-xs text-slate-700 bg-amber-50 border border-amber-200 rounded-xl p-2.5">
                          <strong>Cô giáo nhận xét:</strong> {sub.teacherComment}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TEACHER MODE */}
        {mode === 'teacher' && (
          <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-sm">
            {!user ? (
              <div className="no-print py-10 text-center max-w-md mx-auto space-y-4">
                <GraduationCap className="w-12 h-12 text-sky-700 mx-auto" />
                <h3 className="font-display text-xl font-bold text-slate-900">
                  Đăng nhập tài khoản Giáo viên
                </h3>
                <p className="text-sm text-slate-600">
                  Để bảo mật dữ liệu học sinh, giáo viên vui lòng đăng nhập bằng tài khoản Google đã cấp quyền quản lý lớp học.
                </p>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold text-sm cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Đăng nhập Google Giáo viên</span>
                </button>
              </div>
            ) : !isTeacher ? (
              <div className="no-print py-8 text-center max-w-lg mx-auto space-y-4">
                <ShieldAlert className="w-10 h-10 text-amber-600 mx-auto" />
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Tài khoản hiện tại chưa có quyền Giáo viên
                </h3>
                <p className="text-sm text-slate-600">
                  Bạn đang đăng nhập với email <strong>{user.email}</strong>. Quyền Giáo viên mặc định dành cho email giáo viên chủ quản (<strong>{BOOTSTRAPPED_TEACHER_EMAIL}</strong>) hoặc giáo viên được thêm trong danh sách nhà trường.
                </p>
                <button
                  type="button"
                  onClick={onSwitchAccount}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold text-sm cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Đổi sang tài khoản Giáo viên</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                {/* Submissions Queue */}
                <div className="no-print lg:col-span-4 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-lg font-bold text-slate-900">
                      Bài vẽ học sinh đã gửi ({teacherSubmissions.length})
                    </h3>
                    <button
                      type="button"
                      onClick={loadSubmissions}
                      className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                      title="Làm mới danh sách"
                    >
                      <RefreshCw className={`w-4 h-4 ${loadingTeacherList ? 'animate-spin' : ''}`} />
                    </button>
                  </div>

                  {loadingTeacherList ? (
                    <div className="p-6 text-center text-sm text-slate-500">
                      <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2" />
                      Đang tải danh sách bài vẽ...
                    </div>
                  ) : teacherSubmissions.length === 0 ? (
                    <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 text-sm text-slate-600">
                      Chưa có bài vẽ nào được lưu gửi tới Giáo viên. Học sinh có thể gửi bài ngay ở thẻ bên cạnh!
                    </div>
                  ) : (
                    <div className="space-y-2.5 max-h-[560px] overflow-y-auto pr-1">
                      {teacherSubmissions.map((sub) => {
                        const isSelected = selectedSubmission?.id === sub.id;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => selectSubmissionForTeacher(sub)}
                            className={`w-full text-left p-4 rounded-2xl border transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-sky-50 border-sky-500'
                                : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="font-bold text-sm text-slate-900 truncate">
                                {sub.artworkTitle}
                              </p>
                              <span className="font-mono-num text-xs font-bold text-sky-700 shrink-0">
                                {sub.scoreTotal}/10
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 mt-1">
                              {sub.studentName} · Lớp {sub.className} · {sub.topic}
                            </p>
                            <p
                              className={`text-xs font-semibold mt-1.5 ${
                                sub.status === 'teacher_confirmed'
                                  ? 'text-emerald-700'
                                  : 'text-amber-700'
                              }`}
                            >
                              {sub.status === 'teacher_confirmed'
                                ? 'Đã xác nhận chính thức'
                                : 'Chờ giáo viên xác nhận'}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Teacher Evaluation Editor */}
                <div className="lg:col-span-8">
                  {!selectedSubmission ? (
                    <div className="no-print h-full min-h-[320px] rounded-2xl border border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center p-8 text-center">
                      <FileCheck2 className="w-10 h-10 text-slate-400 mb-3" />
                      <p className="font-semibold text-slate-700">
                        Chọn một bài vẽ ở cột bên trái để xem, chỉnh sửa nhận xét và xác nhận điểm chính thức.
                      </p>
                    </div>
                  ) : (
                    <div className="print-sheet space-y-6">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
                        <div>
                          <p className="text-xs font-bold text-sky-700 uppercase">
                            Trường Tiểu học Lê Kim Lăng · Phiếu Đánh Giá Chính Thức
                          </p>
                          <h3 className="font-display text-xl font-bold text-slate-900">
                            {selectedSubmission.artworkTitle}
                          </h3>
                          <p className="text-sm text-slate-600">
                            Học sinh: <strong>{selectedSubmission.studentName}</strong> · Lớp{' '}
                            {selectedSubmission.className} ({selectedSubmission.gradeLevel}) · Chủ đề:{' '}
                            {selectedSubmission.topic}
                          </p>
                        </div>
                        <div className="text-left sm:text-right">
                          <span className="font-mono-num text-2xl font-bold text-sky-700">
                            {editedTotalScore} / 10
                          </span>
                          <p className="text-xs font-semibold text-slate-600">
                            {selectedSubmission.status === 'teacher_confirmed'
                              ? 'Giáo viên đã xác nhận'
                              : 'Đang chờ xác nhận'}
                          </p>
                        </div>
                      </div>

                      {selectedSubmission.thumbnailDataUrl ? (
                        <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-50 p-2">
                          <img
                            src={selectedSubmission.thumbnailDataUrl}
                            alt={`Bài vẽ ${selectedSubmission.artworkTitle}`}
                            className="w-full max-h-64 object-contain rounded-xl mx-auto"
                          />
                        </div>
                      ) : (
                        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                          Học sinh chưa chọn lưu ảnh thu nhỏ (chỉ lưu nội dung nhận xét để bảo vệ quyền riêng tư).
                        </div>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-4">
                          <div>
                            <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                              Nhận xét chung (có thể chỉnh sửa từ AI)
                            </label>
                            <textarea
                              rows={4}
                              value={editGeneralComment}
                              onChange={(e) => setEditGeneralComment(e.target.value)}
                              maxLength={1500}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                            />
                          </div>

                          <div>
                            <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                              Nhận xét riêng của Giáo viên
                            </label>
                            <textarea
                              rows={3}
                              value={editTeacherComment}
                              onChange={(e) => setEditTeacherComment(e.target.value)}
                              maxLength={1500}
                              placeholder="Nhập lời nhận xét và ghi nhận của thầy/cô..."
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                            />
                          </div>

                          <div>
                            <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                              Tên Giáo viên xác nhận
                            </label>
                            <input
                              type="text"
                              value={editTeacherName}
                              onChange={(e) => setEditTeacherName(e.target.value)}
                              maxLength={80}
                              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                            />
                          </div>
                        </div>

                        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-4">
                          <h4 className="font-display text-base font-bold text-slate-900">
                            Điều chỉnh điểm 5 tiêu chí (0 – 2 điểm)
                          </h4>
                          {RUBRIC_CRITERIA.map((c) => (
                            <div key={c.key} className="space-y-1">
                              <div className="flex items-center justify-between text-sm">
                                <span className="font-medium text-slate-800">{c.label}</span>
                                <span className="font-mono-num font-bold text-sky-700">
                                  {editScores[c.key]} / 2
                                </span>
                              </div>
                              <input
                                type="range"
                                min={0}
                                max={2}
                                step={0.25}
                                value={editScores[c.key]}
                                onChange={(e) =>
                                  setEditScores((prev) => ({
                                    ...prev,
                                    [c.key]: Number(e.target.value),
                                  }))
                                }
                                className="w-full accent-sky-600 cursor-pointer"
                              />
                            </div>
                          ))}
                          <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
                            <span className="font-bold text-slate-900">Tổng điểm chính thức</span>
                            <span className="font-mono-num text-xl font-bold text-emerald-700">
                              {editedTotalScore} / 10
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="no-print flex flex-wrap items-center gap-3 pt-2">
                        <button
                          type="button"
                          disabled={confirmingTeacher}
                          onClick={handleTeacherConfirm}
                          className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-bold transition-colors cursor-pointer"
                        >
                          {confirmingTeacher ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-4 h-4" />
                          )}
                          <span>GIÁO VIÊN XÁC NHẬN ĐÁNH GIÁ</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => window.print()}
                          className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold cursor-pointer"
                        >
                          <Printer className="w-4 h-4" />
                          <span>In / Xuất PDF</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            downloadReportHtml({
                              studentName: selectedSubmission.studentName,
                              className: selectedSubmission.className,
                              gradeLevel: selectedSubmission.gradeLevel,
                              artworkTitle: selectedSubmission.artworkTitle,
                              topic: selectedSubmission.topic,
                              generalComment: editGeneralComment,
                              strengths: selectedSubmission.aiStrengths,
                              improvements: selectedSubmission.aiImprovements,
                              suggestionComposition: selectedSubmission.aiSuggestionComposition,
                              suggestionColor: selectedSubmission.aiSuggestionColor,
                              suggestionDetail: selectedSubmission.aiSuggestionDetail,
                              encouragement: selectedSubmission.aiEncouragement,
                              scores: {
                                ...editScores,
                                total: editedTotalScore,
                              },
                              teacherComment: editTeacherComment,
                              teacherName: editTeacherName,
                              statusLabel:
                                selectedSubmission.status === 'teacher_confirmed'
                                  ? 'Giáo viên đã xác nhận chính thức'
                                  : 'Đang chờ giáo viên xác nhận',
                              thumbnailDataUrl: selectedSubmission.thumbnailDataUrl,
                            })
                          }
                          className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold cursor-pointer"
                        >
                          <Download className="w-4 h-4" />
                          <span>Tải phiếu về máy</span>
                        </button>
                      </div>

                      {selectedSubmission.hasImageConsent && selectedSubmission.thumbnailDataUrl && (
                        <div className="no-print p-5 rounded-2xl bg-violet-50 border border-violet-200 space-y-3">
                          <h4 className="font-display text-base font-bold text-violet-950 flex items-center gap-2">
                            <Frame className="w-4 h-4 text-violet-700" />
                            <span>Chọn tác phẩm trưng bày tại Không gian Nghệ thuật</span>
                          </h4>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-semibold text-violet-900 mb-1">
                                Tên hiển thị (ẩn danh thông tin nhạy cảm)
                              </label>
                              <input
                                type="text"
                                value={galleryDisplayAuthor}
                                onChange={(e) => setGalleryDisplayAuthor(e.target.value)}
                                maxLength={60}
                                className="w-full px-3 py-2 rounded-xl bg-white border border-violet-200 text-sm"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-violet-900 mb-1">
                                Lời giới thiệu ngắn trên triển lãm
                              </label>
                              <input
                                type="text"
                                value={galleryCuratorIntro}
                                onChange={(e) => setGalleryCuratorIntro(e.target.value)}
                                maxLength={500}
                                className="w-full px-3 py-2 rounded-xl bg-white border border-violet-200 text-sm"
                              />
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={publishingGallery}
                            onClick={handlePublishToGallery}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold cursor-pointer"
                          >
                            {publishingGallery ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Frame className="w-4 h-4" />
                            )}
                            <span>Đăng lên Không gian Trưng bày</span>
                          </button>
                        </div>
                      )}

                      {teacherActionMsg && (
                        <div className="no-print p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>{teacherActionMsg}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Camera Capture Modal */}
      {cameraOpen && (
        <div className="no-print fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full overflow-hidden shadow-xl border border-slate-200">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                Chụp ảnh bài vẽ trực tiếp
              </h3>
              <button
                type="button"
                onClick={() => {
                  stopCameraStream();
                  setCameraOpen(false);
                }}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {cameraError ? (
                <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-sm">
                  {cameraError}
                </div>
              ) : capturedPreview ? (
                <div className="space-y-4">
                  <img
                    src={capturedPreview}
                    alt="Ảnh vừa chụp"
                    className="w-full max-h-80 object-contain rounded-2xl bg-slate-100 border border-slate-200"
                  />
                  <div className="flex flex-wrap justify-end gap-3">
                    <button
                      type="button"
                      onClick={() => setCapturedPreview(null)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>Chụp lại</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmCapturedPhoto}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Dùng ảnh này</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="rounded-2xl overflow-hidden bg-slate-900 aspect-[4/3] flex items-center justify-center">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs text-slate-600">
                      Đặt bài vẽ phẳng, đủ ánh sáng và căn gọn trong khung hình nhé.
                    </p>
                    <button
                      type="button"
                      onClick={handleCapturePhoto}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-bold shrink-0 cursor-pointer"
                    >
                      <Camera className="w-4 h-4" />
                      <span>Chụp ảnh</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
