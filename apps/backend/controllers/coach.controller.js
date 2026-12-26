import Coach from "../models/Coach.js";
import PublicSiteContent from "../models/PublicSiteContent.js";

const SEEDED_TEAM_NAMES = new Set(["Head & Batting Coach", "Bowling Coach", "Fitness Coach", "Physio & Recovery", "Performance Analyst"]);

const syncCoachToHomepage = async (coach) => {
  if (!coach) return;
  const content = await PublicSiteContent.findOne({ key: "homepage" });
  if (!content) return;

  let members = Array.isArray(content.team) ? [...content.team] : [];
  const onlySeededPlaceholders = members.length > 0 && members.every(
    (member) => !member?.coachId && !member?.playerId && SEEDED_TEAM_NAMES.has(member?.name)
  );
  if (onlySeededPlaceholders) members = [];

  const index = members.findIndex((member) => String(member?.coachId || "") === String(coach._id));

  const publicMember = {
    coachId: coach._id,
    name: coach.name,
    role: coach.specialty || "Cricket coach",
    bio: coach.bio || "",
    photo: coach.photo || "",
    photoMediaId: coach.photoMediaId || null,
  };

  if (index >= 0) members[index] = publicMember;
  else members.push(publicMember);

  content.team = members;
  await content.save();
};

const removeCoachFromHomepage = async (coachId) => {
  const content = await PublicSiteContent.findOne({ key: "homepage" });
  if (!content) return;
  content.team = (content.team || []).filter((member) => String(member?.coachId || "") !== String(coachId));
  await content.save();
};

export const listCoaches = async (req,res) => {
  try {
    res.json({
      success:true,
      coaches:await Coach.find().populate("user","name email role status").sort({createdAt:-1})
    });
  } catch(e) { res.status(500).json({success:false,message:e.message}); }
};

export const createCoach = async (req,res) => {
  try {
    const coach = await Coach.create(req.body);
    await syncCoachToHomepage(coach);
    res.status(201).json({success:true,coach});
  } catch(e) { res.status(400).json({success:false,message:e.message}); }
};

export const updateCoach = async (req,res) => {
  try {
    const coach=await Coach.findByIdAndUpdate(req.params.id,req.body,{new:true,runValidators:true});
    if(!coach)return res.status(404).json({success:false,message:"Coach not found"});
    await syncCoachToHomepage(coach);
    res.json({success:true,coach});
  }catch(e){res.status(400).json({success:false,message:e.message});}
};

export const deleteCoach = async (req,res) => {
  try {
    const coach=await Coach.findByIdAndDelete(req.params.id);
    if(!coach)return res.status(404).json({success:false,message:"Coach not found"});
    await removeCoachFromHomepage(coach._id);
    res.json({success:true});
  }catch(e){res.status(400).json({success:false,message:e.message});}
};
