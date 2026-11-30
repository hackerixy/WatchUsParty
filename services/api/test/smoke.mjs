import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { PrismaClient } from "@prisma/client";
import { io } from "socket.io-client";

const prisma = new PrismaClient();
const port = Number(process.env.API_PORT || 3210);
const base = `http://127.0.0.1:${port}`;
const prefix = `ci_${Date.now().toString(36)}_`;
const server = spawn(process.execPath, ["dist/main.js"], { env: { ...process.env, API_PORT: String(port), CORS_ORIGIN: "http://localhost:8081" }, stdio: "ignore" });
const createdUsers = [];
const sockets = [];
async function request(path, method = "GET", token, body) {
  const response = await fetch(base + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = await response.json().catch(() => ({}));
  return { status: response.status, data };
}
async function waitForApi() {
  for (let i = 0; i < 40; i++) {
    if (server.exitCode !== null) throw new Error(`API exited early with code ${server.exitCode}`);
    try { const result = await fetch(base + "/health"); if (result.ok) return; } catch {}
    await delay(500);
  }
  throw new Error("API did not become healthy in 20 seconds");
}
async function register(suffix) {
  const username = prefix + suffix;
  const result = await request("/auth/register", "POST", undefined, { username, password: "Safe-CI-Password-123", acceptedTerms: true });
  assert.equal(result.status, 201, JSON.stringify(result.data));
  createdUsers.push(username);
  return result.data;
}
async function connect(token) {
  const socket = io(base, { transports: ["websocket"], auth: { token }, reconnection: false, timeout: 8000 });
  sockets.push(socket);
  await new Promise((resolve, reject) => {
    socket.once("connect", resolve);
    socket.once("connect_error", reject);
  });
  return socket;
}
function emit(socket, event, body) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(`No acknowledgement for ${event}`)), 5000);
    socket.emit(event, body, result => { clearTimeout(timeout); resolve(result); });
  });
}
try {
  await waitForApi();
  const host = await register("host");
  const memberA = await register("membera");
  const memberB = await register("memberb");
  const memberC = await register("memberc");
  const outsider = await register("outsider");

  const me = await request("/auth/me", "GET", host.accessToken);
  assert.equal(me.status, 200);
  assert.equal(me.data.user.username, prefix + "host");

  const partyResult = await request("/parties", "POST", host.accessToken, { name: "CI private room", visibility: "PRIVATE" });
  assert.equal(partyResult.status, 201, JSON.stringify(partyResult.data));
  const party = partyResult.data;
  assert.ok(party.inviteCode);

  let expectedMembers = 1;
  for (const member of [memberA, memberB, memberC]) {
    const joined = await request(`/parties/${party.id}/join`, "POST", member.accessToken, { inviteCode: party.inviteCode });
    assert.equal(joined.status, 201, JSON.stringify(joined.data));
    expectedMembers += 1;
    assert.equal(joined.data.members.length, expectedMembers);
  }
  const full = await request(`/parties/${party.id}/join`, "POST", outsider.accessToken, { inviteCode: party.inviteCode });
  assert.equal(full.status, 409, JSON.stringify(full.data));

  const hostSocket = await connect(host.accessToken);
  const socketA = await connect(memberA.accessToken);
  const socketB = await connect(memberB.accessToken);
  const socketC = await connect(memberC.accessToken);
  for (const socket of [hostSocket, socketA, socketB, socketC]) {
    const joined = await emit(socket, "party:join", { partyId: party.id });
    assert.equal(joined.ok, true);
  }

  const media = await emit(hostSocket, "media:select", { partyId: party.id, url: "https://media.example.com/ci-test.m3u8", title: "CI stream" });
  assert.equal(media.ok, true);
  const play = await emit(hostSocket, "playback:command", { partyId: party.id, action: "PLAY", positionMs: 120000, playbackRate: 1.25 });
  assert.equal(play.ok, true);
  const playback = await prisma.playbackState.findUnique({ where: { partyId: party.id } });
  assert.equal(playback.playing, true);
  assert.equal(Number(playback.positionMs), 120000);
  assert.equal(playback.playbackRate, 1.25);

  const deniedPlayback = await emit(socketA, "playback:command", { partyId: party.id, action: "PAUSE", positionMs: 120000 });
  assert.equal(deniedPlayback.ok, false);

  const chat = await emit(socketA, "chat:send", { partyId: party.id, message: "Hello from CI" });
  assert.equal(chat.ok, true);
  assert.equal(await prisma.chatMessage.count({ where: { partyId: party.id, message: "Hello from CI" } }), 1);
  const reaction = await emit(socketB, "reaction:send", { partyId: party.id, emoji: "🔥" });
  assert.equal(reaction.ok, true);

  const report = await request(`/parties/${party.id}/report`, "POST", memberA.accessToken, { reportedUserId: memberB.user.id, reason: "CI moderation report." });
  assert.equal(report.status, 201);
  assert.equal(await prisma.userReport.count({ where: { partyId: party.id, reporterId: memberA.user.id } }), 1);

  const block = await request("/auth/blocks", "POST", memberA.accessToken, { blockedUserId: outsider.user.id });
  assert.equal(block.status, 201);
  const blockedJoin = await request(`/parties/${party.id}/join`, "POST", outsider.accessToken, { inviteCode: party.inviteCode });
  assert.equal(blockedJoin.status, 403);

  const promoted = await emit(hostSocket, "member:role", { partyId: party.id, userId: memberB.user.id, role: "ADMIN" });
  assert.equal(promoted.ok, true);
  const members = await prisma.partyMember.findUnique({ where: { partyId_userId: { partyId: party.id, userId: memberB.user.id } } });
  assert.equal(members.role, "ADMIN");

  const removedPromise = new Promise(resolve => socketA.once("party:removed", resolve));
  const kicked = await emit(socketB, "member:kick", { partyId: party.id, userId: memberA.user.id });
  assert.equal(kicked.ok, true);
  await removedPromise;
  assert.equal(await prisma.partyMember.count({ where: { partyId: party.id, userId: memberA.user.id } }), 0);

  const bannedPromise = new Promise(resolve => socketC.once("party:removed", resolve));
  const banned = await emit(hostSocket, "member:ban", { partyId: party.id, userId: memberC.user.id, reason: "CI ban test" });
  assert.equal(banned.ok, true);
  await bannedPromise;
  const bannedJoin = await request(`/parties/${party.id}/join`, "POST", memberC.accessToken, { inviteCode: party.inviteCode });
  assert.equal(bannedJoin.status, 403);

  const locked = await request(`/parties/${party.id}/lock`, "POST", host.accessToken, { locked: true });
  assert.equal(locked.status, 201);
  const publicRooms = await request("/parties/public");
  assert.equal(publicRooms.status, 200);
  assert.equal(publicRooms.data.some(room => room.id === party.id), false);

  const deletion = await request("/auth/account", "DELETE", outsider.accessToken);
  assert.equal(deletion.status, 200);
  const deletedLogin = await request("/auth/login", "POST", undefined, { username: prefix + "outsider", password: "Safe-CI-Password-123" });
  assert.equal(deletedLogin.status, 401);

  const logout = await request("/auth/logout", "POST", host.accessToken);
  assert.equal(logout.status, 201);
  const revoked = await request("/auth/me", "GET", host.accessToken);
  assert.equal(revoked.status, 401);

  console.log("API integration tests passed: auth, revocation, account deletion, private invite, capacity, PostgreSQL playback/chat, reactions, reports, blocks, kick, ban, and admin role.");
} finally {
  for (const socket of sockets) socket.disconnect();
  server.kill("SIGTERM");
  await delay(300);
  if (createdUsers.length) await prisma.user.deleteMany({ where: { username: { startsWith: prefix } } }).catch(() => {});
  await prisma.$disconnect();
}
