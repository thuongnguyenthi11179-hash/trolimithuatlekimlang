import { GoogleGenAI, Type } from '@google/genai';
import {
  getFallbackModelOrder,
  getStoredApiKey,
  getStoredModel,
  type FallbackModelId,
  type GeminiModelId,
} from './aiConfig';
import type {
  DrawingAnalysisResult,
  GradeLevel,
  IdeasResponse,
  PracticeGuideResponse,
} from '../types/art';

export interface ModelAttemptInfo {
  model: FallbackModelId;
  attemptIndex: number;
  totalAttempts: number;
  previousError?: string;
}

export interface GeminiCallResult<T> {
  data: T;
  usedModel: FallbackModelId;
}

export class MissingApiKeyError extends Error {
  constructor() {
    super('Chưa có Gemini API Key. Vui lòng nhập API key trong mục Settings để sử dụng ứng dụng.');
    this.name = 'MissingApiKeyError';
  }
}

export class GeminiApiFailureError extends Error {
  readonly rawApiError: string;
  readonly attemptedModels: { model: FallbackModelId; error: string }[];

  constructor(
    rawApiError: string,
    attemptedModels: { model: FallbackModelId; error: string }[]
  ) {
    super(rawApiError);
    this.name = 'GeminiApiFailureError';
    this.rawApiError = rawApiError;
    this.attemptedModels = attemptedModels;
  }
}

function cleanString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function roundQuarter(num: number, min: number, max: number): number {
  const clamped = Math.max(min, Math.min(max, Number.isFinite(num) ? num : 0));
  return Math.round(clamped * 4) / 4;
}

function parseJsonResponse<T>(rawText: string | undefined): T {
  const cleaned = (rawText || '')
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  if (!cleaned) {
    throw new Error('EMPTY_AI_RESPONSE: Model trả về nội dung trống.');
  }
  return JSON.parse(cleaned) as T;
}

/**
 * Extracts the exact/verbatim API error string (including status code & status like
 * "429 RESOURCE_EXHAUSTED" or "400 API_KEY_INVALID") without hiding or rewriting it.
 */
export function extractVerbatimApiError(err: unknown): string {
  if (!err) return 'UNKNOWN_API_ERROR';

  if (err instanceof Error) {
    const extra = err as Error & { status?: number | string; code?: number | string };
    const rawMsg = (err.message || '').trim();

    // Try extracting structured Google API JSON error embedded in err.message
    const jsonStart = rawMsg.indexOf('{');
    if (jsonStart !== -1) {
      try {
        const parsed = JSON.parse(rawMsg.slice(jsonStart)) as {
          error?: { code?: number; status?: string; message?: string };
        };
        if (parsed?.error) {
          const parts = [
            parsed.error.code !== undefined ? String(parsed.error.code) : '',
            parsed.error.status || '',
            parsed.error.message ? `— ${parsed.error.message}` : '',
          ].filter(Boolean);
          if (parts.length > 0) {
            return parts.join(' ');
          }
        }
      } catch {
        // Fallback to raw message below
      }
    }

    const prefixParts = [
      extra.status !== undefined && !rawMsg.includes(String(extra.status))
        ? String(extra.status)
        : '',
      extra.code !== undefined && !rawMsg.includes(String(extra.code))
        ? String(extra.code)
        : '',
    ].filter(Boolean);

    return prefixParts.length > 0 ? `${prefixParts.join(' ')} ${rawMsg}`.trim() : rawMsg || String(err);
  }

  try {
    return JSON.stringify(err);
  } catch {
    return String(err);
  }
}

function getEffectiveApiKey(overrideKey?: string): string {
  const key = (overrideKey ?? getStoredApiKey()).trim();
  if (!key) {
    throw new MissingApiKeyError();
  }
  return key;
}

