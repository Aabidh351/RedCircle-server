import "dotenv/config";
import express from "express";
import cors from "cors";
import { connectToMongoDB } from "./utils/db.js";

const app = express();
const port = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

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
