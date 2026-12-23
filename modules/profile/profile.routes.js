
import express from "express";
import { ObjectId } from "mongodb";
import { db } from "../../utils/db.js";
import { verifyJWT } from "../../middleware/verifyJWT.js";

const router = express.Router();

// Get logged-in user's profile
router.get("/", verifyJWT, async (req, res) => {
  try {
    const userId = ObjectId.isValid(req.user.id)
      ? new ObjectId(req.user.id)
      : req.user.id;

    const user = await db.collection("user").findOne(
      { _id: userId },
      {
        projection: {
          name: 1,
          email: 1,
          image: 1,
          bloodGroup: 1,
          district: 1,
          upazila: 1,
          role: 1,
          status: 1,
          phone: 1,
          sharePhone: 1,
        },
      }
    );

    if (!user) {
      return res.status(404).json({
        message: "User not found.",
      });
    }

    res.status(200).json({
      success: true,
      profile: {
        ...user,
        _id: user._id.toString(),
      },
    });
  } catch (error) {
    console.error("Fetching profile failed:", error);

    res.status(500).json({
      message: "Failed to fetch profile.",
    });
  }
});

// Update logged-in user's profile
router.patch("/", verifyJWT, async (req, res) => {
  try {
    const {
      name,
      bloodGroup,
      district,
      upazila,
      image,
      phone,
      sharePhone,
    } = req.body;

    if (
      !name?.trim() ||
      !bloodGroup ||
      !district?.trim() ||
      !upazila?.trim()
    ) {
      return res.status(400).json({
        message: "Name, blood group, district, and upazila are required.",
      });
    }

    const validBloodGroups = [
      "A+",
      "A-",
      "B+",
      "B-",
      "AB+",
      "AB-",
      "O+",
      "O-",
    ];

    if (!validBloodGroups.includes(bloodGroup)) {
      return res.status(400).json({
        message: "Invalid blood group.",
      });
    }

    const userId = ObjectId.isValid(req.user.id)
      ? new ObjectId(req.user.id)
      : req.user.id;

    const result = await db.collection("user").updateOne(
      { _id: userId },
      {
        $set: {
  name: name.trim(),
  bloodGroup,
  district: district.trim(),
  upazila: upazila.trim(),
  phone: typeof phone === "string" ? phone.trim() : "",
  sharePhone: sharePhone === true,
  ...(typeof image === "string" && image.startsWith("https://")
    ? { image }
    : {}),
  updatedAt: new Date(),
},
      }
    );

    if (result.matchedCount === 0) {
      return res.status(404).json({
        message: "User not found.",
      });
    }

    res.status(200).json({
      success: true,
      message: "Profile updated successfully.",
    });
  } catch (error) {
    console.error("Updating profile failed:", error);

    res.status(500).json({
      message: "Failed to update profile.",
    });
  }
});

export default router;
