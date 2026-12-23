
import express from "express";
import { db } from "../../utils/db.js";

const router = express.Router();

// Submit a contact message
router.post("/", async (req, res) => {
  try {
    const { name, email, message } = req.body;

    if (
      !name?.trim() ||
      !email?.trim() ||
      !message?.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Please fill in all fields.",
      });
    }

    if (
      name.trim().length > 100 ||
      email.trim().length > 254 ||
      message.trim().length > 2000
    ) {
      return res.status(400).json({
        success: false,
        message: "One or more fields exceed the allowed length.",
      });
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(email.trim())) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid email address.",
      });
    }

    const contactMessage = {
      name: name.trim(),
      email: email.trim().toLowerCase(),
      message: message.trim(),
      status: "unread",
      createdAt: new Date(),
    };

    await db.collection("contactMessages").insertOne(contactMessage);

    return res.status(201).json({
      success: true,
      message: "Your message has been sent successfully!",
    });
  } catch (error) {
    console.error("Contact message submission failed:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to send your message. Please try again.",
    });
  }
});

export default router;
