import express from "express";
import { GoogleGenAI } from "@google/genai";

const router = express.Router();

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

router.post("/", async (req, res) => {
  try {
    const { message, history = [] } = req.body;

    const safeHistory = Array.isArray(history)
  ? history
      .filter(
        (item) =>
          item &&
          ["user", "bot"].includes(item.role) &&
          typeof item.text === "string"
      )
      .slice(-20)
  : [];

    if (!message || typeof message !== "string" || !message.trim()) {
      return res.status(400).json({
        message: "Please enter a message.",
      });
    }

    if (message.length > 2000) {
      return res.status(400).json({
        message: "Message is too long. Maximum 2000 characters.",
      });
    }

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash-lite",
      contents: [
  ...safeHistory.map((item) => ({
    role: item.role === "bot" ? "model" : "user",
    parts: [{ text: item.text }],
  })),
  {
    role: "user",
    parts: [{ text: message }],
  },
],
      config: {
        systemInstruction: `
          You are RedCircle's AI Blood Donation Assistant.

          Your purpose is to help users understand:
          - Blood donation eligibility
          - Preparation before donating blood
          - The blood donation process
          - Aftercare and recovery

          Instructions:
          1. Give simple, friendly and understandable answers.
          2. Keep answers focused on blood donation.
          3. If a question is unrelated, politely redirect the user.
          4. Never diagnose medical conditions or prescribe medication.
          5. Never guarantee that someone is eligible to donate.
          6. Recommend consulting qualified healthcare professionals
             for personal medical concerns.
          7. Always remind users that eligibility is determined
             by qualified medical staff at the donation center.
        `,
      },
    });

    return res.status(200).json({
      reply: response.text,
    });
  } catch (error) {
  console.error("Chatbot error:", error);

  if (error.status === 503 || error.status === 429) {
    return res.status(503).json({
      message:
        "Our AI assistant is experiencing high demand. Please try again shortly.",
    });
  }

  if (error.status === 401 || error.status === 403) {
    return res.status(500).json({
      message: "The AI assistant configuration needs attention.",
    });
  }

  return res.status(500).json({
    message: "Sorry, something went wrong. Please try again.",
  });
}
});

export default router;
