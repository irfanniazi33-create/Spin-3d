const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const { test, before, after, beforeEach } = require("node:test");
const fs = require("node:fs");

let testEnv;
const PROJECT_ID = process.env.GCP_PROJECT || "demo-no-project";
const ALICE_UID = "alice_uid_001";
const BOB_UID = "bob_uid_002";
const CHARLIE_UID = "charlie_uid_003";

const [emulatorHost, emulatorPortStr] = (process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8085").split(":");
const emulatorPort = parseInt(emulatorPortStr, 10);

function pastDate(ms = 1000) {
  return new Date(Date.now() - ms);
}

before(async () => {
  const rules = fs.readFileSync("./firestore.rules", "utf8");
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules,
      host: emulatorHost,
      port: emulatorPort,
    },
  });
});

after(async () => {
  if (testEnv) await testEnv.cleanup();
});

beforeEach(async () => {
  if (testEnv) await testEnv.clearFirestore();
});

test("Unauthenticated users cannot read or write any collection", async () => {
  const unauth = testEnv.unauthenticatedContext().firestore();
  await assertFails(unauth.collection("users").doc(ALICE_UID).get());
  await assertFails(unauth.collection("usernames").doc("alice").get());
  await assertFails(unauth.collection("playerIds").doc("YASHFA-AB12CD").get());
  await assertFails(unauth.collection("rooms").where("status", "==", "waiting").get());
});

test("Atomic registration claims unique username, YASHFA/KIRAN/SHAJIA playerId, profile, and directory", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const now = pastDate(2000);

  // Batch registration (mirrors Kotlin runTransaction / WriteBatch)
  const batch = aliceDb.batch();
  batch.set(aliceDb.collection("usernames").doc("alice_pro"), {
    userId: ALICE_UID,
    username: "Alice_Pro",
    usernameLower: "alice_pro",
    createdAt: now,
  });
  batch.set(aliceDb.collection("playerIds").doc("YASHFA-X8K92Q"), {
    userId: ALICE_UID,
    username: "Alice_Pro",
    prefix: "YASHFA",
    playerId: "YASHFA-X8K92Q",
    createdAt: now,
  });
  batch.set(aliceDb.collection("users").doc(ALICE_UID), {
    userId: ALICE_UID,
    username: "Alice_Pro",
    usernameLower: "alice_pro",
    playerId: "YASHFA-X8K92Q",
    age: 22,
    gender: "Female",
    level: 1,
    exp: 0,
    coins: 100,
    kills: 0,
    wins: 0,
    survived: 0,
    lastWeapon: "ar1",
    createdAt: now,
    updatedAt: now,
  });
  batch.set(aliceDb.collection("playerDirectory").doc(ALICE_UID), {
    userId: ALICE_UID,
    username: "Alice_Pro",
    usernameLower: "alice_pro",
    playerId: "YASHFA-X8K92Q",
    level: 1,
    kills: 0,
    wins: 0,
    online: true,
    currentRoomId: "",
    lastSeen: now,
    createdAt: now,
    updatedAt: now,
  });
  await assertSucceeds(batch.commit());

  // Duplicate case-insensitive username by Bob must fail
  await assertFails(
    bobDb.collection("usernames").doc("alice_pro").set({
      userId: BOB_UID,
      username: "ALICE_PRO",
      usernameLower: "alice_pro",
      createdAt: pastDate(),
    })
  );

  // Invalid Player ID prefix must fail
  await assertFails(
    bobDb.collection("playerIds").doc("OTHER-X8K92Q").set({
      userId: BOB_UID,
      username: "Bob99",
      prefix: "OTHER",
      playerId: "OTHER-X8K92Q",
      createdAt: pastDate(),
    })
  );

  // Valid KIRAN prefix succeeds for Bob, but duplicate YASHFA-X8K92Q fails
  await assertFails(
    bobDb.collection("playerIds").doc("YASHFA-X8K92Q").set({
      userId: BOB_UID,
      username: "Bob99",
      prefix: "YASHFA",
      playerId: "YASHFA-X8K92Q",
      createdAt: pastDate(),
    })
  );

  await assertSucceeds(
    bobDb.collection("playerIds").doc("KIRAN-P7M42L").set({
      userId: BOB_UID,
      username: "Bob99",
      prefix: "KIRAN",
      playerId: "KIRAN-P7M42L",
      createdAt: pastDate(),
    })
  );

  // Bob cannot read Alice's private profile (which has age/gender)
  await assertFails(bobDb.collection("users").doc(ALICE_UID).get());

  // Alice cannot change her permanent playerId or username, nor add ghost fields
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).update({
      playerId: "SHAJIA-B5N81Z",
      updatedAt: pastDate(),
    })
  );
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).update({
      isAdmin: true,
      updatedAt: pastDate(),
    })
  );

  // Alice can update her stats/coins/skins
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).update({
      coins: 160,
      kills: 2,
      updatedAt: pastDate(),
    })
  );
});