async function generateWithFallback<T>(
  options: {
    apiKey?: string;
    preferredModel?: GeminiModelId;
    onModelAttempt?: (info: ModelAttemptInfo) => void;
  },
  buildParams: (model: FallbackModelId) => Parameters<GoogleGenAI['models']['generateContent']>[0],
  parseResponse: (text: string | undefined) => T
): Promise<GeminiCallResult<T>> {
  const apiKey = getEffectiveApiKey(options.apiKey);
  const models = getFallbackModelOrder(options.preferredModel ?? getStoredModel());
  // Use v1beta so preview models such as gemini-3-flash-preview are supported
  const ai = new GoogleGenAI({ apiKey, apiVersion: 'v1beta' });

  const attemptedModels: { model: FallbackModelId; error: string }[] = [];
  let lastErrorMsg = '';

  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    options.onModelAttempt?.({
      model,
      attemptIndex: i + 1,
      totalAttempts: models.length,
      previousError: lastErrorMsg || undefined,
    });

    try {
      const response = await ai.models.generateContent(buildParams(model));
      const text = response.text;
      if (!text || text.trim().length === 0) {
        throw new Error('EMPTY_AI_RESPONSE: Phản hồi từ AI rỗng.');
      }
      const data = parseResponse(text);
      return { data, usedModel: model };
    } catch (err) {
      const verbatim = extractVerbatimApiError(err);
      lastErrorMsg = verbatim;
      attemptedModels.push({ model, error: verbatim });
      console.warn(`[Gemini Fallback] Model ${model} failed:`, verbatim);
      // Immediately retry with the next model in the fallback list
    }
  }

  throw new GeminiApiFailureError(lastErrorMsg || 'ALL_MODELS_FAILED', attemptedModels);
}

// ============================================================================
// Area 2: Generate 3 creative art ideas, color suggestions, and composition
// ============================================================================
export async function generateArtIdeas(params: {
  topic: string;
  gradeLevel: GradeLevel;
  focusMode: 'ideas' | 'colors' | 'composition' | 'refresh';
  variationSeed?: string;
  apiKey?: string;
  preferredModel?: GeminiModelId;
  onModelAttempt?: (info: ModelAttemptInfo) => void;
}): Promise<GeminiCallResult<IdeasResponse>> {
  const topic = cleanString(params.topic, 120);
  const gradeLevel = params.gradeLevel || 'Lớp 5';
  const focusMode = params.focusMode || 'ideas';
  const variationSeed = cleanString(params.variationSeed || '', 40);

  if (!topic) {
    throw new Error('Em hãy chọn hoặc nhập một chủ đề vẽ trước nhé!');
  }

  const prompt = [
    `Học sinh đang học ${gradeLevel} tại Trường Tiểu học Lê Kim Lăng.`,
    `Chủ đề vẽ: "${topic}".`,
    `Chế độ nhấn mạnh yêu cầu: "${focusMode}" (ideas = gợi ý toàn diện 3 ý tưởng mới lạ; colors = nhấn mạnh cách phối màu sáng tạo; composition = nhấn mạnh cách sắp xếp bố cục chính phụ; refresh = 3 góc nhìn hoàn toàn mới mẻ, khác biệt).`,
    variationSeed ? `Mã làm mới ý tưởng: ${variationSeed}.` : '',
    'Hãy đưa ra đúng 3 ý tưởng sáng tạo KHÁC NHAU bằng tiếng Việt ấm áp, dễ hiểu, phù hợp lứa tuổi tiểu học.',
    'Bắt buộc trả về ĐẦY ĐỦ tất cả các trường: introMessage, creativeReminder, và mảng ideas gồm đúng 3 phần tử.',
    'Lưu ý quan trọng: Chỉ gợi ý mở, khơi nguồn sáng tạo, KHÔNG bắt buộc học sinh sao chép khuôn mẫu, khuyến khích thêm dấu ấn cá nhân.',
  ]
    .filter(Boolean)
    .join('\n');

  return generateWithFallback<IdeasResponse>(
    {
      apiKey: params.apiKey,
      preferredModel: params.preferredModel,
      onModelAttempt: params.onModelAttempt,
    },
    (model) => ({
      model,
      contents: prompt,
      config: {
        systemInstruction:
          'Bạn là cô giáo Mĩ thuật tiểu học giàu kinh nghiệm, thân thiện, sáng tạo và luôn khuyến khích học sinh tự do sáng tạo theo cách riêng của mình.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          required: ['introMessage', 'creativeReminder', 'ideas'],
          properties: {
            introMessage: { type: Type.STRING, description: 'Lời mở đầu khích lệ 1-2 câu ngắn.' },
            creativeReminder: {
              type: Type.STRING,
              description: 'Lời nhắc học sinh tự do sáng tạo không rập khuôn.',
            },
            ideas: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                required: ['title', 'storyHook', 'visualElements', 'colorPalette', 'compositionTip'],
                properties: {
                  title: { type: Type.STRING, description: 'Tên ý tưởng ngắn gọn, hấp dẫn.' },
                  storyHook: {
                    type: Type.STRING,
                    description: 'Mô tả hình ảnh chính và câu chuyện trong tranh.',
                  },
                  visualElements: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                    description: '3-4 chi tiết gợi ý có thể vẽ thêm.',
                  },
                  colorPalette: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      required: ['name', 'hex', 'usage'],
                      properties: {
                        name: { type: Type.STRING },
                        hex: { type: Type.STRING, description: 'Mã màu hex hợp lệ như #38BDF8' },
                        usage: { type: Type.STRING, description: 'Gợi ý tô ở phần nào' },
                      },
                    },
                  },
                  compositionTip: {
                    type: Type.STRING,
                    description: 'Cách sắp xếp hình chính, hình phụ, xa gần.',
                  },
                },
              },
            },
          },
        },
      },
    }),
    (text) => parseJsonResponse<IdeasResponse>(text)
  );
}

