import mongoose from "mongoose";
import { GridFSBucket } from "mongodb";
import PublicSiteContent from "../models/PublicSiteContent.js";
import PublicSiteMedia from "../models/PublicSiteMedia.js";
import Event from "../models/Event.js";
import Coach from "../models/Coach.js";

export const MAX_PUBLIC_MEDIA_BYTES = 16 * 1024 * 1024;

export const defaultPublicContent = {
  history: [
    { year: "2013", title: "Rising Star Cricket Club founded", description: "RSCC began in Sambalpur with a focus on disciplined coaching and long-term player development." },
    { year: "Growth", title: "Training, fitness and match exposure", description: "The academy has continued building a connected pathway around technical coaching, fitness, recovery and competitive cricket." },
  ],
  achievements: [],
  gallery: [],
  team: [
    { name: "Head & Batting Coach", role: "Technical development", bio: "Batting fundamentals, technique and match preparation.", photo: "" },
    { name: "Bowling Coach", role: "Skills & execution", bio: "Pace, spin, variations, control and game awareness.", photo: "" },
    { name: "Fitness Coach", role: "Strength & conditioning", bio: "Cricket-specific conditioning, speed, mobility and fitness.", photo: "" },
    { name: "Physio & Recovery", role: "Player wellbeing", bio: "Recovery, injury prevention and return-to-play support.", photo: "" },
    { name: "Performance Analyst", role: "Data & insight", bio: "Match review and player-development insights.", photo: "" },
  ],
};

const mediaUrl = (req, id) => {
  const base = `${req.protocol}://${req.get("host")}`;
  return `${base}/api/v1/public-content/media/${id}`;
};

const normaliseMedia = (item = {}) => {
  const mediaType = item.mediaType === "video" ? "video" : "image";
  const legacy = mediaType === "video"
    ? (item.video || item.videoUrl || "")
    : (item.image || "");
  return {
    ...item,
    mediaType,
    mediaUrl: item.mediaUrl || legacy || "",
  };
};

const cleanHistory = (value) => (Array.isArray(value) ? value : [])
  .filter((item) => item && String(item.title || "").trim())
  .map((item) => ({
    year: String(item.year || "").trim(),
    title: String(item.title || "").trim(),
    description: String(item.description || "").trim(),
  }));

const cleanTeam = (value) => (Array.isArray(value) ? value : [])
  .filter((item) => item && String(item.name || "").trim() && String(item.role || "").trim())
  .map((item) => ({
    memberType: ["Coach", "Player", "Staff"].includes(item.memberType) ? item.memberType : "Coach",
    name: String(item.name).trim(),
    role: String(item.role).trim(),
    bio: String(item.bio || "").trim(),
    photo: String(item.photo || "").trim(),
    photoMediaId: item.photoMediaId || null,
  }));

const cleanMediaItems = (value) => (Array.isArray(value) ? value : [])
  .filter((item) => item && (String(item.title || "").trim() || String(item.mediaUrl || "").trim() || String(item.image || "").trim()))
  .map(normaliseMedia);

export const getPublicSiteContent = async (req, res) => {
  try {
    const content = await PublicSiteContent.findOne({ key: "homepage" }).lean();
    const upcomingEvents = await Event.find({ date: { $gte: new Date() } })
      .sort({ date: 1 })
      .limit(6)
      .select("title date time type place description")
      .lean();

    // Keep the homepage connected to the actual coaching roster when the
    // content centre has not yet replaced the seeded placeholder team.
    let finalContent = content || defaultPublicContent;
    const activeCoaches = await Coach.find({ status: "Active" }).sort({ createdAt: 1 }).lean();
    const seededNames = new Set(defaultPublicContent.team.map((member) => member.name));
    const hasCustomTeam = Array.isArray(finalContent.team) && finalContent.team.some(
      (member) => member?.name && !seededNames.has(member.name)
    );

    if (!hasCustomTeam && activeCoaches.length) {
      finalContent = {
        ...finalContent,
        team: activeCoaches.map((coach) => ({
          name: coach.name,
          role: coach.specialty || "Cricket coach",
          bio: coach.bio || "",
          photo: coach.photo || "",
          photoMediaId: coach.photoMediaId || null,
        })),
      };
    }

    res.set("Cache-Control", "no-store, max-age=0");
    res.json({ success: true, content: finalContent, upcomingEvents });
  } catch (error) {
    console.error("Public content read error:", error);
    res.status(500).json({ success: false, message: "Unable to load public academy content" });
  }
};

