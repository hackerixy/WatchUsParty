import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const port = Number(process.env.API_PORT || 3210);
const base = `http://127.0.0.1:${port}`;
const prefix = `ci_${Date.now().toString(36)}_`;
const server = spawn(process.execPath, ["dist/main.js"], { env: { ...process.env, API_PORT: String(port), CORS_ORIGIN: "http://localhost:8081" }, stdio: "ignore" });
const createdUsers = [];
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
try {
  await waitForApi();
  async function register(suffix) {
    const username = prefix + suffix;
    const result = await request("/auth/register", "POST", undefined, { username, password: "Safe-CI-Password-123", acceptedTerms: true });
    assert.equal(result.status, 201, JSON.stringify(result.data));
    createdUsers.push(username);
    return result.data;
  }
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

  const locked = await request(`/parties/${party.id}/lock`, "POST", host.accessToken, { locked: true });
  assert.equal(locked.status, 201);
  const lockedJoin = await request(`/parties/${party.id}/join`, "POST", outsider.accessToken, { inviteCode: party.inviteCode });
  assert.equal(lockedJoin.status, 403);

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

  console.log("API smoke tests passed: registration, sessions, private invite, 4-member cap, lock, public listing, logout revocation, and account deletion.");
} finally {
  server.kill("SIGTERM");
  await delay(300);
  if (createdUsers.length) await prisma.user.deleteMany({ where: { username: { startsWith: prefix } } }).catch(() => {});
  await prisma.$disconnect();
}