// ============================================================================
// Area 3: Step-by-step practice guide (5 mandatory steps)
// ============================================================================
export async function generatePracticeGuide(params: {
  topic: string;
  gradeLevel: GradeLevel;
  apiKey?: string;
  preferredModel?: GeminiModelId;
  onModelAttempt?: (info: ModelAttemptInfo) => void;
}): Promise<GeminiCallResult<PracticeGuideResponse>> {
  const topic = cleanString(params.topic, 120);
  const gradeLevel = params.gradeLevel || 'Lớp 5';

  if (!topic) {
    throw new Error('Em hãy nhập chủ đề hoặc chọn nội dung muốn thực hành nhé!');
  }

  const prompt = [
    `Hãy thiết kế một bài hướng dẫn thực hành vẽ Mĩ thuật theo 5 bước dành cho học sinh ${gradeLevel} về chủ đề: "${topic}".`,
    'Yêu cầu cấu trúc chuẩn:',
    '- Tên bài thực hành',
    '- Mục tiêu cần đạt (2-3 ý ngắn gọn)',
    '- Dụng cụ cần chuẩn bị',
    '- Đúng 5 bước tuần tự:',
    '  + Bước 1: Quan sát và tìm ý tưởng',
    '  + Bước 2: Phác thảo hình ảnh',
    '  + Bước 3: Sắp xếp bố cục',
    '  + Bước 4: Lựa chọn và tô màu',
    '  + Bước 5: Hoàn thiện sản phẩm',
    'Mỗi bước có hướng dẫn ngắn gọn, dễ hiểu, kèm mẹo nhỏ và gợi ý tự do sáng tạo (không ép học sinh vẽ giống hệt mẫu).',
  ].join('\n');

  return generateWithFallback<PracticeGuideResponse>(
    {
      apiKey: params.apiKey,
      preferredModel: params.preferredModel,
      onModelAttempt: params.onModelAttempt,
    },
    (model) => ({
      model,
      contents: prompt,
      config: {
        systemInstruction:
          'Bạn là cô giáo Mĩ thuật tiểu học Trường Lê Kim Lăng. Ngôn ngữ trong sáng, gần gũi, khích lệ học sinh tự tin vẽ theo cảm nhận riêng.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          required: ['lessonTitle', 'objectives', 'materials', 'creativityTip', 'steps'],
          properties: {
            lessonTitle: { type: Type.STRING },
            objectives: { type: Type.ARRAY, items: { type: Type.STRING } },
            materials: { type: Type.ARRAY, items: { type: Type.STRING } },
            creativityTip: { type: Type.STRING },
            steps: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                required: ['stepNumber', 'stepTitle', 'instruction', 'actionTip', 'visualHint'],
                properties: {
                  stepNumber: { type: Type.INTEGER },
                  stepTitle: { type: Type.STRING },
                  instruction: { type: Type.STRING },
                  actionTip: { type: Type.STRING },
                  visualHint: {
                    type: Type.STRING,
                    description: 'Từ khóa minh họa: observe | sketch | layout | color | finish',
                  },
                },
              },
            },
          },
        },
      },
    }),
    (text) => parseJsonResponse<PracticeGuideResponse>(text)
  );
}

