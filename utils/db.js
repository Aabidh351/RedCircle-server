
import { MongoClient } from "mongodb";

const client = new MongoClient(process.env.MONGO_URI);

export const db = client.db("RedCircle");

export async function connectToMongoDB() {
  try {
    await client.connect();

    console.log("Successfully connected to MongoDB!");

    return db;
  } catch (err) {
    console.error("MongoDB connection failed:", err);
    throw err;
  }
}
