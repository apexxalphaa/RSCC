import mongoose from "mongoose";

// Append-only scoring log. Rows are never updated or deleted by the app;
// corrections are new "undo" events. Every scorecard is derived from these.
const matchEventSchema = new mongoose.Schema(
  {
    match: { type: mongoose.Schema.Types.ObjectId, ref: "Match", required: true },
    // Position in this match's log, starting at 1 with no gaps.
    seq: { type: Number, required: true, min: 1 },
    // Client generated id; makes retries idempotent.
    clientId: { type: String, required: true, maxlength: 80 },
    type: {
      type: String,
      required: true,
      enum: ["innings_start", "ball", "new_batter", "bowler_change", "end_innings", "abandon", "undo"],
    },
    payload: { type: mongoose.Schema.Types.Mixed, default: {} },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

matchEventSchema.index({ match: 1, seq: 1 }, { unique: true });
matchEventSchema.index({ match: 1, clientId: 1 }, { unique: true });

export default mongoose.model("MatchEvent", matchEventSchema);
