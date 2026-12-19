import { MongoClient } from "mongodb";

const client = new MongoClient(process.env.MONGO_URI);

let db;

export async function connectToMongoDB() {
  try {
    await client.connect();

    db = client.db("RedCircle");

    console.log("Successfully connected to MongoDB!");

    return db;
  } catch (err) {
    console.error("MongoDB connection failed:", err);
    throw err;
  }
}

export { db };
