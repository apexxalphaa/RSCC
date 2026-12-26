import mongoose from "mongoose";

const publicSiteMediaSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ["image", "video"], required: true },
    title: { type: String, default: "" },
    filename: { type: String, required: true },
    contentType: { type: String, required: true },
    size: { type: Number, required: true, max: 16 * 1024 * 1024 },
    gridFsId: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

export default mongoose.model("PublicSiteMedia", publicSiteMediaSchema);
