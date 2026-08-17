import mongoose from 'mongoose';
import User from '../models/User.js';
import bcrypt from 'bcryptjs';

const connectDB = async () => {
    try {
        mongoose.connection.on('connected', () => {
            console.log(`✅ MongoDB Connected to Atlas`);
        });

        mongoose.connection.on('error', (err) => {
            console.error(`❌ MongoDB Connection Error: ${err.message}`);
        });

        mongoose.connection.on('disconnected', () => {
            console.log('⚠️ MongoDB Disconnected');
        });

        const conn = await mongoose.connect(process.env.MONGODB_URI);
        console.log(`✅ MongoDB Initial Connection Success: ${conn.connection.host}`);
    } catch (error) {
        console.error(`❌ MongoDB Initial Connection Failed: ${error.message}`);
        console.log(`⚠️ Warning: Running backend without Database connection.`);
    }
};

export default connectDB;
