
import { Router } from "express";
import { ObjectId } from "mongodb";
import { db } from "../../utils/db.js";
import { verifyJWT } from "../../middleware/verifyJWT.js";

const router = Router();

// Admin-only access.
router.use(verifyJWT, (req, res, next) => {
  if (req.user.role !== "admin") {
    return res.status(403).json({
      message: "Only administrators can access this resource.",
    });
  }

  next();
});

// Get all users with optional status filter.
router.get("/users", async (req, res) => {
  try {
    const { status } = req.query;

    const filter = {};

    if (["active", "blocked"].includes(status)) {
      filter.status = status;
    }

    const users = await db.collection("user")
      .find(filter, {
        projection: {
          name: 1,
          email: 1,
          image: 1,
          role: 1,
          status: 1,
          createdAt: 1,
        },
      })
      .sort({ createdAt: -1 })
      .toArray();

    res.status(200).json({
      success: true,
      users,
      currentUserId: req.user.id,
    });
  } catch (error) {
    console.error("Fetching users failed:", error);

    res.status(500).json({
      message: "Failed to fetch users.",
    });
  }
});

// Block or unblock a user.
router.patch("/users/:id/status", async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid user ID.",
      });
    }

    if (!["active", "blocked"].includes(status)) {
      return res.status(400).json({
        message: "Invalid account status.",
      });
    }

    if (id === req.user.id) {
      return res.status(400).json({
        message: "You cannot change your own account status.",
      });
    }

    const result = await db.collection("user").updateOne(
      { _id: new ObjectId(id) },
      {
        $set: {
          status,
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
      message: `User ${status === "blocked" ? "blocked" : "unblocked"} successfully.`,
    });
  } catch (error) {
    console.error("Updating user status failed:", error);

    res.status(500).json({
      message: "Failed to update user status.",
    });
  }
});

// Change a user's role.
router.patch("/users/:id/role", async (req, res) => {
  try {
    const { id } = req.params;
    const { role } = req.body;

    if (!ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid user ID.",
      });
    }

    if (!["donor", "volunteer", "admin"].includes(role)) {
      return res.status(400).json({
        message: "Invalid user role.",
      });
    }

    if (id === req.user.id) {
      return res.status(400).json({
        message: "You cannot change your own role.",
      });
    }

    const result = await db.collection("user").updateOne(
      { _id: new ObjectId(id) },
      {
        $set: {
          role,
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
      message: "User role updated successfully.",
    });
  } catch (error) {
    console.error("Updating user role failed:", error);

    res.status(500).json({
      message: "Failed to update user role.",
    });
  }
});

// Get all donation requests with optional status filter.
router.get("/donation-requests", async (req, res) => {
  try {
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

    res.status(200).json({
      success: true,
      requests,
    });
  } catch (error) {
    console.error("Fetching all donation requests failed:", error);
    res.status(500).json({
      message: "Failed to fetch donation requests.",
    });
  }
});

// Update any donation request status.
router.patch("/donation-requests/:id/status", async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid request ID." });
    }

    if (!["pending", "inprogress", "done", "canceled"].includes(status)) {
      return res.status(400).json({ message: "Invalid request status." });
    }

    const result = await db.collection("donationRequests").updateOne(
      { _id: new ObjectId(id) },
      {
        $set: {
          status,
          updatedAt: new Date(),
        },
      }
    );

    if (result.matchedCount === 0) {
      return res.status(404).json({ message: "Donation request not found." });
    }

    res.status(200).json({
      success: true,
      message: "Donation request status updated successfully.",
    });
  } catch (error) {
    console.error("Updating donation request status failed:", error);
    res.status(500).json({
      message: "Failed to update donation request status.",
    });
  }
});

// Delete any donation request.
router.delete("/donation-requests/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid request ID." });
    }

    const result = await db.collection("donationRequests").deleteOne({
      _id: new ObjectId(id),
    });

    if (result.deletedCount === 0) {
      return res.status(404).json({
        message: "Donation request not found.",
      });
    }

    res.status(200).json({
      success: true,
      message: "Donation request deleted successfully.",
    });
  } catch (error) {
    console.error("Deleting donation request failed:", error);
    res.status(500).json({
      message: "Failed to delete donation request.",
    });
  }
});


// Get all contact messages.
router.get("/contact-messages", async (req, res) => {
  try {
    const messages = await db
      .collection("contactMessages")
      .find({})
      .sort({ createdAt: -1 })
      .toArray();

    res.status(200).json({
      success: true,
      messages,
    });
  } catch (error) {
    console.error("Fetching contact messages failed:", error);

    res.status(500).json({
      message: "Failed to fetch contact messages.",
    });
  }
});

// Mark a contact message as read or unread.
router.patch("/contact-messages/:id/status", async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid message ID.",
      });
    }

    if (!["read", "unread"].includes(status)) {
      return res.status(400).json({
        message: "Invalid message status.",
      });
    }

    const result = await db.collection("contactMessages").updateOne(
      { _id: new ObjectId(id) },
      {
        $set: {
          status,
          updatedAt: new Date(),
        },
      }
    );

    if (result.matchedCount === 0) {
      return res.status(404).json({
        message: "Contact message not found.",
      });
    }

    res.status(200).json({
      success: true,
      message: "Contact message status updated successfully.",
    });
  } catch (error) {
    console.error("Updating contact message failed:", error);

    res.status(500).json({
      message: "Failed to update contact message.",
    });
  }
});

// Delete a contact message.
router.delete("/contact-messages/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid message ID.",
      });
    }

    const result = await db.collection("contactMessages").deleteOne({
      _id: new ObjectId(id),
    });

    if (result.deletedCount === 0) {
      return res.status(404).json({
        message: "Contact message not found.",
      });
    }

    res.status(200).json({
      success: true,
      message: "Contact message deleted successfully.",
    });
  } catch (error) {
    console.error("Deleting contact message failed:", error);

    res.status(500).json({
      message: "Failed to delete contact message.",
    });
  }
});

export default router;
