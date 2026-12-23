import { Router } from "express";
import { db } from "../../utils/db.js";
import { verifyJWT } from "../../middleware/verifyJWT.js";
import SSLCommerzPayment from "sslcommerz-lts";
import { randomBytes } from "crypto";
import { ObjectId } from "mongodb";

const router = Router();

// Get all successful funding transactions.
router.get("/", verifyJWT, async (req, res) => {
  try {
    const fundings = await db
      .collection("fundings")
      .find({
          userId: req.user.id,
          status: "success",
        })
      .sort({ createdAt: -1 })
      .toArray();

    res.status(200).json({
      success: true,
      fundings,
    });
  } catch (error) {
    console.error("Fetching fundings failed:", error);

    res.status(500).json({
      message: "Failed to fetch funding records.",
    });
  }
});

// Get total successful funding (Admin only).
router.get("/admin/stats", verifyJWT, async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({
        message: "Access denied. Admins only.",
      });
    }

    const result = await db.collection("fundings").aggregate([
      {
        $match: {
          status: "success",
          currency: "BDT",
        },
      },
      {
        $group: {
          _id: null,
          totalFunding: { $sum: "$amount" },
        },
      },
    ]).toArray();

    return res.status(200).json({
      success: true,
      totalFunding: result[0]?.totalFunding || 0,
    });
  } catch (error) {
    console.error("Fetching funding statistics failed:", error);

    return res.status(500).json({
      message: "Failed to fetch funding statistics.",
    });
  }
});

// Get all funding transactions (Admin only).
router.get("/admin/transactions", verifyJWT, async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({
        message: "Access denied. Admins only.",
      });
    }

    const fundings = await db
      .collection("fundings")
      .find({})
      .sort({ createdAt: -1 })
      .toArray();

    res.status(200).json({
      success: true,
      fundings,
    });
  } catch (error) {
    console.error("Fetching admin transactions failed:", error);

    res.status(500).json({
      message: "Failed to fetch funding transactions.",
    });
  }
});

// Initiate a funding payment.
router.post("/init", verifyJWT, async (req, res) => {
  try {
    const { amount, phone } = req.body;

    const totalAmount = Number(amount);

    if (!Number.isFinite(totalAmount) || totalAmount < 10) {
      return res.status(400).json({
        message: "Minimum funding amount is 10 BDT.",
      });
    }

    if (!phone || !/^[0-9]{10,15}$/.test(phone)) {
      return res.status(400).json({
        message: "Please provide a valid phone number.",
      });
    }

    const user = await db.collection("user").findOne({
      _id: ObjectId.isValid(req.user.id)
        ? new ObjectId(req.user.id)
        : req.user.id,
    });

    if (!user) {
      return res.status(404).json({
        message: "User not found.",
      });
    }

    const tranId = `RC-${randomBytes(12).toString("hex")}`;

    const funding = {
      tranId,
      userId: req.user.id,
      userName: user.name,
      userEmail: user.email,
      amount: totalAmount,
      currency: "BDT",
      status: "pending",
      createdAt: new Date(),
    };

    await db.collection("fundings").insertOne(funding);

    const sslcz = new SSLCommerzPayment(
      process.env.SSLCOMMERZ_STORE_ID,
      process.env.SSLCOMMERZ_STORE_PASSWORD,
      process.env.SSLCOMMERZ_IS_LIVE === "true"
    );

    const paymentData = {
      total_amount: totalAmount,
      currency: "BDT",
      tran_id: tranId,

      success_url: `${process.env.BACKEND_URL}/api/funding/success`,
      fail_url: `${process.env.BACKEND_URL}/api/funding/fail`,
      cancel_url: `${process.env.BACKEND_URL}/api/funding/cancel`,
      ipn_url: `${process.env.BACKEND_URL}/api/funding/ipn`,

      shipping_method: "NO",
      product_name: "RedCircle Funding",
      product_category: "Donation",
      product_profile: "non-physical-goods",

      cus_name: user.name,
      cus_email: user.email,
      cus_phone: phone,
      cus_add1: user.upazila || user.district || "Bangladesh",
      cus_city: user.district || "Bangladesh",
      cus_country: "Bangladesh",
    };

    const paymentResponse = await sslcz.init(paymentData);

    if (
      paymentResponse.status !== "SUCCESS" ||
      !paymentResponse.GatewayPageURL
    ) {
      await db.collection("fundings").updateOne(
        { tranId },
        { $set: { status: "failed" } }
      );

      return res.status(400).json({
        message: "Unable to initiate payment.",
      });
    }

    res.status(200).json({
      success: true,
      gatewayUrl: paymentResponse.GatewayPageURL,
    });
  } catch (error) {
    console.error("Payment initiation failed:", error);

    res.status(500).json({
      message: "Failed to initiate funding payment.",
    });
  }
});

