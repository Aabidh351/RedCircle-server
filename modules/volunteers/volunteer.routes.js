import express from "express";
import { ObjectId } from "mongodb";
import { db } from "../../utils/db.js";
import { verifyJWT } from "../../middleware/verifyJWT.js";

const router = express.Router();

// Submit a volunteer application
router.post("/apply", verifyJWT, async (req, res) => {
  try {
    if (req.user.role !== "donor") {
      return res.status(403).json({
        success: false,
        message: "Only donors can apply to become volunteers.",
      });
    }

    const { reason, experience } = req.body;

    if (!reason?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Please provide a reason for applying.",
      });
    }

    const existingApplication = await db
      .collection("volunteerApplications")
      .findOne({
        userId: req.user.id,
        status: "pending",
      });

    if (existingApplication) {
      return res.status(409).json({
        success: false,
        message: "You already have a pending application.",
      });
    }

    const application = {
      userId: req.user.id,
      name: req.user.name,
      email: req.user.email,
      reason: reason.trim(),
      experience: experience?.trim() || "",
      status: "pending",
      createdAt: new Date(),
    };

    await db.collection("volunteerApplications").insertOne(application);

    return res.status(201).json({
      success: true,
      message: "Your volunteer application has been submitted.",
    });
  } catch (error) {
    console.error("Volunteer application error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to submit volunteer application.",
    });
  }
});

// Get volunteer applications (admin only)
router.get("/applications", verifyJWT, async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "Admin access required.",
      });
    }

    const { status } = req.query;

    const filter = ["pending", "approved", "rejected"].includes(status)
      ? { status }
      : {};

    const applications = await db
      .collection("volunteerApplications")
      .find(filter)
      .sort({ createdAt: -1 })
      .toArray();

    return res.status(200).json({
      success: true,
      applications,
    });
  } catch (error) {
    console.error("Fetch volunteer applications error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch volunteer applications.",
    });
  }
});

// Approve or reject a volunteer application (admin only)
router.patch("/:id/review", verifyJWT, async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "Admin access required.",
      });
    }

    const { id } = req.params;
    const { status } = req.body;

    if (!ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid application ID.",
      });
    }

    if (!["approved", "rejected"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be approved or rejected.",
      });
    }

    const application = await db
      .collection("volunteerApplications")
      .findOne({
        _id: new ObjectId(id),
        status: "pending",
      });

    if (!application) {
      return res.status(404).json({
        success: false,
        message: "Pending application not found.",
      });
    }

    // Change the applicant's role when approved
    if (status === "approved") {
      const userId = ObjectId.isValid(application.userId)
        ? new ObjectId(application.userId)
        : application.userId;

      const userUpdate = await db.collection("user").updateOne(
        { _id: userId, role: "donor" },
        {
          $set: {
            role: "volunteer",
            updatedAt: new Date(),
          },
        }
      );

      if (userUpdate.matchedCount === 0) {
        return res.status(409).json({
          success: false,
          message: "Applicant is no longer an eligible donor.",
        });
      }
    }

    await db.collection("volunteerApplications").updateOne(
      { _id: new ObjectId(id), status: "pending" },
      {
        $set: {
          status,
          reviewedAt: new Date(),
          reviewedBy: req.user.id,
        },
      }
    );

    return res.status(200).json({
      success: true,
      message:
        status === "approved"
          ? "Application approved. Applicant is now a volunteer."
          : "Application rejected.",
    });
  } catch (error) {
    console.error("Review volunteer application error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to review volunteer application.",
    });
  }
});

// Get logged-in donor's latest volunteer application
router.get("/my-application", verifyJWT, async (req, res) => {
  try {
    if (req.user.role !== "donor") {
      return res.status(403).json({
        success: false,
        message: "Only donors can access this application.",
      });
    }

    const application = await db
      .collection("volunteerApplications")
      .findOne(
        { userId: req.user.id },
        { sort: { createdAt: -1 } }
      );

    return res.status(200).json({
      success: true,
      application: application
        ? {
            ...application,
            _id: application._id.toString(),
          }
        : null,
    });
  } catch (error) {
    console.error("Fetch volunteer application error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch application status.",
    });
  }
});

// Update logged-in donor's volunteer application
router.patch("/my-application", verifyJWT, async (req, res) => {
  try {
    if (req.user.role !== "donor") {
      return res.status(403).json({
        success: false,
        message: "Only donors can update their applications.",
      });
    }

    const { reason, experience } = req.body;

    if (!reason?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Please provide a reason for applying.",
      });
    }

    const application = await db.collection("volunteerApplications").findOne({
      userId: req.user.id,
      status: { $in: ["pending", "rejected"] },
    });

    if (!application) {
      return res.status(404).json({
        success: false,
        message: "Editable application not found.",
      });
    }

    await db.collection("volunteerApplications").updateOne(
      { _id: application._id },
      {
        $set: {
          reason: reason.trim(),
          experience: experience?.trim() || "",
          status: "pending",
          updatedAt: new Date(),
        },
      }
    );

    return res.status(200).json({
      success: true,
      message: "Your application has been updated and submitted for review.",
    });
  } catch (error) {
    console.error("Update volunteer application error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update volunteer application.",
    });
  }
});

// Delete logged-in donor's volunteer application
router.delete("/my-application", verifyJWT, async (req, res) => {
  try {
    if (req.user.role !== "donor") {
      return res.status(403).json({
        success: false,
        message: "Only donors can delete their applications.",
      });
    }

    const result = await db.collection("volunteerApplications").deleteOne({
      userId: req.user.id,
      status: { $in: ["pending", "rejected"] },
    });

    if (result.deletedCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Deletable application not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Your volunteer application has been deleted.",
    });
  } catch (error) {
    console.error("Delete volunteer application error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete volunteer application.",
    });
  }
});

export default router;
