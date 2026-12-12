import React, { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { WifiOff } from 'lucide-react';
import { ApiKeyModal } from './components/ApiKeyModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FooterTools } from './components/FooterTools';
import { HeaderHero } from './components/HeaderHero';
import { Zone1Companion } from './components/Zone1Companion';
import { Zone2Ideas } from './components/Zone2Ideas';
import { Zone3Practice } from './components/Zone3Practice';
import { Zone4Review } from './components/Zone4Review';
import { Zone5Gallery } from './components/Zone5Gallery';
import { Zone6Safety } from './components/Zone6Safety';
import {
  clearStoredApiKey,
  getEnvFallbackApiKey,
  getLocalOnlyApiKey,
  getStoredApiKey,
  getStoredModel,
  saveStoredApiKey,
  saveStoredModel,
  type GeminiModelId,
} from './lib/aiConfig';
import {
  checkIsTeacher,
  signInWithGoogle,
  signOutUser,
  subscribeAuth,
} from './lib/firebase';
import type { GradeLevel } from './types/art';

function AppContent() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isTeacher, setIsTeacher] = useState(false);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  // User-provided Gemini API Key (localStorage priority) with optional Vercel env fallback
  const hasDefaultEnvKey = Boolean(getEnvFallbackApiKey());
  const [localApiKey, setLocalApiKey] = useState<string>(() => getLocalOnlyApiKey());
  const [apiKey, setApiKey] = useState<string>(() => getStoredApiKey());
  const [selectedModel, setSelectedModel] = useState<GeminiModelId>(() => getStoredModel());
  const [apiModalOpen, setApiModalOpen] = useState<boolean>(() => !getStoredApiKey());

  // Cross-section shortcuts
  const [practicePresetTopic, setPracticePresetTopic] = useState<string | undefined>();
  const [practicePresetGrade, setPracticePresetGrade] = useState<GradeLevel | undefined>();
  const [reviewPresetTopic, setReviewPresetTopic] = useState<string | undefined>();
  const [reviewPresetGrade, setReviewPresetGrade] = useState<GradeLevel | undefined>();
  const [triggerCameraSignal, setTriggerCameraSignal] = useState(0);
  const [openTeacherModeSignal, setOpenTeacherModeSignal] = useState(0);
  const [galleryRefreshSignal, setGalleryRefreshSignal] = useState(0);

  useEffect(() => {
    const unsubscribe = subscribeAuth(async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        const teacherFlag = await checkIsTeacher(currentUser);
        setIsTeacher(teacherFlag);
      } else {
        setIsTeacher(false);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const navigateToSection = useCallback((sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const handleSignIn = useCallback(async () => {
    try {
      await signInWithGoogle();
    } catch (err) {
      console.error('Google Sign-In error:', err);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    try {
      await signOutUser();
    } catch (err) {
      console.error('Sign-Out error:', err);
    }
  }, []);

  const handleSwitchAccount = useCallback(async () => {
    try {
      await signOutUser();
      await signInWithGoogle();
    } catch (err) {
      console.error('Switch Google Account error:', err);
    }
  }, []);

  const handleSaveAiSettings = useCallback((nextKey: string, nextModel: GeminiModelId) => {
    const trimmed = nextKey.trim();
    if (trimmed) {
      saveStoredApiKey(trimmed);
      setLocalApiKey(trimmed);
      setApiKey(trimmed);
    } else if (hasDefaultEnvKey) {
      clearStoredApiKey();
      setLocalApiKey('');
      setApiKey(getEnvFallbackApiKey());
    }
    saveStoredModel(nextModel);
    setSelectedModel(nextModel);
    setApiModalOpen(false);
  }, [hasDefaultEnvKey]);

  const handleClearApiKey = useCallback(() => {
    clearStoredApiKey();
    setLocalApiKey('');
    setApiKey(getEnvFallbackApiKey());
  }, []);

  const openApiSettings = useCallback(() => {
    setApiModalOpen(true);
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {!isOnline && (
        <div className="no-print bg-rose-600 text-white px-4 py-2 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2">
          <WifiOff className="w-4 h-4" />
          <span>
            Thiết bị đang mất kết nối mạng. Vui lòng kiểm tra Wi-Fi/4G để sử dụng cô giáo AI.
          </span>
        </div>
      )}

      <HeaderHero
        user={user}
        isTeacher={isTeacher}
        hasApiKey={Boolean(apiKey)}
        selectedModel={selectedModel}
        onOpenApiSettings={openApiSettings}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        onNavigateSection={navigateToSection}
      />

      <main>
        <Zone1Companion onStartExplore={() => navigateToSection('khu-vuc-2')} />

        <Zone2Ideas
          apiKey={apiKey}
          selectedModel={selectedModel}
          onOpenApiSettings={openApiSettings}
          onUseTopicForPractice={(topic, grade) => {
            setPracticePresetTopic(topic);
            setPracticePresetGrade(grade);
            navigateToSection('khu-vuc-3');
          }}
        />

        <Zone3Practice
          apiKey={apiKey}
          selectedModel={selectedModel}
          onOpenApiSettings={openApiSettings}
          presetTopic={practicePresetTopic}
          presetGrade={practicePresetGrade}
          onGoToReview={(topic, grade, openCamera) => {
            setReviewPresetTopic(topic);
            setReviewPresetGrade(grade);
            navigateToSection('khu-vuc-4');
            if (openCamera) {
              setTriggerCameraSignal((n) => n + 1);
            }
          }}
        />

        <Zone4Review
          apiKey={apiKey}
          selectedModel={selectedModel}
          onOpenApiSettings={openApiSettings}
          user={user}
          authReady={authReady}
          isTeacher={isTeacher}
          presetTopic={reviewPresetTopic}
          presetGrade={reviewPresetGrade}
          triggerCameraSignal={triggerCameraSignal}
          openTeacherModeSignal={openTeacherModeSignal}
          onSignIn={handleSignIn}
          onSwitchAccount={handleSwitchAccount}
          onGalleryUpdated={() => setGalleryRefreshSignal((n) => n + 1)}
        />

        <Zone5Gallery
          user={user}
          authReady={authReady}
          isTeacher={isTeacher}
          refreshSignal={galleryRefreshSignal}
          onSignIn={handleSignIn}
          onSwitchAccount={handleSwitchAccount}
          onOpenTeacherMode={() => {
            setOpenTeacherModeSignal((n) => n + 1);
            navigateToSection('khu-vuc-4');
          }}
        />

        <Zone6Safety
          apiKey={apiKey}
          selectedModel={selectedModel}
          onOpenApiSettings={openApiSettings}
        />
      </main>

      <FooterTools user={user} onSignIn={handleSignIn} />

      <ApiKeyModal
        isOpen={apiModalOpen}
        isMandatory={!apiKey}
        hasDefaultEnvKey={hasDefaultEnvKey}
        currentApiKey={localApiKey}
        currentModel={selectedModel}
        onSave={handleSaveAiSettings}
        onClearKey={handleClearApiKey}
        onClose={() => setApiModalOpen(false)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
