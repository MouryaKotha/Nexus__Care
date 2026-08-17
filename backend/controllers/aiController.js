import Conversation from '../models/Conversation.js';
import CognitiveLog from '../models/CognitiveLog.js';
import { generateMentorResponse, analyzeSymptoms, simplifyMedicalText } from '../ai/gemini/geminiService.js';

// Helper to get or create conversation history
const getConversationHistory = async (userId, aiType) => {
    let conv = await Conversation.findOne({ userId, aiType });
    if (!conv) {
        conv = new Conversation({ userId, aiType, messages: [] });
    }
    return conv;
};

// Format history for context
const formatHistory = (messages) => {
    return messages.map(m => `${m.role === 'user' ? 'User' : 'AI'}: ${m.content}`).join('\n');
};

export const symptomCheck = async (req, res) => {
    try {
        const { symptoms, lang, bodyPart, additionalDescription } = req.body;
        if (!symptoms) return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Symptoms are required' } });

        const conv = await getConversationHistory(req.user._id, 'symptom');
        
        const aiResponse = await analyzeSymptoms(bodyPart, symptoms, additionalDescription, lang);
        if (!aiResponse.success) {
            return res.status(500).json(aiResponse);
        }

        // Save to memory
        const userMessage = bodyPart ? `[Body Part: ${bodyPart}] ${symptoms}` : symptoms;
        conv.messages.push({ role: 'user', content: userMessage });
        conv.messages.push({ role: 'model', content: JSON.stringify(aiResponse.data) });
        await conv.save();

        res.status(200).json(aiResponse);
    } catch (error) {
        console.error('Symptom Check Error:', error);
        res.status(500).json({ success: false, error: { code: 'SERVER_ERROR', message: 'Failed to process symptoms' } });
    }
};

// Basic in-memory rate limiting
const rateLimitCache = new Map();
const RATE_LIMIT_WINDOW_MS = 60000; // 1 minute
const MAX_REQUESTS_PER_WINDOW = 5;

const checkRateLimit = (userId) => {
    const now = Date.now();
    const userLimits = rateLimitCache.get(userId.toString()) || [];
    const validRequests = userLimits.filter(time => now - time < RATE_LIMIT_WINDOW_MS);
    
    if (validRequests.length >= MAX_REQUESTS_PER_WINDOW) {
        return false;
    }
    
    validRequests.push(now);
    rateLimitCache.set(userId.toString(), validRequests);
    return true;
};

export const mentorAI = async (req, res) => {
    try {
        const { message, lang = 'en', cognitiveMetrics } = req.body;
        
        // 1. Input Validation
        if (!message || typeof message !== 'string' || message.trim().length === 0) {
            return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Please enter a valid message before sending.' } });
        }
        if (message.length > 4000) {
            return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Message is too long. Please limit to 4000 characters.' } });
        }
        
        // 2. Rate Limiting
        if (!checkRateLimit(req.user._id)) {
            return res.status(429).json({ success: false, error: { code: 'RATE_LIMIT_EXCEEDED', message: 'AI Mentor is temporarily busy. Please try again shortly.' } });
        }

        console.log(`[AI Mentor] Request received from user ${req.user._id}`);

        // 3. Conversation Loading
        const conv = await getConversationHistory(req.user._id, 'mentor');
        const historyContext = formatHistory(conv.messages.slice(-10)); // Limit to last 10 messages

        console.log(`[AI Mentor] Sending request to Gemini`);
        // 4. Gemini Request
        const aiResponse = await generateMentorResponse(message, req.user, historyContext, lang);
        
        if (!aiResponse.success || !aiResponse.data || !aiResponse.data.reply) {
            console.error('[AI Mentor] Gemini request failed or returned invalid response');
            return res.status(500).json({ success: false, error: { code: 'AI_SERVICE_INVALID_RESPONSE', message: 'AI Mentor is temporarily unavailable. Please try again.' } });
        }

        console.log(`[AI Mentor] Gemini response received`);

        // 5. Save only on success
        conv.messages.push({ role: 'user', content: message.trim() });
        conv.messages.push({ role: 'model', content: aiResponse.data.reply });
        await conv.save();

        console.log(`[AI Mentor] Conversation saved`);

        // 6. Cognitive Metrics (Voice Mode only)
        if (cognitiveMetrics && cognitiveMetrics.isVoice) {
            const log = new CognitiveLog({
                userId: req.user._id,
                transcript: message,
                responseTimeMs: cognitiveMetrics.responseTimeMs || 0,
                totalWords: cognitiveMetrics.totalWords || 0,
                avgSentenceLength: cognitiveMetrics.avgSentenceLength || 0
            });
            await log.save();
        }

        // 7. Structured Response
        res.status(200).json(aiResponse);
    } catch (error) {
        console.error('Mentor AI Error:', error);
        res.status(500).json({ success: false, error: { code: 'SERVER_ERROR', message: 'AI Mentor is temporarily unavailable. Please try again.' } });
    }
};

export const mediTranslate = async (req, res) => {
    try {
        const { text, lang, level } = req.body;
        if (!text) return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Text is required' } });

        const aiResponse = await simplifyMedicalText(text, lang, level);
        if (!aiResponse.success) {
            return res.status(500).json(aiResponse);
        }

        // Optional: Save translations to history if needed
        const conv = await getConversationHistory(req.user._id, 'translator');
        conv.messages.push({ role: 'user', content: `Translate to ${lang}: ${text}` });
        conv.messages.push({ role: 'model', content: aiResponse.data.simplifiedText });
        await conv.save();

        res.status(200).json(aiResponse);
    } catch (error) {
        console.error('Translator Error:', error);
        res.status(500).json({ success: false, error: { code: 'SERVER_ERROR', message: 'Failed to translate' } });
    }
};