export const updatePublicSiteContent = async (req, res) => {
  try {
    const body = req.body || {};
    const achievements = cleanMediaItems(body.achievements, true);
    const gallery = cleanMediaItems(body.gallery, false);
    const team = cleanTeam(body.team);

    const content = await PublicSiteContent.findOneAndUpdate(
      { key: "homepage" },
      {
        key: "homepage",
        history: cleanHistory(body.history),
        achievements,
        gallery,
        team,
      },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );

    res.set("Cache-Control", "no-store, max-age=0");
    res.json({ success: true, message: "Public website content updated.", content });
  } catch (error) {
    console.error("Public site content update error:", error);
    res.status(400).json({ success: false, message: error.message || "Unable to update public website content" });
  }
};

export const uploadPublicSiteMedia = async (req, res) => {
  try {
    if (!Buffer.isBuffer(req.body) || !req.body.length) {
      return res.status(400).json({ success: false, message: "Media file is required." });
    }
    if (req.body.length > MAX_PUBLIC_MEDIA_BYTES) {
      return res.status(413).json({ success: false, message: "Each image or video must be 16 MB or smaller." });
    }

    const contentType = String(req.headers["content-type"] || "").split(";")[0].toLowerCase();
    const type = contentType.startsWith("video/") ? "video" : contentType.startsWith("image/") ? "image" : null;
    if (!type) {
      return res.status(415).json({ success: false, message: "Only image and video files are supported." });
    }

    if (!mongoose.connection.db) {
      return res.status(503).json({ success: false, message: "Media storage is not ready. Please try again." });
    }

    const bucket = new GridFSBucket(mongoose.connection.db, { bucketName: "rsccPublicMedia" });
    const mediaId = new mongoose.Types.ObjectId();
    const filename = String(req.headers["x-media-filename"] || `${type}-${mediaId}`).slice(0, 180);
    const title = String(req.headers["x-media-title"] || "").slice(0, 200);

    await new Promise((resolve, reject) => {
      const stream = bucket.openUploadStream(filename, {
        id: mediaId,
        contentType,
        metadata: { type, title, owner: "rscc-public-site" },
      });
      stream.once("finish", resolve);
      stream.once("error", reject);
      stream.end(req.body);
    });

    const media = await PublicSiteMedia.create({
      _id: mediaId,
      gridFsId: mediaId,
      type,
      title,
      filename,
      contentType,
      size: req.body.length,
      createdBy: req.user?._id || null,
    });

    res.status(201).json({
      success: true,
      media: {
        id: media._id,
        type: media.type,
        size: media.size,
        url: mediaUrl(req, media._id),
      },
    });
  } catch (error) {
    console.error("Public site media upload error:", error);
    res.status(400).json({ success: false, message: error.message || "Unable to upload media." });
  }
};

export const getPublicSiteMedia = async (req, res) => {
  try {
    const id = new mongoose.Types.ObjectId(req.params.id);
    const media = await PublicSiteMedia.findById(id).lean();
    if (!media) return res.status(404).end();

    const bucket = new GridFSBucket(mongoose.connection.db, { bucketName: "rsccPublicMedia" });
    const files = await bucket.find({ _id: media.gridFsId }).toArray();
    if (!files.length) return res.status(404).end();

    res.set({
      "Content-Type": media.contentType,
      "Content-Length": String(media.size),
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    });
    bucket.openDownloadStream(media.gridFsId).pipe(res);
  } catch (error) {
    console.error("Public site media read error:", error);
    res.status(404).end();
  }
};

export const deletePublicSiteMedia = async (req, res) => {
  try {
    const media = await PublicSiteMedia.findById(req.params.id);
    if (!media) return res.status(404).json({ success: false, message: "Media not found." });

    const bucket = new GridFSBucket(mongoose.connection.db, { bucketName: "rsccPublicMedia" });
    try { await bucket.delete(media.gridFsId); } catch {}
    await media.deleteOne();

    res.json({ success: true, message: "Media deleted." });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message || "Unable to delete media." });
  }
};
