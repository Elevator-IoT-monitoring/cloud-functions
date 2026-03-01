import { onRequest } from "firebase-functions/https";
import * as admin from "firebase-admin";
import { logger } from "firebase-functions";
import express from "express";
import { onValueCreated } from "firebase-functions/v2/database";

const app = express();
app.use(express.json());

admin.initializeApp();

const REGION = "europe-north1";

app.get("/", (_req, res) => {
  res.json({ message: "Elevator API. Available endpoints: /anomalies, /anomalyHistory, /ml, /sensors, /status, /trips" });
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
export const onAnomalyCreated = onValueCreated(
  { ref: "/sensorData/{key}/anomalies/{anomalyId}", 
    region: "europe-west1"
  },
  async (event) => {
    const anomaly = event.data.val();
    if (!anomaly) return;

    const now = Date.now();
    const currentModelVersion = "cloud-ml-v5-adaptive"; // removed hysteresis

    const deviationRaw = anomaly?.ML?.deviation ?? anomaly?.ml?.deviation;
    const deviation =
      typeof deviationRaw === "string" ? Number(deviationRaw) : deviationRaw;

    if (typeof deviation !== "number" || Number.isNaN(deviation)) {
      await event.data.ref.child("cloud").set({
        severity: "unknown",
        riskScore: null,
        modelVersion: currentModelVersion,
        updatedAt: now,
        reason: "missing_deviation",
      });
      return;
    }

    const typeRaw = anomaly?.type;
    const type = typeof typeRaw === "string" ? typeRaw.toLowerCase() : "unknown";

    if (type === "unknown") {
      await event.data.ref.child("cloud").set({
        severity: "unknown",
        riskScore: null,
        modelVersion: currentModelVersion,
        updatedAt: now,
        reason: "missing_type",
        deviation,
      });
      return;
    }

    type CloudSeverity = "info" | "warning" | "critical";

    const OFFLINE_CALIBRATION: Record<string, { warn: number; crit: number }> = {
      gyroscope: { warn: 70.551915, crit: 114.212248 },
      acceleration: { warn: 61.055264, crit: 76.5197302 },
      temperature: { warn: 13.869831, crit: 14.5218142 },
    };

    const alpha = 0.4;
    const baselineMin = 1;
    const baselineMax = 250;
    const warnMult = 1.4;
    const critMult = 1.8;

    const learnRef = admin.database().ref(`/mlLearn/${event.params.key}/${type}`);
    const learnSnap = await learnRef.get();
    const prevLearn = learnSnap.val() as { baseline?: number } | null;

    const offline = OFFLINE_CALIBRATION[type];

    const baseline0 = offline ? offline.crit / critMult : deviation;

    const prevBaseline =
      typeof prevLearn?.baseline === "number" ? prevLearn.baseline : baseline0;

    const prevWarn = prevBaseline * warnMult;
    const prevCrit = prevBaseline * critMult;

    const instantSeverity: CloudSeverity =
      deviation >= prevCrit
        ? "critical"
        : deviation >= prevWarn
          ? "warning"
          : "info";

    const instantRiskScore = Math.max(
      0,
      Math.min(100, Math.round((deviation / prevCrit) * 100))
    );

    let baseline = alpha * deviation + (1 - alpha) * prevBaseline;
    baseline = Math.max(baselineMin, Math.min(baselineMax, baseline));

    const warn = baseline * warnMult;
    const crit = baseline * critMult;

    await learnRef.set({
      baseline,
      warn,
      crit,
      alpha,
      warnMult,
      critMult,
      modelVersion: currentModelVersion,
      updatedAt: now,
    });

    const cloudPayload = {
      severity: instantSeverity,
      riskScore: instantRiskScore,
      modelVersion: currentModelVersion,
      updatedAt: now,
      instantSeverity,
      deviation,
      learned: { baseline, warn, crit },
      used: { baseline: prevBaseline, warn: prevWarn, crit: prevCrit }, 
    };

    await event.data.ref.child("cloud").set(cloudPayload);

    logger.info("Cloud ML written", {
      key: event.params.key,
      anomalyId: event.params.anomalyId,
      type,
      deviation,
      prevBaseline,
      prevWarn,
      prevCrit,
      baseline,
      warn,
      crit,
      instantSeverity,
      riskScore: instantRiskScore,
    });
  }
);