// ============================================================================
// Area 4: Gemini Vision real artwork analysis & rubric scoring
// ============================================================================
export async function analyzeDrawing(params: {
  imageBase64: string;
  mimeType: string;
  studentName: string;
  className: string;
  gradeLevel: GradeLevel;
  artworkTitle: string;
  topic: string;
  studentNote?: string;
  apiKey?: string;
  preferredModel?: GeminiModelId;
  onModelAttempt?: (info: ModelAttemptInfo) => void;
}): Promise<GeminiCallResult<DrawingAnalysisResult>> {
  const imageBase64 = cleanString(params.imageBase64, 12_000_000);
  const mimeType = cleanString(params.mimeType, 40);
  const studentName = cleanString(params.studentName, 80) || 'Em học sinh';
  const className = cleanString(params.className, 30) || '5A';
  const gradeLevel = params.gradeLevel || 'Lớp 5';
  const artworkTitle = cleanString(params.artworkTitle, 120) || 'Sản phẩm Mĩ thuật';
  const topic = cleanString(params.topic, 120) || 'Tự chọn';
  const studentNote = cleanString(params.studentNote || '', 400);

  const allowedMimeTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
  if (!imageBase64 || !allowedMimeTypes.includes(mimeType.toLowerCase())) {
    throw new Error('Em hãy tải lên hoặc chụp một ảnh bài vẽ hợp lệ (JPG, PNG, WEBP) nhé!');
  }

  const cleanBase64 = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
  if (!cleanBase64 || cleanBase64.length < 100) {
    throw new Error('Dữ liệu hình ảnh chưa đầy đủ. Em vui lòng chọn lại ảnh bài vẽ.');
  }

  const analysisPrompt = [
    'Hãy quan sát thật kỹ bức ảnh bài vẽ do học sinh gửi lên dưới đây và viết phiếu nhận xét bằng tiếng Việt.',
    `Thông tin bài vẽ: Học sinh ${studentName}, Lớp ${className} (${gradeLevel}).`,
    `Tên bài vẽ: "${artworkTitle}". Chủ đề: "${topic}".`,
    studentNote ? `Điều học sinh muốn cô chú ý: "${studentNote}".` : '',
    '',
    'NGUYÊN TẮC BẮT BUỘC:',
    '1. CHỈ nhận xét những gì quan sát thấy THỰC TẾ trong bức ảnh. Tuyệt đối KHÔNG tự bịa ra nhân vật, màu sắc hoặc chi tiết không có trong ảnh.',
    '2. Nếu ảnh quá mờ, quá tối, bị cắt mất tranh, không nhìn rõ nét vẽ, hoặc KHÔNG phải là bài vẽ/sản phẩm mĩ thuật của học sinh (ví dụ màn hình đen, ảnh chụp trống không, đồ vật không liên quan), đặt isReadable = false, giải thích nhẹ nhàng ở retakeReason để học sinh chụp lại rõ hơn, và đặt toàn bộ điểm = 0.',
    '3. Nếu ảnh nhìn rõ bài vẽ (isReadable = true), hãy đánh giá công tâm, điều chỉnh kỳ vọng phù hợp với học sinh ' +
      gradeLevel +
      ':',
    '   - Không tự động cho điểm tối đa 10/10 nếu còn chi tiết có thể hoàn thiện thêm.',
    '   - Không đánh giá thấp học sinh chỉ vì nét vẽ ngây thơ hoặc chưa khéo tay.',
    '   - Phân biệt rõ điều quan sát được trực tiếp và điều chưa đủ căn cứ kết luận.',
    '   - Chấm 5 tiêu chí (mỗi tiêu chí từ 0 đến 2 điểm, bước nhảy 0.25 hoặc 0.5):',
    '     + contentIdeas (Nội dung, ý tưởng: 0-2)',
    '     + composition (Bố cục: 0-2)',
    '     + linesShapes (Hình ảnh, đường nét: 0-2)',
    '     + color (Màu sắc: 0-2)',
    '     + creativityCompletion (Sự sáng tạo và hoàn thiện: 0-2)',
    '   - Viết nhận xét chung (2-3 câu về đúng bức tranh này), những điểm em đã làm tốt, những điều có thể cải thiện nhẹ nhàng cụ thể, gợi ý cải thiện (bố cục, phối màu, chi tiết), và 1 lời động viên ấm áp.',
  ]
    .filter(Boolean)
    .join('\n');

  return generateWithFallback<DrawingAnalysisResult>(
    {
      apiKey: params.apiKey,
      preferredModel: params.preferredModel,
      onModelAttempt: params.onModelAttempt,
    },
    (model) => ({
      model,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: mimeType === 'image/jpg' ? 'image/jpeg' : mimeType,
              data: cleanBase64,
            },
          },
          { text: analysisPrompt },
        ],
      },
      config: {
        systemInstruction:
          'Bạn là cô giáo Mĩ thuật tiểu học giàu kinh nghiệm, thân thiện, sáng tạo và luôn khuyến khích học sinh. Bạn luôn trung thực với những gì nhìn thấy trong ảnh thực tế.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          required: [
            'isReadable',
            'retakeReason',
            'observedSummary',
            'generalComment',
            'strengths',
            'improvements',
            'suggestionComposition',
            'suggestionColor',
            'suggestionDetail',
            'encouragement',
            'scores',
          ],
          properties: {
            isReadable: {
              type: Type.BOOLEAN,
              description:
                'true nếu ảnh rõ và là sản phẩm mĩ thuật có thể nhận xét; false nếu mờ/tối/không phải bài vẽ.',
            },
            retakeReason: {
              type: Type.STRING,
              description: 'Nếu isReadable=false, hướng dẫn học sinh cách chụp lại rõ hơn.',
            },
            observedSummary: {
              type: Type.STRING,
              description: 'Mô tả ngắn những hình ảnh và màu sắc thực tế quan sát được trong tranh.',
            },
            generalComment: {
              type: Type.STRING,
              description: 'Nhận xét chung 2-3 câu về sản phẩm thực tế.',
            },
            strengths: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '2-4 điểm cụ thể học sinh đã làm tốt.',
            },
            improvements: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '2-3 góp ý nhẹ nhàng, cụ thể.',
            },
            suggestionComposition: { type: Type.STRING, description: 'Gợi ý bố cục.' },
            suggestionColor: { type: Type.STRING, description: 'Gợi ý phối màu.' },
            suggestionDetail: {
              type: Type.STRING,
              description: 'Gợi ý thêm chi tiết nếu phù hợp.',
            },
            encouragement: {
              type: Type.STRING,
              description: 'Câu động viên tích cực dành cho học sinh tiểu học.',
            },
            scores: {
              type: Type.OBJECT,
              required: [
                'contentIdeas',
                'composition',
                'linesShapes',
                'color',
                'creativityCompletion',
              ],
              properties: {
                contentIdeas: { type: Type.NUMBER },
                composition: { type: Type.NUMBER },
                linesShapes: { type: Type.NUMBER },
                color: { type: Type.NUMBER },
                creativityCompletion: { type: Type.NUMBER },
              },
            },
          },
        },
      },
    }),
    (text) => {
      const parsed = parseJsonResponse<{
        isReadable?: boolean;
        retakeReason?: string;
        observedSummary?: string;
        generalComment?: string;
        strengths?: unknown[];
        improvements?: unknown[];
        suggestionComposition?: string;
        suggestionColor?: string;
        suggestionDetail?: string;
        encouragement?: string;
        scores?: {
          contentIdeas?: number;
          composition?: number;
          linesShapes?: number;
          color?: number;
          creativityCompletion?: number;
        };
      }>(text);

      const isReadable = parsed.isReadable !== false && Boolean(parsed.generalComment);

      const sContent = isReadable ? roundQuarter(Number(parsed.scores?.contentIdeas), 0, 2) : 0;
      const sComp = isReadable ? roundQuarter(Number(parsed.scores?.composition), 0, 2) : 0;
      const sLines = isReadable ? roundQuarter(Number(parsed.scores?.linesShapes), 0, 2) : 0;
      const sColor = isReadable ? roundQuarter(Number(parsed.scores?.color), 0, 2) : 0;
      const sCreate = isReadable
        ? roundQuarter(Number(parsed.scores?.creativityCompletion), 0, 2)
        : 0;
      const total = Math.round((sContent + sComp + sLines + sColor + sCreate) * 100) / 100;

      return {
        isReadable,
        retakeReason: cleanString(parsed.retakeReason, 600),
        observedSummary: cleanString(parsed.observedSummary, 800),
        generalComment: cleanString(parsed.generalComment, 1500),
        strengths: Array.isArray(parsed.strengths)
          ? parsed.strengths
              .slice(0, 6)
              .map((s: unknown) => cleanString(s, 300))
              .filter(Boolean)
          : [],
        improvements: Array.isArray(parsed.improvements)
          ? parsed.improvements
              .slice(0, 6)
              .map((s: unknown) => cleanString(s, 300))
              .filter(Boolean)
          : [],
        suggestionComposition: cleanString(parsed.suggestionComposition, 800),
        suggestionColor: cleanString(parsed.suggestionColor, 800),
        suggestionDetail: cleanString(parsed.suggestionDetail, 800),
        encouragement: cleanString(parsed.encouragement, 600),
        scores: {
          contentIdeas: sContent,
          composition: sComp,
          linesShapes: sLines,
          color: sColor,
          creativityCompletion: sCreate,
          total,
        },
      };
    }
  );
}

