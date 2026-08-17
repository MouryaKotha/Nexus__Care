/**
 * AI Mentor - Static Healthcare Assistant for Elderly Patients
 * Includes a Siri-like Continuous Voice Mode
 */

class AIMentor {
    constructor() {
        this.chatMessages = document.getElementById('chatMessages');
        this.userInput = document.getElementById('mentorInput');
        this.sendBtn = document.getElementById('sendBtn');
        this.isTyping = false;
        
        // Siri UI Elements
        this.siriOrbContainer = document.getElementById('siriOrbContainer');
        this.siriOrbBtn = document.getElementById('siriOrbBtn');
        this.siriStatusText = document.getElementById('siriStatusText');
        
        // Voice State
        this.isContinuousVoiceMode = false;
        this.synth = window.speechSynthesis;
        this.voice = null;

        this.init();
    }

    init() {
        if (!this.chatMessages || !this.userInput) return;

        this.sendBtn.addEventListener('click', () => this.handleUserMessage());
        this.userInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                if (!e.shiftKey) {
                    e.preventDefault();
                    this.handleUserMessage();
                }
            }
        });

        // Setup Speech Recognition
        this.SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (this.SpeechRecognition) {
            this.recognition = new this.SpeechRecognition();
            this.recognition.continuous = false;
            this.recognition.interimResults = false;
            this.recognition.lang = 'en-US';
            
            this.recognition.onstart = () => {
                if (this.isContinuousVoiceMode) {
                    this.setSiriState('listening', 'Listening...');
                }
            };
            
            this.recognition.onresult = (event) => {
                const transcript = event.results[0][0].transcript;
                this.userInput.value = transcript;
                this.handleUserMessage(); 
            };
            
            this.recognition.onerror = (event) => {
                console.error("Speech recognition error", event.error);
                if (event.error === 'not-allowed') {
                    alert("Microphone access denied. Please allow microphone permissions to use the voice assistant.");
                    this.stopContinuousMode();
                } else if (this.isContinuousVoiceMode && event.error !== 'aborted') {
                    // Try to restart if it's a minor error (e.g. no-speech)
                    setTimeout(() => {
                        if (this.isContinuousVoiceMode && !this.synth.speaking) {
                            try { this.recognition.start(); } catch(e){}
                        }
                    }, 1000);
                }
            };
            
            this.recognition.onend = () => {
                // If in continuous mode and not currently speaking the response, we should listen again
                if (this.isContinuousVoiceMode && !this.synth.speaking && !this.isTyping) {
                    try { this.recognition.start(); } catch(e){}
                }
            };

            // Setup Siri Orb Click Event
            if (this.siriOrbBtn) {
                this.siriOrbBtn.addEventListener('click', () => this.toggleContinuousMode());
            }

            // Pre-load voices
            this.loadVoices();
            if (speechSynthesis.onvoiceschanged !== undefined) {
                speechSynthesis.onvoiceschanged = this.loadVoices.bind(this);
            }

        } else {
            // Hide Siri orb if Speech Recognition is not supported by browser
            if (this.siriOrbContainer) this.siriOrbContainer.style.display = 'none';
        }

        // Scheduled Greetings based on time of day
        setTimeout(() => {
            const hour = new Date().getHours();
            let greeting = "Hello there! I'm your Nexus Care AI Mentor. How can I help you today?";
            
            if (hour >= 5 && hour < 12) {
                greeting = "Good morning! How did you sleep?";
            } else if (hour >= 12 && hour < 17) {
                greeting = "Have you had lunch today?";
            } else if (hour >= 17 && hour < 21) {
                greeting = "Would you like to do today's memory exercise?";
            } else {
                greeting = "Don't forget your evening medicine.";
            }

            this.addMessage(greeting, 'ai');
        }, 500);

        // Setup quick action buttons
        document.querySelectorAll('.action-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                if (this.isTyping || this.isContinuousVoiceMode) return;
                // Don't auto-send Cognitive Report or Emergency
                if (btn.innerText.includes('Cognitive') || btn.innerText.includes('Emergency')) return;
                const text = btn.innerText.trim();
                this.handleUserMessage(text);
            });
        });

        // Setup quick prompts
        document.querySelectorAll('.prompt-chip').forEach(chip => {
            chip.addEventListener('click', () => {
                if (this.isTyping || this.isContinuousVoiceMode) return;
                const text = chip.innerText.trim();
                this.handleUserMessage(text);
            });
        });
    }

    loadVoices() {
        const voices = this.synth.getVoices();
        // Try to find a natural English female voice (Google UK/US Female, Samantha, Microsoft Zira, etc.)
        this.voice = voices.find(v => (v.name.includes('Female') || v.name.includes('Samantha') || v.name.includes('Zira') || v.name.includes('Google UK English Female')) && v.lang.startsWith('en')) 
                  || voices.find(v => v.lang.startsWith('en')) 
                  || voices[0];
    }

    toggleContinuousMode() {
        if (this.isContinuousVoiceMode) {
            this.stopContinuousMode();
        } else {
            this.startContinuousMode();
        }
    }

    startContinuousMode() {
        this.isContinuousVoiceMode = true;
        this.siriOrbContainer.classList.add('active');
        try {
            this.recognitionStartTime = Date.now();
            this.recognition.start();
        } catch(e) {
            console.log("Recognition already started");
        }
    }

    stopContinuousMode() {
        this.isContinuousVoiceMode = false;
        this.siriOrbContainer.classList.remove('active');
        this.setSiriState('idle', 'Tap to speak');
        this.recognition.stop();
        this.synth.cancel(); // Stop any ongoing speech
    }

    setSiriState(state, text) {
        if (!this.siriOrbContainer) return;
        
        // Remove all states
        this.siriOrbContainer.classList.remove('listening', 'speaking');
        
        if (state !== 'idle') {
            this.siriOrbContainer.classList.add(state);
        }
        
        if (this.siriStatusText) {
            this.siriStatusText.textContent = text;
        }
    }

    speakResponse(text) {
        if (!this.isContinuousVoiceMode) return;
        
        this.setSiriState('speaking', 'Speaking...');
        
        // Strip markdown and HTML tags for speech
        const cleanText = text.replace(/<[^>]*>?/gm, '').replace(/\*/g, '').trim();
        
        const utterance = new SpeechSynthesisUtterance(cleanText);
        if (this.voice) utterance.voice = this.voice;
        utterance.rate = 1.0;
        utterance.pitch = 1.1; // Slightly higher pitch often sounds more natural female

        utterance.onend = () => {
            if (this.isContinuousVoiceMode) {
                // Resume listening automatically after speaking finishes
                this.setSiriState('listening', 'Listening...');
                setTimeout(() => {
                    try { 
                        this.recognitionStartTime = Date.now();
                        this.recognition.start(); 
                    } catch(e){}
                }, 300);
            }
        };

        utterance.onerror = (e) => {
            console.error("Speech synthesis error", e);
            if (this.isContinuousVoiceMode) {
                this.setSiriState('listening', 'Listening...');
                setTimeout(() => {
                    try { this.recognition.start(); } catch(e){}
                }, 300);
            }
        };

        this.synth.speak(utterance);
    }

    async handleUserMessage(retryText = null) {
        if (this.isTyping) return;
        const text = retryText || this.userInput.value.trim();
        
        // 1. Input Validation
        if (!text || text.length === 0) {
            this.addErrorWithRetry("Please enter a message before sending.", "");
            return;
        }
        if (text.length > 4000) {
            this.addErrorWithRetry("Message is too long. Please limit to 4000 characters.", "");
            return;
        }

        // If user types manually while in voice mode, pause recognition temporarily
        if (this.isContinuousVoiceMode) {
            this.recognition.stop();
            this.synth.cancel();
            this.setSiriState('idle', 'Processing...');
        }

        // Only add user message to chat if it's a new message (not a retry)
        if (!retryText) {
            this.addMessage(text, 'user');
            this.userInput.value = '';
        }
        
        this.isTyping = true;
        this.sendBtn.disabled = true;
        this.userInput.disabled = true;
        
        const loadingId = this.addLoadingIndicator();

        try {
            const token = window.authStore?.token || localStorage.getItem('nexus_token');
            if (!token) {
                this.removeLoadingIndicator(loadingId);
                const msg = "Your session has expired. Please log in again.";
                this.addMessage(msg, 'ai');
                if (this.isContinuousVoiceMode) this.speakResponse(msg);
                this.enableInput();
                return;
            }

            // Extract language if set in UI, otherwise default to en
            const langSelect = document.getElementById('languageSelect');
            let lang = 'en';
            if (langSelect && langSelect.value) {
                const val = langSelect.value;
                if (val.startsWith('te')) lang = 'te';
                else if (val.startsWith('hi')) lang = 'hi';
            }

            // Calculate Cognitive Metrics if this was a voice interaction
            let cognitiveMetrics = null;
            if (this.isContinuousVoiceMode) {
                const words = text.split(/\s+/).filter(w => w.length > 0);
                const totalWords = words.length;
                const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 0);
                const avgSentenceLength = sentences.length > 0 ? totalWords / sentences.length : totalWords;
                
                const responseTimeMs = this.recognitionStartTime ? (Date.now() - this.recognitionStartTime) : 2000;

                cognitiveMetrics = {
                    isVoice: true,
                    responseTimeMs,
                    totalWords,
                    avgSentenceLength
                };
            }
            
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 15000); // 15 second timeout

            const apiUrl = (window.API_BASE_URL || '') + '/api/ai/mentor';

            // FAST-PATH STATIC OFFLINE ENGINE (Bypass Gemini API)
            const lowerText = text.toLowerCase();
            const staticResponses = [
                { match: ["hello", "hi", "hey"], reply: "Hello! I am your Nexus Care AI Mentor. How are you feeling today? You can ask me about your daily schedule or general health tips." },
                { match: ["chest pain", "heart", "chest"], reply: "⚠️ Chest pain can be a sign of a serious condition. If it is severe, spreading to your arm or jaw, or accompanied by shortness of breath, please call emergency services immediately." },
                { match: ["stomach", "abdomen", "belly"], reply: "Stomach pain can be caused by many things, from indigestion to more serious issues. If the pain is severe or you have a fever, please consult a doctor. Otherwise, rest and stay hydrated." },
                { match: ["headache", "head", "migraine"], reply: "For a headache, try resting in a quiet, dark room and drinking plenty of water. If it is the worst headache of your life or accompanied by vision changes, seek medical help immediately." },
                { match: ["back", "spine"], reply: "Back pain is common and often improves with rest and gentle stretching. If the pain radiates down your leg or causes numbness, consider scheduling a consultation with a physiotherapist." },
                { match: ["leg", "knee", "foot", "arm", "shoulder", "hand"], reply: "Joint or muscle pain in your limbs usually responds well to rest, ice, and elevation. If there is severe swelling or you cannot bear weight, please see a doctor." },
                { match: ["sleep", "tired", "fatigue"], reply: "It's important to get 7-9 hours of sleep. Try to maintain a consistent bedtime and avoid screens before sleeping." },
                { match: ["pill", "medicine", "medication"], reply: "Make sure you take your prescribed medications exactly as directed by your doctor. If you missed a dose, consult your healthcare provider." },
                { match: ["appointment", "doctor"], reply: "You can book or check your appointments using the Nexus Care dashboard. Let me know if you need help navigating there." },
                { match: ["how are you"], reply: "I'm functioning perfectly and ready to help you manage your health! What's on your mind today?" },
                { match: ["pain", "hurt", "ache", "sore"], reply: "I'm sorry to hear you're experiencing pain. Could you tell me more about where the pain is located? If it's severe, please seek medical attention." }
            ];

            let staticMatch = null;
            for (const sr of staticResponses) {
                if (sr.match.some(m => lowerText.includes(m))) {
                    staticMatch = sr.reply;
                    break;
                }
            }
            if (!staticMatch) {
                staticMatch = "I'm here to support your health and well-being. Could you please provide a few more details so I can better assist you? You can also ask me about your medications, or describe any specific symptoms you're experiencing.";
            }

            // Simulate network delay for realism
            await new Promise(r => setTimeout(r, 600));

            this.removeLoadingIndicator(loadingId);
            this.typeMessage(staticMatch, 'ai');
            if (this.isContinuousVoiceMode) {
                this.speakResponse(staticMatch);
            }
            return;
            // -- API Bypass End --

            this.removeLoadingIndicator(loadingId);

            const data = await response.json();

            if (response.ok && data.success) {
                const replyText = data.data?.reply || "I received a blank response. Please try again.";
                this.typeMessage(replyText, 'ai');
                if (this.isContinuousVoiceMode) {
                    this.speakResponse(replyText);
                }
            } else {
                let errorMsg = data.error?.message || data.message || "AI Mentor is temporarily unavailable. Please try again.";
                if (response.status === 401) errorMsg = "Your session has expired. Please log in again.";
                if (response.status === 429) errorMsg = "AI Mentor is temporarily busy. Please try again shortly.";
                this.addErrorWithRetry(errorMsg, text);
            }
        } catch (error) {
            this.removeLoadingIndicator(loadingId);
            
            let errorMsg = "Unable to connect to Nexus Care services. Please check your connection and try again.";
            if (error.name === 'AbortError') {
                errorMsg = "The response took too long. Please try again.";
            } else if (!navigator.onLine) {
                errorMsg = "You are offline. Please check your internet connection.";
            }

            this.addErrorWithRetry(errorMsg, text);
        } finally {
            // Ensure loading state is cleared if anything else fails
            this.removeLoadingIndicator(loadingId);
        }
    }

    enableInput() {
        this.isTyping = false;
        this.sendBtn.disabled = false;
        this.userInput.disabled = false;
        this.userInput.focus();
    }

    addErrorWithRetry(errorMsg, originalText) {
        const msgDiv = document.createElement('div');
        msgDiv.className = `message ai`;
        
        const errorText = document.createElement('p');
        errorText.style.color = '#ef4444';
        errorText.style.fontWeight = '500';
        errorText.textContent = errorMsg;
        msgDiv.appendChild(errorText);

        if (originalText) {
            const retryBtn = document.createElement('button');
            retryBtn.innerText = 'Retry';
            retryBtn.className = 'mt-3 px-4 py-2 bg-slate-100 text-slate-700 font-semibold rounded-lg hover:bg-slate-200 transition';
            retryBtn.onclick = () => {
                msgDiv.remove();
                this.handleUserMessage(originalText);
            };
            msgDiv.appendChild(retryBtn);
        }

        this.chatMessages.appendChild(msgDiv);
        this.chatMessages.scrollTop = this.chatMessages.scrollHeight;
        
        if (this.isContinuousVoiceMode) this.speakResponse(errorMsg);
        this.enableInput();
    }

    addMessage(text, sender) {
        const msgDiv = document.createElement('div');
        msgDiv.className = `message ${sender}`;
        
        // Safe DOM manipulation for user inputs
        msgDiv.textContent = text;
        
        this.chatMessages.appendChild(msgDiv);
        this.chatMessages.scrollTop = this.chatMessages.scrollHeight;
        return msgDiv;
    }

    typeMessage(text, sender) {
        const msgDiv = document.createElement('div');
        msgDiv.className = `message ${sender}`;
        this.chatMessages.appendChild(msgDiv);
        
        const escapeHTML = (str) => {
            return str.replace(/[&<>'"]/g, 
                tag => ({
                    '&': '&amp;',
                    '<': '&lt;',
                    '>': '&gt;',
                    "'": '&#39;',
                    '"': '&quot;'
                }[tag] || tag)
            );
        };
        
        let safeText = escapeHTML(text);
        let htmlText = safeText.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
        htmlText = htmlText.replace(/\n/g, '<br>');

        let i = 0;
        const speed = 15; 
        
        const typeWriter = () => {
            if (i < htmlText.length) {
                if(htmlText.charAt(i) === '<') {
                    let tag = '';
                    while(htmlText.charAt(i) !== '>' && i < htmlText.length) {
                        tag += htmlText.charAt(i);
                        i++;
                    }
                    tag += '>';
                    msgDiv.innerHTML += tag;
                } else {
                    msgDiv.innerHTML += htmlText.charAt(i);
                }
                i++;
                this.chatMessages.scrollTop = this.chatMessages.scrollHeight;
                setTimeout(typeWriter, speed);
            } else {
                this.enableInput();
                // Note: auto-resume for voice mode is handled by SpeechSynthesis.onend
            }
        };
        typeWriter();
    }

    addLoadingIndicator() {
        const id = 'loading-' + Date.now();
        const msgDiv = document.createElement('div');
        msgDiv.id = id;
        msgDiv.className = `message ai`;
        msgDiv.innerHTML = `<div class="typing-indicator"><span></span><span></span><span></span></div>`;
        this.chatMessages.appendChild(msgDiv);
        this.chatMessages.scrollTop = this.chatMessages.scrollHeight;
        return id;
    }

    removeLoadingIndicator(id) {
        const el = document.getElementById(id);
        if (el) el.remove();
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new AIMentor();
});
