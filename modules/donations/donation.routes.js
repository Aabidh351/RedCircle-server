import { Router } from "express";
import { db } from "../../utils/db.js";
import { verifyJWT } from "../../middleware/verifyJWT.js";

const router = Router();

// Get logged-in donor's donation requests.
router.get("/my-requests", verifyJWT, async (req, res) => {
  try {
    if (!["donor", "admin"].includes(req.user.role)) {
      return res.status(403).json({
        message: "You are not authorized to view these requests.",
      });
    }

    const requests = await db
      .collection("donationRequests")
      .find({ requesterId: req.user.id })
      .sort({ createdAt: -1 })
      .toArray();

    res.status(200).json({
      success: true,
      requests,
    });
  } catch (error) {
    console.error("Fetching donation requests failed:", error);

    res.status(500).json({
      message: "Failed to fetch donation requests.",
    });
  }
});

// Create donation request.
router.post("/", verifyJWT, async (req, res) => {
  try {
    const {
      recipientName,
      district,
      upazila,
      hospitalName,
      fullAddress,
      bloodGroup,
      donationDate,
      donationTime,
      message,
    } = req.body;

    if (!["donor", "admin"].includes(req.user.role)) {
      return res.status(403).json({
        message: "You are not authorized to create donation requests.",
      });
    }

    if (
      !recipientName ||
      !district ||
      !upazila ||
      !hospitalName ||
      !fullAddress ||
      !bloodGroup ||
      !donationDate ||
      !donationTime
    ) {
      return res.status(400).json({
        message: "Please provide all required information.",
      });
    }

    const donationRequest = {
      requesterId: req.user.id,
      requesterName: req.user.name,
      requesterEmail: req.user.email,
      recipientName,
      district,
      upazila,
      hospitalName,
      fullAddress,
      bloodGroup,
      donationDate,
      donationTime,
      message: message || "",
      status: "pending",
      createdAt: new Date(),
    };

    const result = await db
      .collection("donationRequests")
      .insertOne(donationRequest);

    res.status(201).json({
      success: true,
      message: "Donation request created successfully!",
      requestId: result.insertedId,
    });
  } catch (error) {
    console.error("Donation request creation failed:", error);

    res.status(500).json({
      message: "Failed to create donation request.",
    });
  }
});

export default router;
