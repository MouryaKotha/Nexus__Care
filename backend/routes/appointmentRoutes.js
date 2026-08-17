import express from 'express';
import Appointment from '../models/Appointment.js';
import { protect } from '../middleware/authMiddleware.js';
import notificationService from '../services/notificationService.js';

const router = express.Router();

router.post('/book', protect, async (req, res) => {
    try {
        const { date, doctor } = req.body;
        
        // Generate robust confirmation number (NC-YYYYMMDD-XXXX)
        const dateStr = date ? date.replace(/-/g, '') : new Date().toISOString().slice(0, 10).replace(/-/g, '');
        const randomStr = Math.random().toString(36).substring(2, 6).toUpperCase();
        const docInitials = doctor ? doctor.substring(0, 2).toUpperCase() : 'RX';
        const confirmationNumber = `NC-${dateStr}-${docInitials}${randomStr}`;

        const appointment = new Appointment({
            ...req.body,
            confirmationNumber,
            user: req.user._id
        });
        await appointment.save();
        
        // Trigger notification asynchronously without blocking response
        notificationService.sendAppointmentConfirmation(appointment._id).catch(err => {
            console.error('[Notification] Uncaught error during notification:', err);
        });

        res.status(201).json({ message: 'Appointment booked successfully', confirmationNumber, data: appointment });
    } catch (error) {
        res.status(500).json({ message: 'Error booking appointment', error: error.message });
    }
});

// GET route to view user-specific appointments
router.get('/', protect, async (req, res) => {
    try {
        let query = { user: req.user._id };
        if (req.user.role === 'doctor') {
            query = { doctorId: req.user._id }; // or based on doctor name if ID isn't mapped yet
        }
        const appointments = await Appointment.find(query).sort({ date: 1, time: 1 });
        res.status(200).json(appointments);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching appointments', error: error.message });
    }
});

export default router;
