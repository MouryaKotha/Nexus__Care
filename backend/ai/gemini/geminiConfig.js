import { GoogleGenAI } from '@google/genai';

let aiInstance = null;

export const getAI = () => {
    if (!aiInstance) {
        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey) {
            throw new Error('GEMINI_API_KEY is not defined in environment variables.');
        }
        aiInstance = new GoogleGenAI({ apiKey });
    }
    return aiInstance;
};

export const getModelName = () => {
    return process.env.GEMINI_MODEL || 'gemini-2.5-flash';
};
