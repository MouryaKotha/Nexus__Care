import twilio from 'twilio';
import Appointment from '../models/Appointment.js';

class NotificationService {
    constructor() {
        this.accountSid = process.env.TWILIO_ACCOUNT_SID;
        this.authToken = process.env.TWILIO_AUTH_TOKEN;
        this.twilioPhoneNumber = process.env.TWILIO_PHONE_NUMBER;
        
        if (this.accountSid && this.authToken) {
            this.client = twilio(this.accountSid, this.authToken);
        } else {
            this.client = null;
            console.warn('[Notification] Twilio credentials not found. Notifications will be mocked.');
        }
    }

    formatPhoneNumber(phone) {
        // Strip non-numeric characters
        let cleaned = phone.replace(/\D/g, '');
        // If it's a 10-digit number, assume India (+91)
        if (cleaned.length === 10) {
            return `+91${cleaned}`;
        }
        // If it starts with 91 and is 12 digits long
        if (cleaned.length === 12 && cleaned.startsWith('91')) {
            return `+${cleaned}`;
        }
        // If it doesn't start with +, add it (assuming country code is there)
        if (!phone.startsWith('+')) {
            return `+${cleaned}`;
        }
        return phone;
    }

    async sendAppointmentConfirmation(appointmentId) {
        try {
            console.log(`[Notification] Sending confirmation for appointment: ${appointmentId}`);
            
            const appointment = await Appointment.findById(appointmentId);
            if (!appointment) {
                console.error(`[Notification] Appointment not found: ${appointmentId}`);
                return false;
            }

            const formattedPhone = this.formatPhoneNumber(appointment.phone);
            
            const messageBody = `Nexus Care Appointment Confirmation\n\nHello ${appointment.name},\n\nYour appointment has been successfully booked.\n\nConfirmation #: ${appointment._id}\nDate: ${appointment.date}\nTime: ${appointment.time}\nDepartment: ${appointment.doctor}\n\nPlease keep this confirmation number for future reference.\n\nThank you,\nNexus Care`;

            if (this.client && this.twilioPhoneNumber) {
                await this.client.messages.create({
                    body: messageBody,
                    from: this.twilioPhoneNumber,
                    to: formattedPhone
                });
            } else {
                console.log(`[Notification] Mock SMS to ${formattedPhone}:\n${messageBody}`);
            }

            console.log(`[Notification] Sent successfully to ${formattedPhone}`);
            
            // Update appointment status
            appointment.notificationStatus = 'sent';
            appointment.notificationSentAt = new Date();
            await appointment.save();
            
            return true;
        } catch (error) {
            console.error(`[Notification] Failed to send appointment confirmation:`, error.message);
            
            try {
                const appointment = await Appointment.findById(appointmentId);
                if (appointment) {
                    appointment.notificationStatus = 'failed';
                    appointment.notificationError = error.message;
                    await appointment.save();
                }
            } catch (updateError) {
                console.error(`[Notification] Failed to update appointment status:`, updateError.message);
            }
            
            return false;
        }
    }
}

const notificationService = new NotificationService();
export default notificationService;
