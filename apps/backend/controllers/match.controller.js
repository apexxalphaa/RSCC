import Match from "../models/Match.js";
import generateMatchNumber from "../utils/generateMatchNumber.js";
import Notification from "../models/Notification.js";
import User from "../models/User.js";
import MatchEvent from "../models/MatchEvent.js";

// Owned by the tournament service; never writable through generic match endpoints.
const PROTECTED_FIELDS = ["tournament", "stage", "round", "bracketPosition", "result", "winner", "matchNumber", "createdBy", "toss", "playingXI"];
const stripProtected = (body = {}) => Object.fromEntries(Object.entries(body).filter(([key]) => !PROTECTED_FIELDS.includes(key)));

const notifyMatchChange = async (match, message) => {
  const users = await User.find({ status: "active" }).select("_id notificationPreferences");
  const notifications = users.filter(user => user.notificationPreferences?.matches !== false).map(user => ({ user: user._id, title: "Match update", body: message, type: "match", link: `/matches/${match._id}` }));
  if (notifications.length) await Notification.insertMany(notifications);
};

/*
|--------------------------------------------------------------------------
| Create Match
|--------------------------------------------------------------------------
*/

export const createMatch = async (req, res) => {
  try {
    const { home, away } = req.body?.teams || {};
    if (home && away && String(home) === String(away)) {
      return res.status(400).json({ success: false, message: "Home and away must be different teams" });
    }
    const overs = req.body?.details?.overs;
    if (overs !== undefined && !(Number.isInteger(Number(overs)) && Number(overs) >= 1 && Number(overs) <= 50)) {
      return res.status(400).json({ success: false, message: "Overs must be a whole number from 1 to 50" });
    }
    const data = {
      ...stripProtected(req.body),
      matchNumber: generateMatchNumber(),
      createdBy: req.user._id,
    };

    const match = await Match.create(data);
    await notifyMatchChange(match, "A new fixture has been scheduled.");

    return res.status(201).json({
      success: true,
      message: "Match Created Successfully",
      match,
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/*
|--------------------------------------------------------------------------
| Get All Matches
|--------------------------------------------------------------------------
*/

export const getAllMatches = async (req, res) => {
  try {
    const matches = await Match.find()
      .populate("teams.home", "name shortName")
      .populate("teams.away", "name shortName")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: matches.length,
      matches,
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/*
|--------------------------------------------------------------------------
| Get Match By ID
|--------------------------------------------------------------------------
*/

export const getMatchById = async (req, res) => {
  try {
    const match = await Match.findById(req.params.id)
      .populate("teams.home")
      .populate("teams.away")
      .populate("scorer", "name");

    if (!match) {
      return res.status(404).json({
        success: false,
        message: "Match not found",
      });
    }

    return res.status(200).json({
      success: true,
      match,
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/*
|--------------------------------------------------------------------------
| Update Match Status
|--------------------------------------------------------------------------
*/

export const updateMatchStatus = async (req, res) => {
  try {
    const match = await Match.findByIdAndUpdate(
      req.params.id,
      {
        status: req.body.status,
      },
      {
        new: true,
      }
    );

    if (!match) {
      return res.status(404).json({
        success: false,
        message: "Match not found",
      });
    }

    await notifyMatchChange(match, `Match status updated to ${match.status}.`);

    return res.status(200).json({
      success: true,
      message: "Status Updated",
      match,
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

export const updateMatch = async (req, res) => {
  try { if (req.body?.details?.overs !== undefined && await MatchEvent.exists({ match: req.params.id })) return res.status(409).json({ success: false, message: "Overs cannot change once scoring has started" }); const match = await Match.findByIdAndUpdate(req.params.id, stripProtected(req.body), { new: true, runValidators: true }); if (!match) return res.status(404).json({ success: false, message: "Match not found" }); await notifyMatchChange(match, "A fixture has been updated."); return res.json({ success: true, match }); } catch (error) { return res.status(400).json({ success: false, message: error.message }); }
};

/*
|--------------------------------------------------------------------------
| Delete Match
|--------------------------------------------------------------------------
*/

export const deleteMatch = async (req, res) => {
  try {
    const existing = await Match.findById(req.params.id).select("tournament");

    if (existing?.tournament) {
      return res.status(409).json({
        success: false,
        message: "This match belongs to a tournament and is managed from the tournament page.",
      });
    }

    const match = await Match.findByIdAndDelete(req.params.id);

    if (!match) {
      return res.status(404).json({
        success: false,
        message: "Match not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Match Deleted Successfully",
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};
