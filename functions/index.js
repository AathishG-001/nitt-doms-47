const functions = require("firebase-functions");
const admin = require("firebase-admin");

admin.initializeApp();

exports.sendNotification = functions.https.onCall(async (data) => {
  const { title, body } = data;

  const tokensSnap = await admin.firestore().collection("fcmTokens").get();

  const tokens = tokensSnap.docs.map(d => d.data().token).filter(Boolean);

  if (tokens.length === 0) return { success: false };

  const payload = {
    notification: { title, body },
  };

  await admin.messaging().sendToDevice(tokens, payload);

  return { success: true };
});