// Handle successful payment.
router.post("/success", async (req, res) => {
  try {
    const { val_id } = req.body;

    if (!val_id) {
      return res.status(400).send("Missing payment validation ID.");
    }

    const sslcz = new SSLCommerzPayment(
      process.env.SSLCOMMERZ_STORE_ID,
      process.env.SSLCOMMERZ_STORE_PASSWORD,
      process.env.SSLCOMMERZ_IS_LIVE === "true"
    );

    // Verify payment directly with SSLCommerz.
    const validation = await sslcz.validate({ val_id });

    if (!["VALID", "VALIDATED"].includes(validation.status)) {
      return res.redirect(
        `${process.env.CLIENT_URL}/funding?status=failed`
      );
    }

    // Find the original funding record.
    const funding = await db.collection("fundings").findOne({
      tranId: validation.tran_id,
    });

    if (!funding) {
      return res.status(404).send("Funding record not found.");
    }

    // Verify the amount and currency.
    if (
      Number(funding.amount) !== Number(validation.amount) ||
      funding.currency !== validation.currency
    ) {
      return res.status(400).send("Payment information mismatch.");
    }

    // Update only pending transactions.
    await db.collection("fundings").updateOne(
      {
        tranId: validation.tran_id,
        status: "pending",
      },
      {
        $set: {
          status: "success",
          valId: validation.val_id,
          bankTranId: validation.bank_tran_id,
          paymentDate: new Date(),
        },
      }
    );

    res.redirect(
      `${process.env.CLIENT_URL}/funding?status=success`
    );
  } catch (error) {
    console.error("Payment verification failed:", error);

    res.redirect(
      `${process.env.CLIENT_URL}/funding?status=failed`
    );
  }
});

// Handle failed payment.
router.post("/fail", async (req, res) => {
  try {
    const { tran_id } = req.body;

    if (!tran_id) {
      return res.status(400).send("Missing transaction ID.");
    }

    await db.collection("fundings").updateOne(
      { tranId: tran_id, status: "pending" },
      {
        $set: {
          status: "failed",
          updatedAt: new Date(),
        },
      }
    );

    res.redirect(`${process.env.CLIENT_URL}/funding?status=failed`);
  } catch (error) {
    console.error("Failed payment callback error:", error);
    res.status(500).send("Failed to process payment.");
  }
});

// Handle cancelled payment.
router.post("/cancel", async (req, res) => {
  try {
    const { tran_id } = req.body;

    if (!tran_id) {
      return res.status(400).send("Missing transaction ID.");
    }

    await db.collection("fundings").updateOne(
      { tranId: tran_id, status: "pending" },
      {
        $set: {
          status: "canceled",
          updatedAt: new Date(),
        },
      }
    );

    res.redirect(`${process.env.CLIENT_URL}/funding?status=canceled`);
  } catch (error) {
    console.error("Cancelled payment callback error:", error);
    res.status(500).send("Failed to process cancellation.");
  }
});

// Handle SSLCommerz IPN notifications.
router.post("/ipn", async (req, res) => {
  try {
    const { val_id } = req.body;

    if (!val_id) {
      return res.status(400).json({
        message: "Missing validation ID.",
      });
    }

    const sslcz = new SSLCommerzPayment(
      process.env.SSLCOMMERZ_STORE_ID,
      process.env.SSLCOMMERZ_STORE_PASSWORD,
      process.env.SSLCOMMERZ_IS_LIVE === "true"
    );

    // Verify the transaction with SSLCommerz.
    const validation = await sslcz.validate({ val_id });

    if (!["VALID", "VALIDATED"].includes(validation.status)) {
      return res.status(400).json({
        message: "Payment validation failed.",
      });
    }

    const funding = await db.collection("fundings").findOne({
      tranId: validation.tran_id,
    });

    if (!funding) {
      return res.status(404).json({
        message: "Funding record not found.",
      });
    }

    // Check the transaction amount and currency.
    if (
      Number(funding.amount) !== Number(validation.amount) ||
      funding.currency !== validation.currency
    ) {
      return res.status(400).json({
        message: "Payment information mismatch.",
      });
    }

    // Update only pending transactions.
    await db.collection("fundings").updateOne(
      {
        tranId: validation.tran_id,
        status: "pending",
      },
      {
        $set: {
          status: "success",
          valId: validation.val_id,
          bankTranId: validation.bank_tran_id,
          paymentDate: new Date(),
        },
      }
    );

    res.status(200).json({
      success: true,
      message: "IPN processed successfully.",
    });
  } catch (error) {
    console.error("IPN processing failed:", error);

    res.status(500).json({
      message: "Failed to process IPN notification.",
    });
  }
});

export default router;