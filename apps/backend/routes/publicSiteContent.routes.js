import express from "express";
import auth from "../middleware/auth.js";
import authorize from "../middleware/authorize.js";
import {
  getPublicSiteContent,
  updatePublicSiteContent,
  uploadPublicSiteMedia,
  getPublicSiteMedia,
  deletePublicSiteMedia,
} from "../controllers/publicSiteContent.controller.js";

const router = express.Router();

router.get("/", getPublicSiteContent);
router.get("/media/:id", getPublicSiteMedia);

// Raw binary upload keeps the 16 MB limit per media item. It avoids putting
// base64 media into the single homepage MongoDB document.
router.post(
  "/media",
  auth,
  authorize("admin", "coach"),
  express.raw({ type: ["image/*", "video/*"], limit: "16mb" }),
  uploadPublicSiteMedia
);

router.delete("/media/:id", auth, authorize("admin", "coach"), deletePublicSiteMedia);
router.put("/", auth, authorize("admin", "coach"), updatePublicSiteContent);

export default router;
