import mongoose from "mongoose";

const coachSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", unique: true, sparse: true },
    name: { type: String, required: true, trim: true },
    specialty: { type: String, default: "Cricket coach", trim: true },
    bio: { type: String, default: "", trim: true },
    photo: { type: String, default: "" },
    photoMediaId: { type: mongoose.Schema.Types.ObjectId, default: null },
    phone: String,
    email: String,
    status: { type: String, enum: ["Active", "Inactive"], default: "Active" },
  },
  { timestamps: true }
);

export default mongoose.model("Coach", coachSchema);
