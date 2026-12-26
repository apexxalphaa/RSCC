import mongoose from "mongoose";

const publicSiteContentSchema = new mongoose.Schema({
  key: { type: String, unique: true, default: "homepage" },
  history: [{
    year: { type: String, required: true },
    title: { type: String, required: true },
    description: { type: String, default: "" },
  }],
  achievements: [{
    year: { type: String, default: "" },
    title: { type: String, required: true },
    description: { type: String, default: "" },
    // Legacy image field is retained so existing content keeps working.
    image: { type: String, default: "" },
    mediaType: { type: String, enum: ["image", "video"], default: "image" },
    mediaUrl: { type: String, default: "" },
  }],
  gallery: [{
    title: { type: String, default: "" },
    caption: { type: String, default: "" },
    // Legacy image field is retained so existing content keeps working.
    image: { type: String, default: "" },
    mediaType: { type: String, enum: ["image", "video"], default: "image" },
    mediaUrl: { type: String, default: "" },
  }],
  team: [{
    memberType: { type: String, enum: ["Coach", "Player", "Staff"], default: "Coach" },
    coachId: { type: mongoose.Schema.Types.ObjectId, ref: "Coach", default: null },
    playerId: { type: mongoose.Schema.Types.ObjectId, ref: "Player", default: null },
    name: { type: String, required: true },
    role: { type: String, required: true },
    bio: { type: String, default: "" },
    photo: { type: String, default: "" },
    photoMediaId: { type: mongoose.Schema.Types.ObjectId, default: null },
  }],
}, { timestamps: true });

export default mongoose.model("PublicSiteContent", publicSiteContentSchema);
