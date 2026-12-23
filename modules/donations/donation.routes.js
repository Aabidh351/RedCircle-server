
import { Router } from "express";
import { db } from "../../utils/db.js";
import { verifyJWT } from "../../middleware/verifyJWT.js";
import { ObjectId } from "mongodb";

const router = Router();

// Volunteer can update donation request status.
router.patch("/volunteer/:id/status", verifyJWT, async (req, res) => {
  try {
    if (req.user.role !== "volunteer") {
      return res.status(403).json({
        message: "Only volunteers can update donation request status.",
      });
    }

    const { id } = req.params;
    const { status } = req.body;

    if (!ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid request ID.",
      });
    }

    if (!["pending", "inprogress", "done"].includes(status)) {
      return res.status(400).json({
        message: "Invalid status update.",
      });
    }

    const allowedTransitions = {
  pending: ["inprogress"],
  inprogress: ["done"],
  done: ["inprogress"],
};

    const request = await db.collection("donationRequests").findOne({
      _id: new ObjectId(id),
    });

    if (!request) {
      return res.status(404).json({
        message: "Donation request not found.",
      });
    }

    if (!allowedTransitions[request.status]?.includes(status)) {
      return res.status(400).json({
        message: "This status update is not allowed.",
      });
    }

    await db.collection("donationRequests").updateOne(
      {
        _id: new ObjectId(id),
        status: request.status,
      },
      {
        $set: {
          status,
          updatedAt: new Date(),
        },
      }
    );

    res.status(200).json({
      success: true,
      message: "Donation request status updated successfully.",
    });
  } catch (error) {
    console.error("Volunteer status update failed:", error);

    res.status(500).json({
      message: "Failed to update donation request status.",
    });
  }
});

// Get admin and volunteer dashboard statistics.
router.get("/admin-stats", verifyJWT, async (req, res) => {
  try {
    if (!["admin", "volunteer"].includes(req.user.role)) {
      return res.status(403).json({
        message: "Only administrators and volunteers can access dashboard statistics.",
      });
    }

    const [
      totalDonors,
      totalRequests,
      pendingRequests,
      inProgressRequests,
    ] = await Promise.all([
      db.collection("user").countDocuments({
        role: "donor",
      }),

      db.collection("donationRequests").countDocuments(),

      db.collection("donationRequests").countDocuments({
        donationStatus: "pending",
      }),

      db.collection("donationRequests").countDocuments({
        donationStatus: "inprogress",
      }),
    ]);

    res.status(200).json({
      success: true,
      stats: {
        totalDonors,
        totalRequests,
        pendingRequests,
        inProgressRequests,
      },
    });
  } catch (error) {
    console.error("Fetching dashboard statistics failed:", error);

    res.status(500).json({
      message: "Failed to fetch dashboard statistics.",
    });
  }
});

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

