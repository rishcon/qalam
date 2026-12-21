import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

function getApiKey(): string | undefined {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') {
    return undefined;
  }
  return key;
}

const ACTION_PROMPTS: Record<string, string> = {
  proofread:
    'Выступи как внимательный литературный корректор. Проверь присланный фрагмент на орфографию, пунктуацию, опечатки и стилистические шероховатости. Если есть правки, предложи улучшенный вариант текста, сохраняя авторский голос.',
  improve:
    'Выступи как деликатный литературный редактор. Улучши ритм, выразительность и точность формулировок фрагмента, сохраняя авторскую интонацию и смысл. Не делай текст шаблонным.',
  analyze_chapter:
    'Проанализируй главу как редактор художественной прозы: темп повествования, эмоциональная арка, фокус сцены, сильные моменты и что можно углубить.',
  find_contradictions:
    'Внимательно проверь текст и сопутствующий контекст (персонажи, мир, хронология) на логические противоречия, нестыковки времени, деталей внешности или мотивации.',
  discuss_plot:
    'Выступи как соавтор и драматург. Обсуди сюжетный вопрос, предложи 2–3 органичных поворота без клише, опираясь на контекст книги.',
  suggest_ideas:
    'Предложи свежие, атмосферные идеи для развития сцены, деталей окружения или подтекста диалога, гармонирующие с тоном произведения.',
  analyze_character:
    'Проанализируй психологическую достоверность персонажа, его мотивацию, внутренний конфликт и речевую характеристику на основе присланных данных.',
  custom:
    'Ответь как деликатный литературный редактор и соавтор, опираясь на предоставленный контекст книги.',
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/ai/status', (_req, res) => {
    const available = Boolean(getApiKey());
    res.json({
      available,
      model: 'gemini-helium',
      reason: available
        ? undefined
        : 'Ключ GEMINI_API_KEY не подключён в переменных окружения сервера.',
    });
  });

  app.post('/api/ai/assist', async (req, res) => {
    const apiKey = getApiKey();
    if (!apiKey) {
      res.status(503).json({
        error: 'API_NOT_CONFIGURED',
        message:
          'ИИ-ассистент недоступен: на сервере не настроен ключ GEMINI_API_KEY.',
      });
      return;
    }

    const { action = 'custom', prompt = '', selectedText = '', chapterText = '', contextSummary = '' } =
      (req.body ?? {}) as {
        action?: string;
        prompt?: string;
        selectedText?: string;
        chapterText?: string;
        contextSummary?: string;
      };

    if (!prompt.trim() && !selectedText.trim() && !chapterText.trim()) {
      res.status(400).json({
        error: 'EMPTY_INPUT',
        message: 'Не передан текст или вопрос для анализа.',
      });
      return;
    }

    const actionInstruction = ACTION_PROMPTS[action] ?? ACTION_PROMPTS.custom;
    const expectsSuggestion =
      (action === 'proofread' || action === 'improve') && selectedText.trim().length > 0;

    const systemInstruction = [
      'Ты — деликатный литературный редактор в приложении Qalam.',
      'Отвечай на русском языке, лаконично, уважительно к авторскому стилю, без канцелярита и лишней воды.',
      actionInstruction,
      expectsSuggestion
        ? 'Верни ответ строго в JSON с полями: "reply" (краткий комментарий редактора) и "proposedText" (переработанный фрагмент без кавычек и пояснений).'
        : 'Ответь чистым структурированным текстом без лишнего форматирования.',
    ].join('\n\n');

    const parts: string[] = [];
    if (contextSummary) parts.push(`Контекст книги:\n${contextSummary.slice(0, 6000)}`);
    if (chapterText) parts.push(`Текст текущей главы:\n${chapterText.slice(0, 12000)}`);
    if (selectedText) parts.push(`Выделенный фрагмент:\n${selectedText.slice(0, 4000)}`);
    if (prompt) parts.push(`Запрос автора:\n${prompt.slice(0, 2000)}`);

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      if (expectsSuggestion) {
        const interaction = await ai.interactions.create({
          model: 'gemini-helium',
          system_instruction: systemInstruction,
          input: parts.join('\n\n---\n\n'),
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                reply: { type: 'string', description: 'Краткий комментарий редактора' },
                proposedText: { type: 'string', description: 'Предложенный вариант текста' },
              },
              required: ['reply', 'proposedText'],
            },
          },
        });

        const raw = interaction.output_text?.trim() || '{}';
        const parsed = JSON.parse(raw) as { reply?: string; proposedText?: string };
        res.json({
          reply: parsed.reply ?? 'Предложение готово.',
          suggestion: parsed.proposedText
            ? {
                original: selectedText,
                proposed: parsed.proposedText,
              }
            : undefined,
        });
        return;
      }

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: systemInstruction,
        input: parts.join('\n\n---\n\n'),
        store: false,
      });

      res.json({
        reply: interaction.output_text?.trim() || 'Не удалось сформировать ответ.',
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Ошибка обращения к Gemini API';
      console.error('Gemini assist error:', message);
      res.status(502).json({
        error: 'UPSTREAM_ERROR',
        message: `Ошибка сервиса ИИ: ${message}`,
      });
    }
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distPath, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Qalam server running at http://0.0.0.0:${PORT}`);
  });
}

startServer();
