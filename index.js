import "dotenv/config";
import express from "express";
import cors from "cors";
import { connectToMongoDB } from "./utils/db.js";
import { toNodeHandler } from "better-auth/node";
import { auth } from "./auth.js";
import donationRoutes from "./modules/donations/donation.routes.js";
import profileRoutes from "./modules/profile/profile.routes.js";
import adminRoutes from "./modules/admin/admin.routes.js";
import fundingRoutes from "./modules/funding/funding.routes.js";
import chatbotRoutes from "./modules/chatbot/chatbot.routes.js";
import donorRoutes from "./modules/donors/donors.routes.js";
import volunteerRoutes from "./modules/volunteers/volunteer.routes.js";
import contactRoutes from "./modules/contact/contact.routes.js";

const app = express();
const port = process.env.PORT || 5000;

app.use(
  cors({
    origin: process.env.CLIENT_URL,
    credentials: true,
  })
);
app.all("/api/auth/*splat", toNodeHandler(auth));
app.use(express.json());

app.use(express.urlencoded({ extended: true }));

app.use("/api/donation-requests", donationRoutes);

app.use("/api/profile", profileRoutes);

app.use("/api/admin", adminRoutes);

app.use("/api/funding", fundingRoutes);

app.use("/api/chatbot", chatbotRoutes);

app.use("/api/donors", donorRoutes);

app.use("/api/volunteers", volunteerRoutes);

app.use("/api/contact", contactRoutes);

app.get("/", (req, res) => {
  res.send("Welcome to RedCircle!");
});


try {
  await connectToMongoDB();

  app.listen(port, () => {
    console.log(`RedCircle server listening on port ${port}...`);
  });
} catch (err) {
  console.error("Failed to start RedCircle server:", err);
  process.exit(1);
}
