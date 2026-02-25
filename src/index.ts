import { onRequest } from "firebase-functions/https";
import * as admin from "firebase-admin";
import { logger } from "firebase-functions";
import express from "express";


const app = express();
app.use(express.json());

admin.initializeApp();

const REGION = "europe-north1";

app.get("/", (_req, res) => {
  res.json({ message:"Elevator API. Available endpoints: /anomalies, /anomalyHistory, /ml, /sensors, /status, /trips"});
});

const fetchSensorData = async (path: string) => {
  const snap = await admin.database().ref(path).once("value");
  return snap.val();
};


// endpoints that follow Firebase structure
app.get("/anomalies", async (_req, res) => {
  try {
    const data = await fetchSensorData("anomalies");
    res.json(data);
  } catch (error) {
    logger.error("Error fetching anomalies", error);
    res.status(500).send("Error");
  }
});

app.get("/anomalyHistory", async (_req, res) => {
  try {
    const data = await fetchSensorData("anomalyHistory");
    res.json(data);
  } catch (error) {
    logger.error("Error fetching anomalyHistory", error);
    res.status(500).send("Error");
  }
});

app.get("/ml", async (_req, res) => {
  try {
    const data = await fetchSensorData("ml");
    res.json(data);
  } catch (error) {
    logger.error("Error fetching ml", error);
    res.status(500).send("Error");
  }
});

app.put("/ml", async (req, res) => {
  try {
    const { mean, variance, threshold, modelVersion, timestamp } = req.body;

    const mlObject = {
      mean,
      variance,
      threshold,
      modelVersion,
      timestamp
    };

    await admin.database().ref("ml").set(mlObject);

    return res.status(200).json({
      message: "ML data updated successfully"
    });

  } catch (error) {
    logger.error("Error updating ml", error);
    return res.status(500).json({ error: "Internal server error" });
  }
});


app.get("/sensors", async (_req, res) => {
  try {
    const data = await fetchSensorData("sensors");
    res.json(data);
  } catch (error) {
    logger.error("Error fetching sensors", error);
    res.status(500).send("Error");
  }
});

app.get("/status", async (_req, res) => {
  try {
    const data = await fetchSensorData("status");
    res.json(data);
  } catch (error) {
    logger.error("Error fetching status", error);
    res.status(500).send("Error");
  }
});

app.get("/trips", async (_req, res) => {
  try {
    const data = await fetchSensorData("trips");
    res.json(data);
  } catch (error) {
    logger.error("Error fetching trips", error);
    res.status(500).send("Error");
  }
});

export const api = onRequest({ region: REGION, cors: true }, app);