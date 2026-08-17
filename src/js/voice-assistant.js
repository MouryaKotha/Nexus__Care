class VoiceAssistant {
    constructor() {
        this.container = null;
        this.button = null;
        this.dialogue = null;
        this.statusText = null;
        this.responseText = null;
        this.fallbackInput = null;
        
        this.confirmationActions = null;
        this.confirmYesBtn = null;
        this.confirmNoBtn = null;
        
        this.synth = window.speechSynthesis;
        this.voice = null;
        this.isListening = false;
        
        this.pendingConfirmation = null;

        this.init();
    }

    init() {
        // Load voice
        if (speechSynthesis.onvoiceschanged !== undefined) {
            speechSynthesis.onvoiceschanged = () => this.loadVoice();
        }
        this.loadVoice();

        // Check if browser supports speech recognition
        this.SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        
        this.createUI();
        this.setupRecognition();
    }

    loadVoice() {
        const voices = this.synth.getVoices();
        this.voice = voices.find(v => (v.name.includes('Female') || v.name.includes('Samantha') || v.name.includes('Zira') || v.name.includes('Google UK English Female')) && v.lang.startsWith('en')) 
                  || voices.find(v => v.lang.startsWith('en')) 
                  || voices[0];
    }

    createUI() {
        // Append CSS link if not already present
        if (!document.querySelector('link[href*="voice-assistant.css"]')) {
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = 'src/styles/voice-assistant.css';
            document.head.appendChild(link);
        }

        this.container = document.createElement('div');
        this.container.id = 'nexus-voice-orb';

        this.container.innerHTML = `
            <div class="orb-dialogue" id="va-dialogue">
                <div class="orb-dialogue-status">
                    <span id="va-status">Idle</span>
                    <button id="va-close" style="background:none;border:none;cursor:pointer;color:#94a3b8;">&times;</button>
                </div>
                <div class="orb-dialogue-text" id="va-text">How can I help you?</div>
                <input type="text" class="orb-fallback-input" id="va-fallback" placeholder="Type here..." />
                
                <div class="orb-confirmation-actions" id="va-confirm-actions">
                    <button class="orb-confirm-btn yes" id="va-btn-yes">Yes, do it</button>
                    <button class="orb-confirm-btn no" id="va-btn-no">Cancel</button>
                </div>
            </div>
            
            <button class="orb-button" id="va-button" aria-label="Voice Assistant">
                <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 14a3 3 0 003-3V6a3 3 0 00-6 0v5a3 3 0 003 3zm5-3a5 5 0 01-10 0m5 5v3m-3 0h6"/>
                </svg>
            </button>
        `;

        document.body.appendChild(this.container);

        this.button = document.getElementById('va-button');
        this.dialogue = document.getElementById('va-dialogue');
        this.statusText = document.getElementById('va-status');
        this.responseText = document.getElementById('va-text');
        this.fallbackInput = document.getElementById('va-fallback');
        
        this.confirmationActions = document.getElementById('va-confirm-actions');
        this.confirmYesBtn = document.getElementById('va-btn-yes');
        this.confirmNoBtn = document.getElementById('va-btn-no');

        // Event Listeners
        this.button.addEventListener('click', () => this.toggleListening());
        
        document.getElementById('va-close').addEventListener('click', () => {
            this.dialogue.classList.remove('show');
        });

        this.fallbackInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && this.fallbackInput.value.trim() !== '') {
                this.processInput(this.fallbackInput.value.trim());
                this.fallbackInput.value = '';
            }
        });

        this.confirmYesBtn.addEventListener('click', () => this.handleConfirmation(true));
        this.confirmNoBtn.addEventListener('click', () => this.handleConfirmation(false));

        // Show fallback if no speech recognition
        if (!this.SpeechRecognition) {
            this.fallbackInput.classList.add('show');
            this.responseText.innerText = "Microphone not supported. Type your request.";
        }
    }

    setupRecognition() {
        if (!this.SpeechRecognition) return;

        this.recognition = new this.SpeechRecognition();
        this.recognition.continuous = false;
        this.recognition.interimResults = false;
        this.recognition.lang = 'en-US';

        this.recognition.onstart = () => {
            this.isListening = true;
            this.setState('listening', 'Listening...');
            this.recognitionStartTime = Date.now();
        };

        this.recognition.onresult = (event) => {
            const transcript = event.results[0][0].transcript;
            this.responseText.innerText = transcript;
            this.processInput(transcript, true);
        };

        this.recognition.onerror = (event) => {
            console.error("Speech recognition error", event.error);
            this.setState('idle', 'Error');
            if (event.error === 'not-allowed') {
                this.responseText.innerText = "Microphone access denied.";
                this.fallbackInput.classList.add('show');
            }
            this.isListening = false;
        };

        this.recognition.onend = () => {
            this.isListening = false;
            if (this.button.classList.contains('listening')) {
                this.setState('processing', 'Processing...');
            }
        };
    }

    setState(state, statusLabel) {
        this.button.classList.remove('listening', 'processing');
        if (state !== 'idle') {
            this.button.classList.add(state);
            this.dialogue.classList.add('show');
        }
        this.statusText.innerText = statusLabel;
    }

    toggleListening() {
        // If synth is speaking, stop it
        if (this.synth.speaking) {
            this.synth.cancel();
            this.setState('idle', 'Idle');
            return;
        }

        if (this.isListening) {
            this.recognition.stop();
        } else {
            this.dialogue.classList.add('show');
            this.responseText.innerText = "Go ahead, I'm listening...";
            this.confirmationActions.classList.remove('show');
            if (this.SpeechRecognition) {
                try {
                    this.recognition.start();
                } catch(e) {
                    console.log("Already started");
                }
            } else {
                this.fallbackInput.classList.add('show');
                this.fallbackInput.focus();
            }
        }
    }

    async processInput(text, isVoice = false) {
        this.setState('processing', 'Processing...');
        
        let cognitiveMetrics = null;
        if (isVoice && this.recognitionStartTime) {
            const words = text.split(/\s+/).filter(w => w.length > 0);
            const totalWords = words.length;
            const responseTimeMs = Date.now() - this.recognitionStartTime;
            
            cognitiveMetrics = {
                isVoice: true,
                responseTimeMs,
                totalWords,
                durationSeconds: Math.round(responseTimeMs / 1000)
            };
        }

        try {
            const token = window.authStore?.token;
            if (!token) {
                this.speakAndDisplay("Please log in to use the Voice Assistant.");
                return;
            }

            // Include confirmation token if we are responding to a confirmation
            const payload = { transcript: text, cognitiveMetrics };
            
            // If we have a pending confirmation and user says "yes" or "no" via voice
            if (this.pendingConfirmation) {
                const lowerText = text.toLowerCase();
                if (lowerText.includes('yes') || lowerText.includes('confirm') || lowerText.includes('do it')) {
                    payload.confirmationToken = this.pendingConfirmation.token;
                    payload.confirmed = true;
                } else if (lowerText.includes('no') || lowerText.includes('cancel') || lowerText.includes('stop')) {
                    this.speakAndDisplay("Action cancelled.");
                    this.pendingConfirmation = null;
                    return;
                }
                // If it wasn't a clear yes/no, we'll let the backend figure out what they said, or it'll drop the context
                this.pendingConfirmation = null;
            }

            const apiUrl = (window.API_BASE_URL || '') + '/api/voice/process';
            const response = await fetch(apiUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(payload)
            });

            const data = await response.json();

            if (response.ok) {
                if (data.requiresConfirmation) {
                    this.pendingConfirmation = { token: data.confirmationToken };
                    this.speakAndDisplay(data.message);
                    this.confirmationActions.classList.add('show');
                } else {
                    this.speakAndDisplay(data.reply);
                    
                    if (data.action === 'navigateTo' && data.route) {
                        setTimeout(() => {
                            window.location.href = data.route;
                        }, 1500);
                    }
                }
            } else {
                this.speakAndDisplay(data.message || "I couldn't complete that request right now.");
            }
        } catch (error) {
            console.error(error);
            this.speakAndDisplay("Network error. Please check your connection and try again.");
        }
    }

    handleConfirmation(isConfirmed) {
        if (!this.pendingConfirmation) return;
        this.confirmationActions.classList.remove('show');
        
        if (isConfirmed) {
            this.processInput("yes"); // Send a "yes" to trigger the backend execution
        } else {
            this.speakAndDisplay("Action cancelled.");
            this.pendingConfirmation = null;
        }
    }

    speakAndDisplay(text) {
        this.setState('idle', 'Completed');
        this.responseText.innerText = text;
        this.speak(text);
    }

    speak(text) {
        this.synth.cancel(); // Cancel any ongoing speech
        const cleanText = text.replace(/<[^>]*>?/gm, '').replace(/\*/g, '').trim();
        const utterance = new SpeechSynthesisUtterance(cleanText);
        if (this.voice) utterance.voice = this.voice;
        this.synth.speak(utterance);
    }
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    if (!window.voiceAssistant) {
        window.voiceAssistant = new VoiceAssistant();
    }
});