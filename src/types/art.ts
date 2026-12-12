export type GradeLevel = 'Lớp 1' | 'Lớp 2' | 'Lớp 3' | 'Lớp 4' | 'Lớp 5';

export const GRADE_LEVELS: GradeLevel[] = ['Lớp 1', 'Lớp 2', 'Lớp 3', 'Lớp 4', 'Lớp 5'];

export const SUGGESTED_TOPICS = [
  'Gia đình em',
  'Ngôi trường mơ ước',
  'Thiên nhiên quanh em',
  'Bảo vệ môi trường',
  'Lễ hội quê hương',
  'Thế giới động vật',
  'Ước mơ của em',
  'Thành phố tương lai',
];

export interface IdeaColorSwatch {
  name: string;
  hex: string;
  usage: string;
}

export interface CreativeIdea {
  title: string;
  storyHook: string;
  visualElements: string[];
  colorPalette: IdeaColorSwatch[];
  compositionTip: string;
}

export interface IdeasResponse {
  introMessage: string;
  creativeReminder: string;
  ideas: CreativeIdea[];
}

export interface PracticeStep {
  stepNumber: number;
  stepTitle: string;
  instruction: string;
  actionTip: string;
  visualHint: string;
}

export interface PracticeGuideResponse {
  lessonTitle: string;
  objectives: string[];
  materials: string[];
  creativityTip: string;
  steps: PracticeStep[];
}

export interface RubricScores {
  contentIdeas: number;
  composition: number;
  linesShapes: number;
  color: number;
  creativityCompletion: number;
  total: number;
}

export interface DrawingAnalysisResult {
  isReadable: boolean;
  retakeReason: string;
  observedSummary: string;
  generalComment: string;
  strengths: string[];
  improvements: string[];
  suggestionComposition: string;
  suggestionColor: string;
  suggestionDetail: string;
  encouragement: string;
  scores: RubricScores;
}

export interface ArtworkSubmissionDoc {
  id: string;
  ownerId: string;
  studentName: string;
  className: string;
  gradeLevel: GradeLevel;
  artworkTitle: string;
  topic: string;
  studentNote: string;
  hasImageConsent: boolean;
  thumbnailDataUrl: string;
  aiGeneralComment: string;
  aiStrengths: string[];
  aiImprovements: string[];
  aiSuggestionComposition: string;
  aiSuggestionColor: string;
  aiSuggestionDetail: string;
  aiEncouragement: string;
  scoreContentIdeas: number;
  scoreComposition: number;
  scoreLinesShapes: number;
  scoreColor: number;
  scoreCreativityCompletion: number;
  scoreTotal: number;
  teacherComment: string;
  teacherName: string;
  status: 'ai_reviewed' | 'teacher_confirmed';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GalleryArtworkDoc {
  id: string;
  submissionId: string;
  artworkTitle: string;
  topic: string;
  gradeLevel: GradeLevel;
  classLabel: string;
  displayAuthor: string;
  curatorIntro: string;
  thumbnailDataUrl: string;
  totalScore: number;
  publishedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type SelfRating = 'very_good' | 'tried_hard' | 'need_practice';

export interface SelfAssessmentDoc {
  id: string;
  ownerId: string;
  studentName: string;
  className: string;
  gradeLevel: GradeLevel;
  completedProduct: SelfRating;
  likesProduct: SelfRating;
  appropriateColors: SelfRating;
  ownCreativeIdea: SelfRating;
  improvementGoal: string;
  favoritePart: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}