test("Directory online/offline queries and Friend Requests + Friendships work securely", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const charlieDb = testEnv.authenticatedContext(CHARLIE_UID).firestore();
  const now = pastDate(2000);

  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const adminDb = ctx.firestore();
    await adminDb.collection("playerDirectory").doc(ALICE_UID).set({
      userId: ALICE_UID, username: "Alice_Pro", usernameLower: "alice_pro", playerId: "YASHFA-X8K92Q",
      level: 2, kills: 5, wins: 1, online: true, currentRoomId: "", lastSeen: now, createdAt: now, updatedAt: now,
    });
    await adminDb.collection("playerDirectory").doc(BOB_UID).set({
      userId: BOB_UID, username: "Bob_King", usernameLower: "bob_king", playerId: "SHAJIA-B5N81Z",
      level: 1, kills: 0, wins: 0, online: false, currentRoomId: "", lastSeen: now, createdAt: now, updatedAt: now,
    });
  });

  await assertSucceeds(aliceDb.collection("playerDirectory").where("online", "==", true).get());
  await assertSucceeds(aliceDb.collection("playerDirectory").where("online", "==", false).get());

  // Friend request Alice -> Bob
  const reqId = `${ALICE_UID}_${BOB_UID}`;
  await assertSucceeds(
    aliceDb.collection("friendRequests").doc(reqId).set({
      fromUid: ALICE_UID,
      fromUsername: "Alice_Pro",
      fromPlayerId: "YASHFA-X8K92Q",
      toUid: BOB_UID,
      toUsername: "Bob_King",
      toPlayerId: "SHAJIA-B5N81Z",
      memberUids: [ALICE_UID, BOB_UID],
      status: "pending",
      createdAt: now,
      updatedAt: now,
    })
  );

  // Charlie cannot read or accept Alice->Bob request
  await assertFails(charlieDb.collection("friendRequests").doc(reqId).get());
  await assertFails(charlieDb.collection("friendRequests").doc(reqId).update({ status: "accepted", updatedAt: pastDate() }));

  // Bob accepts and creates friendship
  await assertSucceeds(bobDb.collection("friendRequests").doc(reqId).update({ status: "accepted", updatedAt: pastDate() }));
  await assertSucceeds(
    bobDb.collection("friendships").doc(reqId).set({
      memberUids: [ALICE_UID, BOB_UID],
      uid1: ALICE_UID, username1: "Alice_Pro", playerId1: "YASHFA-X8K92Q",
      uid2: BOB_UID, username2: "Bob_King", playerId2: "SHAJIA-B5N81Z",
      createdAt: pastDate(),
    })
  );

  // Terminal lock: cannot re-open accepted friend request
  await assertFails(bobDb.collection("friendRequests").doc(reqId).update({ status: "pending", updatedAt: pastDate() }));
  // Alice queries her friendships
  await assertSucceeds(aliceDb.collection("friendships").where("memberUids", "array-contains", ALICE_UID).get());
});

test("Rooms, players, and isolated WebRTC signals enforce host, join, and peer rules", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const charlieDb = testEnv.authenticatedContext(CHARLIE_UID).firestore();
  const now = pastDate(2000);
  const roomId = "room_abc123";

  // Alice creates room with Mini Desert map
  await assertSucceeds(
    aliceDb.collection("rooms").doc(roomId).set({
      code: "AB12CD",
      hostUid: ALICE_UID,
      hostUsername: "Alice_Pro",
      selectedMapId: "desert",
      resolvedMapId: "desert",
      mode: "teams",
      status: "waiting",
      roundNumber: 1,
      hunterUid: "",
      roundEndsAtMs: 0,
      maxPlayers: 6,
      isPublic: true,
      memberUids: [ALICE_UID],
      createdAt: now,
      updatedAt: now,
    })
  );

  // Bob joins waiting room
  await assertSucceeds(
    bobDb.collection("rooms").doc(roomId).update({
      memberUids: [ALICE_UID, BOB_UID],
      updatedAt: pastDate(),
    })
  );

  // Bob creates his room player doc
  await assertSucceeds(
    bobDb.collection("rooms").doc(roomId).collection("players").doc(BOB_UID).set({
      roomId,
      userId: BOB_UID,
      username: "Bob_King",
      playerId: "SHAJIA-B5N81Z",
      team: "blue",
      ready: true,
      weaponId: "ar1",
      skinId: "golden",
      hp: 200,
      alive: true,
      kills: 0,
      survived: 0,
      micOn: true,
      speaking: false,
      x: 4.5,
      y: 0,
      z: -3.2,
      yaw: 0,
      pitch: 0,
      crouching: false,
      sprinting: false,
      createdAt: now,
      updatedAt: now,
    })
  );

  // Non-host Bob cannot change room status/map
  await assertFails(
    bobDb.collection("rooms").doc(roomId).update({
      status: "spinning",
      updatedAt: pastDate(),
    })
  );

  // Host Alice starts spinning
  await assertSucceeds(
    aliceDb.collection("rooms").doc(roomId).update({
      status: "spinning",
      resolvedMapId: "snow",
      updatedAt: pastDate(),
    })
  );

  // WebRTC signaling Alice -> Bob
  await assertSucceeds(
    aliceDb.collection("rooms").doc(roomId).collection("signals").doc("sig_1").set({
      roomId,
      fromUid: ALICE_UID,
      toUid: BOB_UID,
      type: "offer",
      payload: "{\"sdp\":\"v=0...\"}",
      memberUids: [ALICE_UID, BOB_UID],
      createdAt: pastDate(),
    })
  );

  // Charlie cannot read Alice<->Bob WebRTC signals
  await assertFails(charlieDb.collection("rooms").doc(roomId).collection("signals").doc("sig_1").get());
  await assertFails(
    charlieDb.collection("rooms").doc(roomId).collection("signals").where("memberUids", "array-contains", ALICE_UID).get()
  );

  // Bob can query his own signals and delete consumed signal
  await assertSucceeds(
    bobDb.collection("rooms").doc(roomId).collection("signals").where("memberUids", "array-contains", BOB_UID).get()
  );
  await assertSucceeds(bobDb.collection("rooms").doc(roomId).collection("signals").doc("sig_1").delete());
});
