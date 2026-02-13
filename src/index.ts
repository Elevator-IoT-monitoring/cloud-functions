/**
 * Import function triggers from their respective submodules:
 *
 * import {onCall} from "firebase-functions/v2/https";
 * import {onDocumentWritten} from "firebase-functions/v2/firestore";
 *
 * See a full list of supported triggers at https://firebase.google.com/docs/functions
 */




import { setGlobalOptions } from "firebase-functions";
import { onRequest } from "firebase-functions/https";
import * as logger from "firebase-functions/logger";
import * as admin from "firebase-admin";

admin.initializeApp();

setGlobalOptions({
    maxInstances: 10,
    region: "europe-north1"
});

// "helloWorld" is an example of a Cloud Function that is triggered by an HTTP request.
// The function sends a greeting to the client.

export const helloWorld = onRequest(
  { region: "europe-north1" },
  async (request, response) => {
    try {
      const rawName = request.query.name;
      const name =
        typeof rawName === "string" && rawName.trim().length > 0
          ? rawName.trim()
          : "test 123";

      logger.info("Writing to Realtime Database", { name });

      const usersRef = admin.database().ref("users");
      const newUserRef = await usersRef.push({
        name,
        createdAt: Date.now(),
      });

      // Message back to the client with the new user's ID on the website
      response.send(`User created with ID: ${newUserRef.key}`);
    } catch (error) {
      logger.error("Error writing to Realtime Database", error);
      response.status(500).send("Something went wrong.");
    }
});






// Start writing functions
// https://firebase.google.com/docs/functions/typescript

// For cost control, you can set the maximum number of containers that can be
// running at the same time. This helps mitigate the impact of unexpected
// traffic spikes by instead downgrading performance. This limit is a
// per-function limit. You can override the limit for each function using the
// `maxInstances` option in the function's options, e.g.
// `onRequest({ maxInstances: 5 }, (req, res) => { ... })`.
// NOTE: setGlobalOptions does not apply to functions using the v1 API. V1
// functions should each use functions.runWith({ maxInstances: 10 }) instead.
// In the v1 API, each function can only serve one request per container, so
// this will be the maximum concurrent request count.
