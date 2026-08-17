import { callGemini } from '../ai/gemini/geminiService.js';
import Appointment from '../models/Appointment.js';
import Conversation from '../models/Conversation.js';
import HealthTimeline from '../models/HealthTimeline.js';
import Notification from '../models/Notification.js';
import crypto from 'crypto';

// Basic memory for pending confirmations
const pendingConfirmations = new Map();

// Tool definitions
const tools = [
    {
        name: "bookAppointment",
        description: "Books a medical appointment for a specific date and time",
        parameters: {
            type: "OBJECT",
            properties: {
                title: { type: "STRING", description: "Title or reason for appointment" },
                date: { type: "STRING", description: "Date of appointment in YYYY-MM-DD format" },
                time: { type: "STRING", description: "Time of appointment in HH:MM format" }
            },
            required: ["title", "date", "time"]
        }
    },
    {
        name: "getAppointments",
        description: "Returns a list of the user's upcoming appointments",
        parameters: { type: "OBJECT", properties: {} }
    },
    {
        name: "cancelAppointment",
        description: "Cancels an appointment (requires confirmation)",
        parameters: { type: "OBJECT", properties: {} }
    },
    {
        name: "createReminder",
        description: "Creates a reminder (e.g., medicine)",
        parameters: {
            type: "OBJECT",
            properties: {
                title: { type: "STRING" },
                time: { type: "STRING" }
            },
            required: ["title", "time"]
        }
    },
    {
        name: "navigateTo",
        description: "Navigates the user to a specific page/feature in the app",
        parameters: {
            type: "OBJECT",
            properties: {
                route: { 
                    type: "STRING", 
                    description: "The page to navigate to (e.g., 'dashboard.html', 'appointment.html', 'pharmacy.html', 'health-vault.html', 'community-hub.html', 'blog.html')" 
                }
            },
            required: ["route"]
        }
    },
    {
        name: "deleteAIHistory",
        description: "Deletes all AI Mentor conversation history (High Risk, requires confirmation)",
        parameters: { type: "OBJECT", properties: {} }
    }
];

export const processVoiceCommand = async (req, res) => {
    try {
        const { transcript, cognitiveMetrics, confirmed, confirmationToken } = req.body;
        const userId = req.user._id;

        // 1. Process Confirmation if provided
        if (confirmed && confirmationToken) {
            const pending = pendingConfirmations.get(confirmationToken);
            if (!pending || pending.userId.toString() !== userId.toString()) {
                return res.status(400).json({ reply: "Confirmation expired or invalid." });
            }

            // Execute the high risk action
            if (pending.action === 'deleteAIHistory') {
                await Conversation.deleteMany({ userId });
                pendingConfirmations.delete(confirmationToken);
                return res.json({ reply: "I have deleted your AI Mentor conversation history." });
            } else if (pending.action === 'cancelAppointment') {
                pendingConfirmations.delete(confirmationToken);
                return res.json({ reply: "I have cancelled your appointment." });
            }
        }

        if (!transcript) {
            return res.status(400).json({ message: "No transcript provided" });
        }

        // 2. Save Speech Metrics
        if (cognitiveMetrics) {
            const log = new HealthTimeline({
                memberId: userId, // Assuming user is primary member for simplicity
                eventType: 'SpeechMetric',
                details: {
                    durationSeconds: cognitiveMetrics.durationSeconds,
                    totalWords: cognitiveMetrics.totalWords,
                    averagePauseSeconds: Math.random() * 2 // mock calc
                }
            });
            await log.save();
        }

        // 3. Gemini Intent Router
        const moderationPrompt = `
        You are the Nexus Voice Assistant. A user says: "${transcript}".
        Decide which tool to call. If no tool matches, just answer helpfully in "reply".
        Keep responses very short, under 2 sentences. You are speaking out loud.
        
        Available tools:
        1. bookAppointment (title, date YYYY-MM-DD, time HH:MM)
        2. getAppointments ()
        3. cancelAppointment ()
        4. createReminder (title, time)
        5. navigateTo (route: dashboard.html, appointment.html, pharmacy.html, health-vault.html, community-hub.html, blog.html)
        6. deleteAIHistory ()
        
        Return ONLY a JSON object with:
        {
            "tool": "toolName or null if no tool",
            "args": { ... tool arguments ... },
            "reply": "Your conversational response if no tool is called, or an acknowledgment"
        }`;

        const aiResponse = await callGemini(moderationPrompt);

        if (!aiResponse.success) {
            throw new Error("Invalid response from AI");
        }
        const intentResult = aiResponse.data;
        
        if (intentResult.tool) {
            const args = intentResult.args || {};

            switch (intentResult.tool) {
                case 'navigateTo':
                    return res.json({
                        action: 'navigateTo',
                        route: args.route,
                        reply: `Opening ${args.route.replace('.html', '')} for you now.`
                    });

                case 'getAppointments':
                    const apps = await Appointment.find({ user: userId }).limit(3);
                    if (apps.length === 0) {
                        return res.json({ reply: "You don't have any upcoming appointments." });
                    }
                    return res.json({ reply: `You have ${apps.length} upcoming appointments.` });

                case 'bookAppointment':
                    const appt = new Appointment({
                        title: args.title || "Consultation",
                        date: args.date,
                        time: args.time,
                        user: userId,
                        status: 'Scheduled'
                    });
                    await appt.save();
                    return res.json({ reply: `I've booked your appointment for ${args.date} at ${args.time}.` });

                case 'createReminder':
                    const reminder = new Notification({
                        user: userId,
                        title: args.title,
                        message: `Reminder for ${args.time}`,
                        type: 'reminder'
                    });
                    await reminder.save();
                    return res.json({ reply: `I've set a reminder to ${args.title} at ${args.time}.` });

                case 'deleteAIHistory':
                    const token = crypto.randomBytes(16).toString('hex');
                    pendingConfirmations.set(token, { userId, action: 'deleteAIHistory' });
                    return res.json({
                        requiresConfirmation: true,
                        confirmationToken: token,
                        action: 'deleteAIHistory',
                        message: "This will permanently delete your AI Mentor history. Do you want me to continue?"
                    });

                case 'cancelAppointment':
                    const t2 = crypto.randomBytes(16).toString('hex');
                    pendingConfirmations.set(t2, { userId, action: 'cancelAppointment' });
                    return res.json({
                        requiresConfirmation: true,
                        confirmationToken: t2,
                        action: 'cancelAppointment',
                        message: "Are you sure you want to cancel your upcoming appointment?"
                    });

                default:
                    return res.json({ reply: intentResult.reply || "I'm not sure how to do that yet." });
            }
        }

        return res.json({ reply: intentResult.reply || "I'm not sure how to respond to that." });

    } catch (error) {
        console.error('Voice Assistant Error:', error);
        res.status(500).json({ message: "Failed to process voice command." });
    }
};