router.get("/", async (req, res) => {
  try {
    const requests = await db
      .collection("donationRequests")
      .find({ status: { $in: ["pending", "inprogress"] } })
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

router.patch("/:id/reopen", verifyJWT, async (req, res) => {
  try {
    const { id } = req.params;

    if (!ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid donation request ID.",
      });
    }

    if (req.user.role !== "donor") {
      return res.status(403).json({
        message: "Only donors can reopen donation requests.",
      });
    }

    const result = await db.collection("donationRequests").updateOne(
      {
        _id: new ObjectId(id),
        status: "inprogress",
        $or: [
          { requesterId: req.user.id },
          { donorId: req.user.id },
        ],
      },
      {
        $set: {
          status: "pending",
          updatedAt: new Date(),
        },
        $unset: {
          donorId: "",
          donorName: "",
          donorEmail: "",
        },
      }
    );

    if (result.matchedCount === 0) {
      return res.status(404).json({
        message: "Request not found, or you are not authorized to reopen it.",
      });
    }

    res.status(200).json({
      success: true,
      message: "Donation request is now pending again.",
    });
  } catch (error) {
    console.error("Reopening donation request failed:", error);

    res.status(500).json({
      message: "Failed to reopen donation request.",
    });
  }
});

router.get("/volunteer/all-requests", verifyJWT, async (req, res) => {
  try {
    if (req.user.role !== "volunteer") {
      return res.status(403).json({
        message: "Only volunteers can access this resource.",
      });
    }

    const { status } = req.query;

    const filter = {};

    if (["pending", "inprogress", "done", "canceled"].includes(status)) {
      filter.status = status;
    }

    const requests = await db
      .collection("donationRequests")
      .find(filter)
      .sort({ createdAt: -1 })
      .toArray();

    res.status(200).json({ success: true, requests });
  } catch (error) {
    console.error("Fetching volunteer requests failed:", error);
    res.status(500).json({
      message: "Failed to fetch donation requests.",
    });
  }
});

// Get a single donation request by ID.
router.get("/:id", verifyJWT, async (req, res) => {
  try {
    const { id } = req.params;

    if (!ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid donation request ID.",
      });
    }

    if (!["donor", "admin", "volunteer"].includes(req.user.role)) {
      return res.status(403).json({
        message: "You are not authorized to view this request.",
      });
    }

    const request = await db.collection("donationRequests").findOne({
      _id: new ObjectId(id),
    });

    if (!request) {
      return res.status(404).json({
        message: "Donation request not found.",
      });
    }

    res.status(200).json({
      success: true,
      request,
    });
  } catch (error) {
    console.error("Fetching donation request failed:", error);

    res.status(500).json({
      message: "Failed to fetch donation request.",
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

// Update an existing donation request.
router.put("/:id", verifyJWT, async (req, res) => {
  try {
    const { id } = req.params;

    if (req.user.role !== "donor") {
      return res.status(403).json({
        message: "Only donors can edit donation requests.",
      });
    }

    if (!ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid donation request ID.",
      });
    }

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

    const result = await db.collection("donationRequests").updateOne(
      {
        _id: new ObjectId(id),
        requesterId: req.user.id,
        status: "pending",
      },
      {
        $set: {
          recipientName,
          district,
          upazila,
          hospitalName,
          fullAddress,
          bloodGroup,
          donationDate,
          donationTime,
          message: message || "",
          updatedAt: new Date(),
        },
      }
    );

    if (result.matchedCount === 0) {
      return res.status(404).json({
        message:
          "Request not found, or it can no longer be edited.",
      });
    }

    res.status(200).json({
      success: true,
      message: "Donation request updated successfully!",
    });
  } catch (error) {
    console.error("Updating donation request failed:", error);

    res.status(500).json({
      message: "Failed to update donation request.",
    });
  }
});

// Delete an existing donation request.
router.delete("/:id", verifyJWT, async (req, res) => {
  try {
    const { id } = req.params;

    if (req.user.role !== "donor") {
      return res.status(403).json({
        message: "Only donors can delete donation requests.",
      });
    }

    if (!ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid donation request ID.",
      });
    }

    const result = await db.collection("donationRequests").deleteOne({
      _id: new ObjectId(id),
      requesterId: req.user.id,
      status: "pending",
    });

    if (result.deletedCount === 0) {
      return res.status(404).json({
        message:
          "Request not found, or it can no longer be deleted.",
      });
    }

    res.status(200).json({
      success: true,
      message: "Donation request deleted successfully!",
    });
  } catch (error) {
    console.error("Deleting donation request failed:", error);

    res.status(500).json({
      message: "Failed to delete donation request.",
    });
  }
});


// Update donation request status.
router.patch("/:id/status", verifyJWT, async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (req.user.role !== "donor") {
      return res.status(403).json({
        message: "Only donors can update their request status.",
      });
    }

    if (!ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid donation request ID.",
      });
    }

    if (!["done", "canceled"].includes(status)) {
      return res.status(400).json({
        message: "Invalid status. Choose done or canceled.",
      });
    }

    const result = await db.collection("donationRequests").updateOne(
      {
        _id: new ObjectId(id),
        requesterId: req.user.id,
        status: "inprogress",
      },
      {
        $set: {
          status,
          updatedAt: new Date(),
        },
      }
    );

    if (result.matchedCount === 0) {
      return res.status(404).json({
        message: "Request not found, or it cannot be updated.",
      });
    }

    res.status(200).json({
      success: true,
      message: `Donation request marked as ${status}.`,
    });
  } catch (error) {
    console.error("Updating donation request status failed:", error);

    res.status(500).json({
      message: "Failed to update donation request status.",
    });
  }
});

router.patch("/:id/donate", verifyJWT, async (req, res) => {
  try {
    const { id } = req.params;

    if (req.user.role !== "donor") {
      return res.status(403).json({
        message: "Only donors can respond to donation requests.",
      });
    }

    if (!ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid donation request ID.",
      });
    }

    const result = await db.collection("donationRequests").updateOne(
      {
        _id: new ObjectId(id),
        status: "pending",
        requesterId: { $ne: req.user.id },
      },
      {
        $set: {
          status: "inprogress",
          donorId: req.user.id,
          donorName: req.user.name,
          donorEmail: req.user.email,
          updatedAt: new Date(),
        },
      }
    );

    if (result.matchedCount === 0) {
      return res.status(404).json({
        message:
          "Request not found, already accepted, or you cannot donate to your own request.",
      });
    }

    res.status(200).json({
      success: true,
      message: "You have successfully accepted this donation request!",
    });
  } catch (error) {
    console.error("Accepting donation request failed:", error);
    res.status(500).json({
      message: "Failed to accept donation request.",
    });
  }
});


export default router;
