import express from "express";
import { db } from "../../utils/db.js";
import { ObjectId } from "mongodb";

const router = express.Router();

router.get("/search", async (req, res) => {
  try {
    const { bloodGroup, district, upazila } = req.query;

    const query = {
      role: "donor",
      status: "active",
    };

    if (bloodGroup) {
      query.bloodGroup = bloodGroup;
    }

    if (district) {
      query.district = {
        $regex: `^${String(district).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
        $options: "i",
      };
    }

    if (upazila) {
      query.upazila = {
        $regex: `^${String(upazila).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
        $options: "i",
      };
    }

    const donors = await db
      .collection("user")
      .find(query)
      .project({
        name: 1,
        image: 1,
        bloodGroup: 1,
        district: 1,
        upazila: 1,
        phone: 1,
        sharePhone: 1,
      })
      .limit(50)
      .toArray();

    const safeDonors = donors.map((donor) => ({
      ...donor,
      _id: donor._id.toString(),
      phone: donor.sharePhone ? donor.phone : "",
    }));
    
    return res.status(200).json({
      success: true,
      donors: safeDonors,
    });
  } catch (error) {
    console.error("Donor search failed:", error);

    return res.status(500).json({
      message: "Failed to search donors.",
    });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid donor ID." });
    }

    const donor = await db.collection("user").findOne(
      {
        _id: new ObjectId(id),
        role: "donor",
        status: "active",
      },
      {
        projection: {
          name: 1,
          image: 1,
          bloodGroup: 1,
          district: 1,
          upazila: 1,
        },
      }
    );

    if (!donor) {
      return res.status(404).json({ message: "Donor not found." });
    }

    return res.status(200).json({
      success: true,
      donor,
    });
  } catch (error) {
    console.error("Failed to fetch donor:", error);
    return res.status(500).json({
      message: "Failed to fetch donor details.",
    });
  }
});

export default router;
