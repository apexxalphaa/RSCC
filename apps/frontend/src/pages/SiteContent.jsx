import { useEffect, useState } from "react";
import { ImagePlus, Plus, Trash2, Save, Globe2, Video, Image as ImageIcon, Upload } from "lucide-react";
import { AppShell, MobileNav } from "../components/AppShell";
import { publicContentService } from "../services/api";

const Card = ({ children, className = "" }) => (
  <section className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_12px_rgb(15,23,42,0.035)] ${className}`}>{children}</section>
);
const Empty = ({ children }) => <Card className="py-10 text-center text-sm text-slate-500">{children}</Card>;

const fallback = {
  history: [{ year: "2013", title: "Rising Star Cricket Club founded", description: "RSCC began in Sambalpur with a focus on disciplined coaching and long-term player development." }],
  achievements: [],
  gallery: [],
  team: [
    { name: "Head & Batting Coach", role: "Technical development", bio: "Batting fundamentals, technique and match preparation.", photo: "" },
    { name: "Bowling Coach", role: "Skills & execution", bio: "Pace, spin, variations, control and game awareness.", photo: "" },
    { name: "Fitness Coach", role: "Strength & conditioning", bio: "Cricket-specific conditioning, speed, mobility and fitness.", photo: "" },
    { name: "Physio & Recovery", role: "Player wellbeing", bio: "Recovery and injury-prevention support.", photo: "" },
    { name: "Performance Analyst", role: "Data & insight", bio: "Match review and player-development insights.", photo: "" },
  ],
};

const MAX_MEDIA_BYTES = 16 * 1024 * 1024;

const compressImage = (file) => new Promise((resolve, reject) => {
  if (!file) return resolve(null);
  if (file.size > MAX_MEDIA_BYTES) {
    return reject(new Error("Each image must be 16 MB or smaller."));
  }
  const reader = new FileReader();
  reader.onerror = reject;
  reader.onload = () => {
    const image = new Image();
    image.onload = () => {
      const max = 1600;
      const scale = Math.min(1, max / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const ctx = canvas.getContext("2d");
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        if (!blob) return reject(new Error("Unable to process image."));
        resolve(new File([blob], (file.name || "rscc-image").replace(/\.[^.]+$/, ".jpg"), { type: "image/jpeg" }));
      }, "image/jpeg", 0.82);
    };
    image.onerror = reject;
    image.src = reader.result;
  };
  reader.readAsDataURL(file);
});

const prepareMediaFile = async (file, type) => {
  if (!file) return null;
  if (file.size > MAX_MEDIA_BYTES) {
    throw new Error(`Each ${type} must be 16 MB or smaller.`);
  }
  if (type === "video" && !file.type.startsWith("video/")) {
    throw new Error("Please select a video file.");
  }
  if (type === "image" && !file.type.startsWith("image/")) {
    throw new Error("Please select an image file.");
  }
  return type === "image" ? compressImage(file) : file;
};

const normaliseMedia = (item = {}) => ({
  ...item,
  mediaType: item.mediaType || (item.video || item.videoUrl ? "video" : "image"),
  mediaUrl: item.mediaUrl || item.video || item.videoUrl || item.image || "",
});

function SectionHeader({ eyebrow, title, button, onClick }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><p className="text-xs font-extrabold uppercase tracking-[.18em] text-rscc-red">{eyebrow}</p><h2 className="mt-1 text-xl font-black">{title}</h2></div>
      {button && <button type="button" onClick={onClick} className="rounded-xl bg-rscc-blue px-4 py-2.5 text-sm font-bold text-white"><Plus className="mr-1 inline" size={16}/>{button}</button>}
    </div>
  );
}

function MediaControls({ item, section, index, update, onFile }) {
  const type = item.mediaType || "image";
  return <div className="mt-3 space-y-3">
    <div className="grid gap-3 sm:grid-cols-[180px_1fr]">
      <select value={type} onChange={e => { update(section, index, "mediaType", e.target.value); update(section, index, "mediaUrl", ""); }} className="rounded-xl border bg-white p-3 font-semibold">
        <option value="image">🖼️ Image / Photo</option>
        <option value="video">🎥 Video</option>
      </select>
      <input value={item.mediaUrl || ""} onChange={e=>update(section,index,"mediaUrl",e.target.value)} placeholder={type === "video" ? "Video URL (MP4, YouTube, Vimeo, etc.)" : "Image URL (optional)"} className="min-w-0 rounded-xl border bg-white p-3"/>
    </div>
    <div className="flex flex-wrap gap-2">
      <label className="cursor-pointer rounded-xl border bg-white px-4 py-3 text-sm font-bold">
        <Upload className="mr-1 inline" size={16}/>{type === "video" ? "Upload video ≤ 16 MB" : "Upload image ≤ 16 MB"}
        <input type="file" accept={type === "video" ? "video/*" : "image/*"} className="hidden" onChange={e=>onFile(e.target.files?.[0])}/>
      </label>
      <span className="self-center text-xs text-slate-400">{type === "video" ? "For larger videos, paste a hosted video URL." : "Each media item may be up to 16 MB; images are resized before upload."}</span>
    </div>
  </div>;
}

function MediaPreview({ item, className = "" }) {
  const type = item.mediaType || "image";
  const url = item.mediaUrl || item.image || "";
  if (!url) return <div className={`grid place-items-center rounded-xl border border-dashed bg-white text-slate-400 ${className}`}><div className="text-center"><ImageIcon className="mx-auto" size={30}/><p className="mt-2 text-xs font-semibold">Media placeholder</p><p className="text-[11px]">Image or video</p></div></div>;
  if (type === "video") return <video src={url} controls preload="metadata" className={`rounded-xl bg-black object-cover ${className}`} />;
  return <img src={url} alt="" className={`rounded-xl object-cover ${className}`} />;
}

export default function SiteContent() {
  const [content, setContent] = useState(fallback);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    publicContentService.get().then(r => {
      const incoming = { ...fallback, ...(r.data.content || {}) };
      incoming.achievements = (incoming.achievements || []).map(normaliseMedia);
      incoming.gallery = (incoming.gallery || []).map(normaliseMedia);
      setContent(incoming);
    })
      .catch(e => setError(e?.response?.data?.message || "Unable to load public website content."))
      .finally(() => setLoading(false));
  }, []);

  const update = (section, index, key, value) => setContent(c => ({ ...c, [section]: c[section].map((item, i) => i === index ? { ...item, [key]: value } : item) }));
  const add = (section, item) => setContent(c => ({ ...c, [section]: [...(c[section] || []), item] }));
  const remove = (section, index) => setContent(c => ({ ...c, [section]: c[section].filter((_, i) => i !== index) }));

  const chooseMedia = async (section, index, file) => {
    if (!file) return;
    const currentType = content[section]?.[index]?.mediaType || "image";
    try {
      setError("");
      const prepared = await prepareMediaFile(file, currentType);
      const response = await publicContentService.uploadMedia(
        prepared,
        content[section]?.[index]?.title || `${section}-${index + 1}`
      );
      const media = response.data.media;
      update(section, index, "mediaUrl", media.url);
      update(section, index, "mediaId", media.id);
      update(section, index, "mediaType", media.type);
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Unable to upload that media file.");
    }
  };

  const chooseTeamImage = async (index, file) => {
    if (!file) return;
    try {
      setError("");
      const prepared = await prepareMediaFile(file, "image");
      const response = await publicContentService.uploadMedia(
        prepared,
        content.team?.[index]?.name || `coach-${index + 1}`
      );
      const media = response.data.media;
      update("team", index, "photo", media.url);
      update("team", index, "photoMediaId", media.id);
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Unable to upload that image.");
    }
  };

  const uploadLegacyDataUrl = async (dataUrl, type, title) => {
    if (!String(dataUrl).startsWith("data:")) return dataUrl;
    const response = await fetch(dataUrl);
    const blob = await response.blob();
    if (blob.size > MAX_MEDIA_BYTES) throw new Error(`Each ${type} must be 16 MB or smaller.`);
    const extension = type === "video" ? "mp4" : "jpg";
    const file = new File([blob], `${title || "rscc-media"}.${extension}`, { type: blob.type || (type === "video" ? "video/mp4" : "image/jpeg") });
    const uploaded = await publicContentService.uploadMedia(file, title || "RSCC media");
    return uploaded.data.media;
  };

  const prepareContentForSave = async () => {
    const next = {
      history: (content.history || []).filter(item => String(item.title || "").trim()),
      achievements: [],
      gallery: [],
      team: [],
    };

    for (const raw of content.achievements || []) {
      const item = normaliseMedia(raw);
      if (!String(item.title || "").trim() && !String(item.mediaUrl || "").trim()) continue;
      if (String(item.mediaUrl || "").startsWith("data:")) {
        const uploaded = await uploadLegacyDataUrl(item.mediaUrl, item.mediaType, item.title);
        item.mediaUrl = uploaded.url;
        item.mediaId = uploaded.id;
      }
      // Do not send legacy base64/image aliases back to MongoDB.
      delete item.image;
      delete item.video;
      delete item.videoUrl;
      next.achievements.push(item);
    }

    for (const raw of content.gallery || []) {
      const item = normaliseMedia(raw);
      if (!String(item.title || "").trim() && !String(item.mediaUrl || "").trim()) continue;
      if (String(item.mediaUrl || "").startsWith("data:")) {
        const uploaded = await uploadLegacyDataUrl(item.mediaUrl, item.mediaType, item.title);
        item.mediaUrl = uploaded.url;
        item.mediaId = uploaded.id;
      }
      delete item.image;
      delete item.video;
      delete item.videoUrl;
      next.gallery.push(item);
    }

    for (const raw of content.team || []) {
      const item = { ...raw };
      if (String(item.photo || "").startsWith("data:")) {
        const uploaded = await uploadLegacyDataUrl(item.photo, "image", item.name);
        item.photo = uploaded.url;
        item.photoMediaId = uploaded.id;
      }
      next.team.push(item);
    }

    return next;
  };

  const save = async () => {
    setSaving(true); setMessage(""); setError("");
    try {
      const payload = await prepareContentForSave();
      const response = await publicContentService.update(payload);
      const incoming = { ...fallback, ...(response.data.content || {}) };
      incoming.achievements = (incoming.achievements || []).map(normaliseMedia);
      incoming.gallery = (incoming.gallery || []).map(normaliseMedia);
      setContent(incoming);
      setMessage("Public website updated successfully. Every image/video is stored separately, so the 16 MB limit applies to each media item rather than the whole homepage.");
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Unable to save public website content.");
    } finally { setSaving(false); }
  };

  if (loading) return <><AppShell title="Website content" eyebrow="Public website management"><Empty>Loading content…</Empty></AppShell><MobileNav /></>;

  return <><AppShell title="Website content" eyebrow="Public website management">
    <div className="mb-5 rounded-2xl border border-blue-100 bg-blue-50/60 p-5">
      <div className="flex gap-3"><Globe2 className="mt-0.5 text-rscc-blue" size={22}/><div><h2 className="font-black">Homepage control centre</h2><p className="mt-1 text-sm leading-6 text-slate-600">Admins and coaches can publish history, achievements, gallery media and team profiles. Each gallery/achievement card can contain an image or video.</p></div></div>
    </div>

    {error && <p className="mb-4 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
    {message && <p className="mb-4 rounded-xl bg-green-50 p-3 text-sm font-semibold text-green-700">{message}</p>}

    <div className="space-y-6">
      <Card>
        <SectionHeader eyebrow="Academy history" title="History & milestones" button="Add milestone" onClick={() => add("history", { year: "", title: "", description: "" })}/>
        <div className="mt-5 space-y-3">
          {content.history.map((item, i) => <div key={i} className="grid gap-3 rounded-2xl bg-slate-50 p-4 sm:grid-cols-[120px_1fr_auto]">
            <input value={item.year} onChange={e=>update("history",i,"year",e.target.value)} placeholder="Year" className="rounded-xl border bg-white p-3"/>
            <div className="space-y-3"><input value={item.title} onChange={e=>update("history",i,"title",e.target.value)} placeholder="Milestone title" className="w-full rounded-xl border bg-white p-3"/><textarea value={item.description} onChange={e=>update("history",i,"description",e.target.value)} placeholder="What happened?" className="min-h-20 w-full rounded-xl border bg-white p-3"/></div>
            <button type="button" onClick={()=>remove("history",i)} className="self-start rounded-xl border border-red-200 p-3 text-red-700"><Trash2 size={17}/></button>
          </div>)}
        </div>
      </Card>

      <Card>
        <SectionHeader eyebrow="Achievements" title="Academy achievements & media" button="Add achievement" onClick={() => add("achievements", { year: "", title: "", description: "", mediaType: "image", mediaUrl: "", mediaId: null })}/>
        <p className="mt-2 text-sm text-slate-500">Add trophies, player milestones, awards and memorable moments. Use an image or video for each achievement.</p>
        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          {content.achievements.map((raw, i) => { const item = normaliseMedia(raw); return <div key={i} className="rounded-2xl bg-slate-50 p-4">
            <div className="flex justify-between gap-3"><input value={item.year} onChange={e=>update("achievements",i,"year",e.target.value)} placeholder="Year / season" className="w-32 rounded-xl border bg-white p-3"/><button type="button" onClick={()=>remove("achievements",i)} className="rounded-xl border border-red-200 p-3 text-red-700"><Trash2 size={17}/></button></div>
            <input value={item.title} onChange={e=>update("achievements",i,"title",e.target.value)} placeholder="Achievement title" className="mt-3 w-full rounded-xl border bg-white p-3"/>
            <textarea value={item.description} onChange={e=>update("achievements",i,"description",e.target.value)} placeholder="Description" className="mt-3 min-h-20 w-full rounded-xl border bg-white p-3"/>
            <MediaControls item={item} section="achievements" index={i} update={update} onFile={file=>chooseMedia("achievements",i,file)}/>
            <MediaPreview item={item} className="mt-3 h-44 w-full"/>
          </div> })}
          {!content.achievements.length && <Empty>No achievements added yet. Click “Add achievement” to create one.</Empty>}
        </div>
      </Card>

      <Card>
        <SectionHeader eyebrow="Gallery" title="Academy gallery — images & videos" button="Add media" onClick={() => add("gallery", { title: "", caption: "", mediaType: "image", mediaUrl: "", mediaId: null })}/>
        <p className="mt-2 text-sm text-slate-500">Gallery supports both photos and videos. Upload a photo directly, upload a small video, or paste a hosted video URL.</p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {content.gallery.map((raw, i) => { const item = normaliseMedia(raw); return <div key={i} className="rounded-2xl bg-slate-50 p-4">
            <div className="flex justify-between"><b className="text-sm">Media item {i + 1}</b><button type="button" onClick={()=>remove("gallery",i)} className="text-red-700"><Trash2 size={17}/></button></div>
            <input value={item.title} onChange={e=>update("gallery",i,"title",e.target.value)} placeholder="Title" className="mt-3 w-full rounded-xl border bg-white p-3"/>
            <input value={item.caption} onChange={e=>update("gallery",i,"caption",e.target.value)} placeholder="Caption" className="mt-3 w-full rounded-xl border bg-white p-3"/>
            <MediaControls item={item} section="gallery" index={i} update={update} onFile={file=>chooseMedia("gallery",i,file)}/>
            <MediaPreview item={item} className="mt-3 h-40 w-full"/>
          </div> })}
          {!content.gallery.length && <div className="sm:col-span-2 lg:col-span-3"><Empty>No gallery media yet. Click “Add media” to add training, match or academy-life photos/videos.</Empty></div>}
        </div>
      </Card>

      <Card>
        <SectionHeader eyebrow="Coaching & support team" title="Public team profiles" button="Add team member" onClick={() => add("team", { memberType: "Coach", name: "", role: "", bio: "", photo: "", photoMediaId: null })}/>
        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          {content.team.map((item, i) => <div key={i} className="rounded-2xl bg-slate-50 p-4">
            <div className="flex gap-4">
              <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-blue-50">{item.photo ? <img src={item.photo} alt="" className="h-full w-full object-cover"/> : <div className="grid h-full place-items-center text-2xl">👤</div>}</div>
              <div className="flex-1 space-y-2">
                <select value={item.memberType || "Coach"} onChange={e=>update("team",i,"memberType",e.target.value)} className="w-full rounded-xl border bg-white p-3"><option>Coach</option><option>Player</option><option>Staff</option></select>
                <input value={item.name} onChange={e=>update("team",i,"name",e.target.value)} placeholder="Name of coach / player / staff member" className="w-full rounded-xl border bg-white p-3"/>
                <input value={item.role} onChange={e=>update("team",i,"role",e.target.value)} placeholder="Public role / playing role" className="w-full rounded-xl border bg-white p-3"/>
              </div>
              <button type="button" onClick={()=>remove("team",i)} className="self-start text-red-700"><Trash2 size={17}/></button>
            </div>
            <textarea value={item.bio} onChange={e=>update("team",i,"bio",e.target.value)} placeholder="Short profile / speciality" className="mt-3 min-h-20 w-full rounded-xl border bg-white p-3"/>
            <div className="mt-3 flex gap-2"><input value={item.photo} onChange={e=>update("team",i,"photo",e.target.value)} placeholder="Photo URL" className="min-w-0 flex-1 rounded-xl border bg-white p-3"/><label className="cursor-pointer rounded-xl border bg-white px-4 py-3 text-sm font-bold"><ImagePlus className="mr-1 inline" size={17}/>Upload<input type="file" accept="image/*" className="hidden" onChange={e=>chooseTeamImage(i,e.target.files?.[0])}/></label></div>
          </div>)}
        </div>
      </Card>

      <div className="sticky bottom-3 flex justify-end">
        <button type="button" disabled={saving} onClick={save} className="rounded-2xl bg-slate-950 px-6 py-4 text-sm font-extrabold text-white shadow-xl disabled:opacity-60"><Save className="mr-2 inline" size={18}/>{saving ? "Saving…" : "Save public website changes"}</button>
      </div>
    </div>
  </AppShell><MobileNav /></>;
}