// ============================================================================
// Area 6: AI Safety Quiz summary & personalized encouragement
// ============================================================================
export async function generateSafetyFeedback(params: {
  score: number;
  total: number;
  missedTopics: string[];
  apiKey?: string;
  preferredModel?: GeminiModelId;
  onModelAttempt?: (info: ModelAttemptInfo) => void;
}): Promise<GeminiCallResult<{ feedback: string }>> {
  const score = Number(params.score ?? 0);
  const total = Number(params.total ?? 5);
  const missedTopics = Array.isArray(params.missedTopics)
    ? params.missedTopics
        .slice(0, 5)
        .map((t) => cleanString(t, 120))
        .filter(Boolean)
    : [];

  const prompt = [
    `Học sinh lớp 5 vừa hoàn thành trò chơi trắc nghiệm "Em sử dụng AI như thế nào cho an toàn?" với kết quả ${score}/${total} câu đúng.`,
    missedTopics.length > 0
      ? `Các tình huống em còn nhầm lẫn: ${missedTopics.join('; ')}.`
      : 'Em đã trả lời đúng tất cả các tình huống!',
    'Hãy viết lời khen ngợi thân thiện, dễ thương và giải thích ngắn gọn giúp em ghi nhớ quy tắc dùng AI an toàn trong môn Mĩ thuật (tối đa 4 câu).',
  ].join('\n');

  return generateWithFallback<{ feedback: string }>(
    {
      apiKey: params.apiKey,
      preferredModel: params.preferredModel,
      onModelAttempt: params.onModelAttempt,
    },
    (model) => ({
      model,
      contents: prompt,
      config: {
        systemInstruction:
          'Bạn là robot trợ lý Mĩ thuật thân thiện của Trường Tiểu học Lê Kim Lăng, luôn khuyến khích học sinh sáng tạo an toàn và trung thực.',
      },
    }),
    (text) => ({ feedback: (text || '').trim() })
  );
}
