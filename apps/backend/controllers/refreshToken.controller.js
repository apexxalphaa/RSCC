import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { generateAccessToken, generateRefreshToken } from "../utils/generateToken.js";

export const refreshAccessToken = async (req, res) => {
  try {
    const refreshToken = String(req.body?.refreshToken || "").trim();

    if (!refreshToken) {
      return res.status(401).json({ success: false, message: "Refresh token missing" });
    }

    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
    const user = await User.findById(decoded.id).select("+refreshToken");

    if (!user || !user.refreshToken || user.refreshToken !== refreshToken) {
      return res.status(401).json({ success: false, message: "Invalid or expired refresh token" });
    }

    if (user.role !== "admin" && user.status !== "active") {
      return res.status(403).json({ success: false, message: "Account is not active" });
    }

    const accessToken = generateAccessToken(user);
    const rotatedRefreshToken = generateRefreshToken(user);
    user.refreshToken = rotatedRefreshToken;
    await user.save();

    return res.status(200).json({
      success: true,
      accessToken,
      refreshToken: rotatedRefreshToken,
    });
  } catch (error) {
    console.error("Refresh token error:", error.message);
    return res.status(401).json({ success: false, message: "Invalid or expired refresh token" });
  }
};
