import 'dotenv/config';
import { simplifyMedicalText } from './backend/ai/gemini/geminiService.js';

(async () => {
    const res = await simplifyMedicalText("Hyperkalemia", "en", "adult");
    console.log(res);
})();
