import Attendance from "../models/Attendance.js";
import mongoose from "mongoose";
import { mergeAttendanceEntries } from "../utils/attendanceMerge.js";

export const markAttendance = async (req, res) => {
  try {
    const { sessionDate, sessionName, entries } = req.body;
    if (!sessionDate || !Array.isArray(entries)) {
      return res.status(400).json({ success: false, message: "sessionDate and entries are required" });
    }

    if (entries.some((e) => !mongoose.isValidObjectId(e?.player))) {
      return res.status(400).json({ success: false, message: "Every entry needs a valid player id" });
    }

    // Per-player last-write-wins (idempotent: replaying the same save changes nothing).
    const now = Date.now();
    const existing = await Attendance.findOne({ sessionDate });
    const merged = mergeAttendanceEntries(existing?.entries || [], entries, { now, userId: req.user._id });
    const attendance = await Attendance.findOneAndUpdate(
      { sessionDate },
      { $set: { entries: merged.entries, markedBy: req.user._id, ...(sessionName ? { sessionName } : {}) } },
      { new: true, upsert: true, runValidators: true }
    ).populate("entries.player", "fullName role jerseyNumber");

    return res.status(200).json({ success: true, message: "Attendance saved", attendance, applied: merged.applied.length, ignored: merged.ignored });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const getAttendance = async (req, res) => {
  try {
    const attendance = await Attendance.find().sort({ sessionDate: -1 }).populate("entries.player", "fullName role jerseyNumber");
    return res.json({ success: true, attendance });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const getAttendanceByDate = async (req, res) => {
  try {
    const attendance = await Attendance.findOne({ sessionDate: req.params.date }).populate("entries.player", "fullName role jerseyNumber");
    return res.json({ success: true, attendance });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};
