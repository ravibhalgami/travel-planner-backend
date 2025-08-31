import mongoose from 'mongoose';


const touristSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  status: { type: String, enum: ["pending", "verified"], default: "verified" },
  onboardingStep: { type: Number, default: 1 }, // Track onboarding progress
  verificationToken: String,
  createdAt: { type: Date, default: Date.now }
});

export default mongoose.model('Tourist', touristSchema);