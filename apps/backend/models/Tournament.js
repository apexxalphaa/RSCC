import mongoose from "mongoose";

const tournamentSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    season: { type: String, trim: true, default: "" },
    description: { type: String, trim: true, default: "", maxlength: 1000 },
    format: {
      type: String,
      enum: ["round_robin", "knockout", "league_knockout"],
      default: "league_knockout",
    },
    status: {
      type: String,
      enum: ["upcoming", "ongoing", "completed"],
      default: "upcoming",
    },
    overs: { type: Number, default: 20, min: 1, max: 50 },
    venue: { type: String, trim: true, default: "" },
    startDate: { type: Date },
    endDate: { type: Date },
    teams: [{ type: mongoose.Schema.Types.ObjectId, ref: "Team" }],
    // 1 = single round robin, 2 = home and away.
    legs: { type: Number, enum: [1, 2], default: 1 },
    // Days between consecutive rounds when scheduling generated fixtures.
    roundIntervalDays: { type: Number, default: 7, min: 0, max: 60 },
    // How many teams advance from the league into the knockout (2, 4 or 8).
    qualifiers: { type: Number, enum: [2, 4, 8], default: 4 },
    pointsRules: {
      win: { type: Number, default: 2 },
      tie: { type: Number, default: 1 },
      noResult: { type: Number, default: 1 },
      loss: { type: Number, default: 0 },
    },
    champion: { type: mongoose.Schema.Types.ObjectId, ref: "Team" },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

tournamentSchema.index({ status: 1, startDate: -1 });

export default mongoose.model("Tournament", tournamentSchema);
