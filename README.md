Cloud Functions for Elevator Monitoring This repository contains the Firebase Cloud Functions for the **IK1332** Group 3 elevator monitoring system. It provides an **HTTP** **API** for data access and a serverless ML-based severity classifier that automatically evaluates anomalies written to the Realtime Database. ​

Overview The cloud layer integrates with the gateway node (**ESP32**) which writes sensor data and edge-detected anomalies to Firebase Realtime Database paths like /sensorData/{key}/anomalies/{anomalyId}. The onAnomalyCreated function triggers on new anomaly entries, computing a severity level (*info*, *warning*, *critical*) and risk score (0-**100**) based on the deviation value from the edge ML model. It uses adaptive learning with exponential moving average (alpha=0.4) to update per-anomaly-type baselines (gyroscope, acceleration, temperature), starting from offline-calibrated thresholds and bounded between 1-**250**. The enriched cloud child includes instant severity, learned thresholds, and logging for traceability. An Express-based **HTTP** **API** exposes **GET** endpoints for anomalies, history, ML params, sensors, status, and trips, plus a **PUT** /ml to update model parameters remotely.

## Architecture
```
Gateway Node (ESP32) ──WiFi──> Firebase Realtime DB (/sensorData/{key}/anomalies/{id})
                              │
                              └──> onAnomalyCreated (Cloud Function)
                                    │ Computes severity/risk from deviation
                                    │ Updates baselines in /mlLearn/{key}/{type}
                                    │ Writes /sensorData/{key}/anomalies/{id}/cloud
```
                              │
Web Interface (React) ──RTDB Listener──> Enriched anomalies + real-time updates

Deployed in europe-north1 (**API**) and europe-west1 (trigger). No Firestore/Auth/Hosting used here.
​

### Data Model

An incoming anomaly from gateway (under /sensorData/{key}/anomalies/{anomalyId}):

```text
{
    *type*: *gyroscope*,  // or *acceleration*, *temperature*
    *ML*: { *deviation*: 85.3 },  // Edge-computed deviation
    *timestamp*: **1234567890**
}
```

After onAnomalyCreated (adds /cloud child):
```text
{
    ...incoming,
    *cloud*: {
    *severity*: *warning*,
    *riskScore*: 72,
    *modelVersion*: *cloud-ml-v5-adaptive*,
    *updatedAt*: **1234567890**,
    *instantSeverity*: *warning*,
    *deviation*: 85.3,
    *learned*: { *baseline*: 92.1, *warn*: **128**.9, *crit*: **165**.8 },
    *used*: { *baseline*: 90.5, *warn*: **126**.7, *crit*: **162**.9 }
    }
}
```
Baselines persist in /mlLearn/{key}/{type} and /ml (global params: mean, variance, threshold, modelVersion).

# **HTTP** **API** 

## Base **URL**: [https://{region}-{project}.cloudfunctions.net/api](https://{region}-{project}.cloudfunctions.net/api)

### Severity Computation

The function extracts deviation and type, loads prior baseline from /mlLearn, computes:

- Previous warn/crit: baseline * 1.4 / 1.8

- Instant severity: deviation >= crit ? *critical* : >= warn ? *warning* : *info*

- Risk score: min(**100**, round((deviation / crit) * **100**))

- New baseline: max(1, min(**250**, 0.4 * deviation + 0.6 * prevBaseline))

### Local Development

Prerequisites: Node.js 22, Firebase **CLI** (npm i -g firebase-tools), tsc.

Clone repo, cd functions

  npm install

Copy .firebaserc and firebase.json from your project (set projectId)

Run emulator: 
```
  npm run emu 
```
or 
```
  npm run serve
```
## Test **API**: 
  
  curl "[http://**127**.0.0.1:**5001**/{project}/europe-north1/api/ml"](http://**127**.0.0.1:**5001**/{project}/europe-north1/api/ml")

Test trigger: Use Firebase Emulator UI (localhost:**4000**) to write to /sensorData/test/anomalies/testId

Logs: npm run logs (live) or emulator console

TypeScript source in src/index.ts; builds to lib/index.js.

Deployment Auth: firebase login

Select project: firebase use {projectId}

Deploy: 
```
  npm run deploy
```

Verify: Check Functions dashboard or firebase functions:log

### Repo Structure
```
├── src/
│   └── index.ts          # Main entry: API + onAnomalyCreated
├── lib/                  # Built JS (gitignored)
├── package.json          # Node 22, firebase-functions@7.x
├── tsconfig.json         # TypeScript config
├── firebase.json         # Deploy config
└── .firebaserc           # Project config
```
