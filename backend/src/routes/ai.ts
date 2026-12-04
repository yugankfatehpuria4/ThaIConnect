// AI assistant chat (/ai/chat).

import { Router, type Request, type Response } from 'express';
import { ChatMessageSchema } from '@thalai/shared';
import { generateClinicalAssistantReply } from '../services/clinicalChat';
import { anyRole, authMiddleware } from '../middleware/auth';
import { generalLimiter } from '../middleware/rateLimits';
import { getAiServiceConfig } from './helpers';

const router = Router();

// ─── AI Chat Proxy (issue #18 — frontend now calls /api/ai/chat, not localhost) ─
router.post('/ai/chat', authMiddleware, anyRole, generalLimiter, async (req: Request, res: Response) => {
  const parsed = ChatMessageSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'message is required' });
  }
  const { message, apiKey, model } = parsed.data;

  // 1. Attempt connection to Python AI service (if running)
  try {
    const ai = getAiServiceConfig();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const upstream = await fetch(`${ai.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': ai.apiKey },
      body: JSON.stringify({ message, apiKey, model }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (upstream.ok) {
      const data = await upstream.json();
      return res.json(data);
    }
  } catch (err) {
    console.warn('Python AI service unreachable, delegating to direct LLM or clinical engine:', (err as any)?.message || err);
  }

  // 2. Direct LLM call (Groq / OpenAI compatible)
  const effectiveApiKey =
    apiKey ||
    process.env.GROQ_API_KEY ||
    process.env.OPENAI_API_KEY ||
    '';

  const effectiveBaseUrl =
    process.env.OPENAI_BASE_URL ||
    (effectiveApiKey.startsWith('gsk_') ? 'https://api.groq.com/openai/v1' : 'https://api.openai.com/v1');

  const effectiveModel =
    model ||
    (effectiveApiKey.startsWith('gsk_') ? 'openai/gpt-oss-120b' : 'gpt-4o-mini');

  if (effectiveApiKey && !effectiveApiKey.startsWith('your_')) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      const llmResp = await fetch(`${effectiveBaseUrl.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${effectiveApiKey}`,
        },
        body: JSON.stringify({
          model: effectiveModel,
          messages: [
            {
              role: 'system',
              content:
                'You are a helpful medical and administrative assistant for ThalAI Connect, a blood donation platform for thalassemia patients. Keep answers clear, supportive, and concise. Do not provide specific medical diagnoses — always recommend consulting a doctor for medical decisions. Format: short paragraphs or simple bullet points starting with "- ", and **bold** for key terms only. Never use tables, headings, or HTML.',
            },
            { role: 'user', content: message },
          ],
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (llmResp.ok) {
        const data: any = await llmResp.json();
        const reply = data.choices?.[0]?.message?.content;
        if (reply) {
          return res.json({ reply, mode: 'cloud' });
        }
      } else if (effectiveApiKey.startsWith('gsk_') && effectiveModel !== 'llama-3.3-70b-versatile') {
        // Fallback model on Groq if primary model is rate-limited
        const fbCtrl = new AbortController();
        const fbTimer = setTimeout(() => fbCtrl.abort(), 8000);
        const fbResp = await fetch(`${effectiveBaseUrl.replace(/\/$/, '')}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${effectiveApiKey}`,
          },
          body: JSON.stringify({
            model: 'llama-3.3-70b-versatile',
            messages: [
              {
                role: 'system',
                content:
                  'You are a helpful medical assistant for ThalAI Connect for thalassemia patients. Keep answers clear, supportive, and concise with simple bullet points starting with "- ", and **bold** for key terms.',
              },
              { role: 'user', content: message },
            ],
          }),
          signal: fbCtrl.signal,
        });
        clearTimeout(fbTimer);
        if (fbResp.ok) {
          const fbData: any = await fbResp.json();
          const reply = fbData.choices?.[0]?.message?.content;
          if (reply) {
            return res.json({ reply, mode: 'cloud-fallback' });
          }
        }
      }
    } catch (llmErr) {
      console.warn('Direct LLM call failed or timed out:', (llmErr as any)?.message || llmErr);
    }
  }

  // 3. Clinical Assistant Engine fallback
  const clinicalReply = generateClinicalAssistantReply(message);
  return res.json({ reply: clinicalReply, mode: 'clinical-assistant' });
});

export default router;
