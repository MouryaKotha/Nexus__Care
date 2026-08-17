import { getAI, getModelName } from './geminiConfig.js';
import { getMentorPrompt } from '../prompts/mentorPrompt.js';
import { getSymptomPrompt } from '../prompts/symptomPrompt.js';
import { getTranslatePrompt } from '../prompts/translatorPrompt.js';

export const callGemini = async (prompt) => {
    try {
        const ai = getAI();
        const response = await ai.models.generateContent({
            model: getModelName(),
            contents: prompt,
            config: {
                responseMimeType: "application/json"
            }
        });
        return { success: true, data: JSON.parse(response.text) };
    } catch (error) {
        console.error('Gemini Service Error:', error);
        return { 
            success: false, 
            error: {
                code: 'AI_SERVICE_ERROR',
                message: 'Unable to process the request right now.'
            } 
        };
    }
};

export const generateMentorResponse = async (message, userProfile, historyContext, lang) => {
    const prompt = getMentorPrompt(message, userProfile, historyContext, lang);
    return await callGemini(prompt);
};

export const analyzeSymptoms = async (bodyPart, symptoms, additionalDescription, lang) => {
    const prompt = getSymptomPrompt(bodyPart, symptoms, additionalDescription, lang);
    return await callGemini(prompt);
};

export const simplifyMedicalText = async (text, lang, level) => {
    const prompt = getTranslatePrompt(text, lang, level);
    return await callGemini(prompt);
};
