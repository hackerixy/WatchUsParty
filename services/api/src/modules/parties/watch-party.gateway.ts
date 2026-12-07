import { ConnectedSocket, MessageBody, OnGatewayConnection, SubscribeMessage, WebSocketGateway, WebSocketServer } from "@nestjs/websockets";
import { OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { isIP } from "node:net";
import type { Server, Socket } from "socket.io";
import { AuthService } from "../auth/auth.service";
import { PartiesService } from "./parties.service";
import { PrismaService } from "../../database/prisma.service";

type User = { id: string; username: string };
type SocketData = { user?: User; authHeader?: string; limits?: Record<string, number[]> };
function isBlockedMediaHost(hostname: string) {
  const host = (hostname.startsWith("[") ? hostname.slice(1, -1) : hostname).toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) return true;
  const version = isIP(host);
  if (version === 4) {
    const [a, b] = host.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  if (version === 6) return host === "::" || host === "::1" || /^f[cd]/i.test(host) || /^fe[89ab]/i.test(host) || /^::ffff:/i.test(host);
  return false;
}
type Playback = { partyId: string; revision: number; action: "PLAY" | "PAUSE" | "SEEK" | "SET_RATE"; mediaId: string; positionMs: number; playing: boolean; playbackRate: number; serverTimestampMs: number; changedBy: string };
@WebSocketGateway({ cors: { origin: process.env.CORS_ORIGIN?.split(",") ?? ["http://localhost:8081"] } })
export class WatchPartyGateway implements OnGatewayConnection, OnModuleInit, OnModuleDestroy {
  private cleanupTimer?: ReturnType<typeof setInterval>;
  onModuleInit() {
    this.cleanupTimer = setInterval(() => {
      const activeRooms = [...this.server.sockets.adapter.rooms.keys()].filter(room => !this.server.sockets.sockets.has(room));
      void this.parties.cleanupEmptyParties(activeRooms).catch(() => undefined);
    }, 30_000);
    this.cleanupTimer.unref?.();
  }
  onModuleDestroy() { if (this.cleanupTimer) clearInterval(this.cleanupTimer); }
  @WebSocketServer() server!: Server;
  constructor(private readonly auth: AuthService, private readonly parties: PartiesService, private readonly prisma: PrismaService) {}
  async handleConnection(client: Socket) {
    const raw = client.handshake.auth?.token ?? client.handshake.headers.authorization;
    const header = typeof raw === "string" && raw.startsWith("Bearer ") ? raw : "Bearer " + String(raw ?? "");
    (client.data as SocketData).authHeader = header;
    try {
      (client.data as SocketData).user = await this.auth.authenticate(header);
      const authTimer = setInterval(() => { void this.currentUser(client); }, 30_000);
      let joinedRooms: string[] = [];
      client.on("disconnecting", () => {
        joinedRooms = [...client.rooms].filter(room => room !== client.id);
        for (const room of joinedRooms) void this.parties.touchActivity(room).catch(() => undefined);
      });
      client.once("disconnect", () => {
        clearInterval(authTimer);
        for (const room of joinedRooms) setTimeout(() => { void this.broadcastPresence(room).catch(() => undefined); }, 150);
      });
    } catch { client.disconnect(true); }
  }
  private async currentUser(client: Socket): Promise<User | undefined> {
    const data = client.data as SocketData;
    if (!data.authHeader) return undefined;
    try {
      const user = await this.auth.authenticate(data.authHeader);
      data.user = user;
      return user;
    } catch {
      client.disconnect(true);
      return undefined;
    }
  }
  private async broadcastPresence(partyId: string) {
    const sockets = await this.server.in(partyId).fetchSockets();
    const activeCount = new Set(sockets.map(socket => (socket.data as SocketData).user?.id).filter((id): id is string => !!id)).size;
    this.server.to(partyId).emit("party:state", { partyId, members: await this.parties.members(partyId), activeCount });
  }
  private allowEvent(client: Socket, event: string, limit: number, windowMs: number) {
    const data = client.data as SocketData;
    const now = Date.now();
    const recent = (data.limits?.[event] ?? []).filter(time => now - time < windowMs);
    if (recent.length >= limit) return false;
    recent.push(now);
    data.limits = { ...(data.limits ?? {}), [event]: recent };
    return true;
  }
  @SubscribeMessage("clock:ping")
  clockPing() { return { serverTimeMs: Date.now() }; }
  @SubscribeMessage("party:join")
  async join(@ConnectedSocket() client: Socket, @MessageBody() body: { partyId?: string }) {
    const user = await this.currentUser(client);
    const partyId = body?.partyId;
    if (!user || !partyId || !(await this.parties.isMember(partyId, user.id))) {
      client.emit("server:error", { code: "FORBIDDEN", message: "Join the party through the API before connecting." });
      return { ok: false };
    }
    await client.join(partyId);
    await this.broadcastPresence(partyId);
    const state = await this.prisma.playbackState.findUnique({ where: { partyId } });
    if (state) client.emit("playback:state", this.toPlayback(state));
    const media = await this.parties.mediaSource(partyId);
    if (media?.mediaKind === "LOCAL") client.emit("media:local", { partyId, title: media.mediaTitle ?? "Shared local file" });
    else if (media?.mediaUrl) client.emit("media:source", { partyId, url: media.mediaUrl, title: media.mediaTitle ?? "Shared stream" });
    const history = await this.prisma.chatMessage.findMany({ where: { partyId }, include: { user: { select: { username: true } } }, orderBy: { createdAt: "desc" }, take: 50 });
    client.emit("chat:history", history.reverse().map(m => ({ id: m.id, partyId, userId: m.userId, username: m.user.username, message: m.message, createdAt: m.createdAt.toISOString() })));
    return { ok: true };
  }
  private async resetPlayback(partyId: string, userId: string) {
    const now = BigInt(Date.now());
    const saved = await this.prisma.playbackState.upsert({
      where: { partyId },
      create: { partyId, revision: 1, action: "PAUSE", mediaId: "", positionMs: BigInt(0), playing: false, playbackRate: 1, serverTimestampMs: now, changedBy: userId },
      update: { revision: { increment: 1 }, action: "PAUSE", mediaId: "", positionMs: BigInt(0), playing: false, playbackRate: 1, serverTimestampMs: now, changedBy: userId },
    });
    this.server.to(partyId).emit("playback:state", this.toPlayback(saved));
  }
  private toPlayback(state: { partyId: string; revision: number; action: string; mediaId: string; positionMs: bigint; playing: boolean; playbackRate: number; serverTimestampMs: bigint; changedBy: string }): Playback {
    return { ...state, action: state.action as Playback["action"], positionMs: Number(state.positionMs), serverTimestampMs: Number(state.serverTimestampMs) };
  }
  @SubscribeMessage("media:failed")
  async mediaFailed(@ConnectedSocket() client: Socket, @MessageBody() body: { partyId: string; message?: string }) {
    const user = await this.currentUser(client);
    if (!user || !body?.partyId || !(await this.parties.isMember(body.partyId, user.id))) return { ok: false };
    if (!this.allowEvent(client, "media:failed", 3, 60_000)) return { ok: false };
    const members = await this.parties.members(body.partyId);
    const recipients = new Set(members.filter(member => member.role === "HOST" || member.role === "ADMIN").map(member => member.userId));
    const payload = { userId: user.id, username: user.username, message: typeof body.message === "string" ? body.message.slice(0, 180) : "This participant cannot play the selected video on this device." };
    const sockets = await this.server.in(body.partyId).fetchSockets();
    for (const socket of sockets) if (recipients.has((socket.data as SocketData).user?.id ?? "")) socket.emit("media:failed", payload);
    return { ok: true };
  }
  @SubscribeMessage("media:select")
  async selectMedia(@ConnectedSocket() client: Socket, @MessageBody() body: { partyId: string; url: string; title?: string }) {
    const user = await this.currentUser(client);
    if (!this.allowEvent(client, "media:select", 5, 60_000)) { client.emit("server:error", { code: "RATE_LIMITED", message: "Too many media selection attempts." }); return { ok: false }; }
    if (!user || !body?.partyId || !client.rooms.has(body.partyId) || !(await this.parties.canControl(body.partyId, user.id))) {
      client.emit("server:error", { code: "FORBIDDEN", message: "Only a joined host or admin can select media." });
      return { ok: false };
    }
    try {
      const url = new URL(body.url);
      if (!["https:","http:"].includes(url.protocol) || url.username || url.password || !url.hostname || isBlockedMediaHost(url.hostname)) throw new Error();
      const title = (body.title ?? "Shared stream").slice(0, 120);
      await this.parties.setMedia(user, body.partyId, url.toString(), title);
      await this.resetPlayback(body.partyId, user.id);
      const event = { partyId: body.partyId, url: url.toString(), title, selectedBy: user.id };
      this.server.to(body.partyId).emit("media:source", event);
      return { ok: true };
    } catch {
      client.emit("server:error", { code: "INVALID_MEDIA_URL", message: "Use a valid public HTTPS media URL. DRM-protected services and private local files cannot be shared this way." });
      return { ok: false };
    }
  }
  @SubscribeMessage("media:select-local")
  async selectLocalMedia(@ConnectedSocket() client: Socket, @MessageBody() body: { partyId: string; title: string }) {
    const user = await this.currentUser(client);
    if (!user || !body?.partyId || !client.rooms.has(body.partyId) || !(await this.parties.canControl(body.partyId, user.id))) {
      client.emit("server:error", { code: "FORBIDDEN", message: "Only a joined host or admin can select a local media item." });
      return { ok: false };
    }
    const title = typeof body.title === "string" ? body.title.trim().slice(0, 120) : "";
    if (!title) { client.emit("server:error", { code: "INVALID_MEDIA", message: "A local media title is required." }); return { ok: false }; }
    await this.parties.setLocalMedia(user, body.partyId, title);
    await this.resetPlayback(body.partyId, user.id);
    client.to(body.partyId).emit("media:local", { partyId: body.partyId, title });
    return { ok: true };
  }
  @SubscribeMessage("playback:command")
  async playback(@ConnectedSocket() client: Socket, @MessageBody() body: { partyId: string; action: "PLAY" | "PAUSE" | "SEEK" | "SET_RATE"; positionMs?: number; playbackRate?: number; mediaId?: string }) {
    const user = await this.currentUser(client);
    if (!user || !body?.partyId || !client.rooms.has(body.partyId) || !(await this.parties.canControl(body.partyId, user.id))) {
      client.emit("server:error", { code: "FORBIDDEN", message: "Only a joined host or admin can control playback." });
      return { ok: false };
    }
    if (!this.allowEvent(client, "playback:command", 20, 5_000)) { client.emit("server:error", { code: "RATE_LIMITED", message: "Playback commands are being sent too quickly." }); return { ok: false }; }
    if (!["PLAY", "PAUSE", "SEEK", "SET_RATE"].includes(body.action)) {
      client.emit("server:error", { code: "INVALID_ACTION", message: "Unsupported playback action." });
      return { ok: false };
    }
    const previous = await this.prisma.playbackState.findUnique({ where: { partyId: body.partyId } });
    const position = body.positionMs ?? Number(previous?.positionMs ?? 0);
    const rate = body.playbackRate ?? previous?.playbackRate ?? 1;
    if (!Number.isSafeInteger(position) || position < 0 || !Number.isFinite(rate) || rate < 0.5 || rate > 2) {
      client.emit("server:error", { code: "INVALID_PLAYBACK", message: "Invalid position or playback rate." });
      return { ok: false };
    }
    const action = body.action;
    const saved = await this.prisma.playbackState.upsert({
      where: { partyId: body.partyId },
      create: { partyId: body.partyId, revision: 1, action, mediaId: body.mediaId ?? "", positionMs: BigInt(position), playing: action === "PLAY", playbackRate: rate, serverTimestampMs: BigInt(Date.now()), changedBy: user.id },
      update: { revision: { increment: 1 }, action, mediaId: body.mediaId ?? previous?.mediaId ?? "", positionMs: BigInt(position), playing: action === "PLAY" ? true : action === "PAUSE" ? false : previous?.playing ?? false, playbackRate: rate, serverTimestampMs: BigInt(Date.now()), changedBy: user.id },
    });
    const state = this.toPlayback(saved);
    this.server.to(body.partyId).emit("playback:state", state);
    return { ok: true, revision: state.revision };
  }
  @SubscribeMessage("party:lock")
  async lockParty(@ConnectedSocket() client: Socket, @MessageBody() body: { partyId: string; locked: boolean }) {
    const actor = await this.currentUser(client);
    if (!actor || !body?.partyId || typeof body.locked !== "boolean" || !client.rooms.has(body.partyId)) return { ok: false };
    try {
      const party = await this.parties.setLock(actor, body.partyId, body.locked);
      this.server.to(body.partyId).emit("party:state", { partyId: body.partyId, members: party.members, locked: party.locked });
      return { ok: true, locked: party.locked };
    } catch (error) {
      client.emit("server:error", { code: "LOCK_FAILED", message: error instanceof Error ? error.message : "Could not update room lock." });
      return { ok: false };
    }
  }
  @SubscribeMessage("member:kick")
  async kickMember(@ConnectedSocket() client: Socket, @MessageBody() body: { partyId: string; userId: string }) {
    const actor = await this.currentUser(client);
    if (!actor || !body?.partyId || !body.userId || !client.rooms.has(body.partyId) || !this.allowEvent(client, "member:kick", 5, 60_000)) return { ok: false };
    try {
      await this.parties.kick(actor, body.partyId, body.userId);
      const sockets = await this.server.in(body.partyId).fetchSockets();
      for (const socket of sockets) {
        if ((socket.data as SocketData).user?.id === body.userId) {
          socket.emit("party:removed", { message: "You were removed from this party." });
          await socket.leave(body.partyId);
        }
      }
      this.server.to(body.partyId).emit("party:state", { partyId: body.partyId, members: await this.parties.members(body.partyId) });
      return { ok: true };
    } catch (error) {
      client.emit("server:error", { code: "MODERATION_FAILED", message: error instanceof Error ? error.message : "Could not remove member." });
      return { ok: false };
    }
  }
  @SubscribeMessage("member:ban")
  async banMember(@ConnectedSocket() client: Socket, @MessageBody() body: { partyId: string; userId: string; reason?: string }) {
    const actor = await this.currentUser(client);
    if (!actor || !body?.partyId || !body.userId || !client.rooms.has(body.partyId) || !this.allowEvent(client, "member:ban", 5, 60_000)) return { ok: false };
    try {
      await this.parties.ban(actor, body.partyId, body.userId, body.reason);
      const sockets = await this.server.in(body.partyId).fetchSockets();
      for (const socket of sockets) {
        if ((socket.data as SocketData).user?.id === body.userId) {
          socket.emit("party:removed", { message: "You were banned from this party." });
          await socket.leave(body.partyId);
        }
      }
      this.server.to(body.partyId).emit("party:state", { partyId: body.partyId, members: await this.parties.members(body.partyId) });
      return { ok: true };
    } catch (error) {
      client.emit("server:error", { code: "MODERATION_FAILED", message: error instanceof Error ? error.message : "Could not ban member." });
      return { ok: false };
    }
  }
  @SubscribeMessage("member:role")
  async setMemberRole(@ConnectedSocket() client: Socket, @MessageBody() body: { partyId: string; userId: string; role: "ADMIN" | "MEMBER" }) {
    const actor = await this.currentUser(client);
    if (!actor || !body?.partyId || !body.userId || !client.rooms.has(body.partyId) || !["ADMIN", "MEMBER"].includes(body.role) || !this.allowEvent(client, "member:role", 5, 60_000)) return { ok: false };
    try {
      await this.parties.setMemberRole(actor, body.partyId, body.userId, body.role);
      this.server.to(body.partyId).emit("party:state", { partyId: body.partyId, members: await this.parties.members(body.partyId) });
      return { ok: true };
    } catch (error) {
      client.emit("server:error", { code: "MODERATION_FAILED", message: error instanceof Error ? error.message : "Could not change role." });
      return { ok: false };
    }
  }
  @SubscribeMessage("reaction:send")
  async reaction(@ConnectedSocket() client: Socket, @MessageBody() body: { partyId: string; emoji: string }) {
    const user = await this.currentUser(client);
    const allowed = ["❤️", "😂", "🔥", "👏", "😮", "🎉"];
    if (!user || !body?.partyId || !(await this.parties.isMember(body.partyId, user.id))) {
      client.emit("server:error", { code: "FORBIDDEN", message: "You are not a member of this party." });
      return { ok: false };
    }
    if (!client.rooms.has(body.partyId)) { await client.join(body.partyId); await this.broadcastPresence(body.partyId); }
    if (!this.allowEvent(client, "reaction:send", 8, 10_000) || !allowed.includes(body.emoji)) {
      client.emit("server:error", { code: "INVALID_REACTION", message: "Reaction is invalid or being sent too quickly." });
      return { ok: false };
    }
    this.server.to(body.partyId).emit("party:reaction", { partyId: body.partyId, userId: user.id, username: user.username, emoji: body.emoji, createdAt: new Date().toISOString() });
    return { ok: true };
  }
  @SubscribeMessage("chat:send")
  async chat(@ConnectedSocket() client: Socket, @MessageBody() body: { partyId: string; message: string }) {
    const user = await this.currentUser(client);
    if (!user || !body?.partyId || !(await this.parties.isMember(body.partyId, user.id))) {
      client.emit("server:error", { code: "FORBIDDEN", message: "You are not a member of this party." });
      return { ok: false };
    }
    if (!client.rooms.has(body.partyId)) { await client.join(body.partyId); await this.broadcastPresence(body.partyId); }
    if (!this.allowEvent(client, "chat:send", 6, 10_000)) { client.emit("server:error", { code: "RATE_LIMITED", message: "Slow down before sending another message." }); return { ok: false }; }
    const message = typeof body.message === "string" ? body.message.trim() : "";
    if (!message || message.length > 500) {
      client.emit("server:error", { code: "INVALID_MESSAGE", message: "Chat messages must contain 1–500 characters." });
      return { ok: false };
    }
    const saved = await this.prisma.chatMessage.create({ data: { partyId: body.partyId, userId: user.id, message }, include: { user: { select: { username: true } } } });
    const event = { id: saved.id, partyId: saved.partyId, userId: saved.userId, username: saved.user.username, message: saved.message, createdAt: saved.createdAt.toISOString() };
    this.server.to(body.partyId).emit("chat:message", event);
    return { ok: true, id: saved.id };
  }

  @SubscribeMessage("rtc:offer")
  async relayOffer(@ConnectedSocket() client: Socket, @MessageBody() body: { partyId?: string; sdp?: string }) {
    const user = await this.currentUser(client);
    const partyId = body?.partyId;
    if (!user || !partyId || !client.rooms.has(partyId) || !(await this.parties.isHost(partyId, user.id))) {
      client.emit("server:error", { code: "RTC_FORBIDDEN", message: "Only the host can start a gameplay stream." });
      return { ok: false };
    }
    if (!this.allowEvent(client, "rtc:offer", 4, 10_000) || typeof body.sdp !== "string" || body.sdp.length > 300_000) {
      client.emit("server:error", { code: "RTC_INVALID_OFFER", message: "The WebRTC offer is invalid or rate limited." });
      return { ok: false };
    }
    client.to(partyId).emit("rtc:offer", { partyId, sdp: body.sdp, from: client.id });
    return { ok: true };
  }

  @SubscribeMessage("rtc:answer")
  async relayAnswer(@ConnectedSocket() client: Socket, @MessageBody() body: { partyId?: string; sdp?: string }) {
    const user = await this.currentUser(client);
    const partyId = body?.partyId;
    if (!user || !partyId || !client.rooms.has(partyId) || await this.parties.isHost(partyId, user.id) || !(await this.parties.isMember(partyId, user.id))) {
      client.emit("server:error", { code: "RTC_FORBIDDEN", message: "Only a joined viewer can answer the host." });
      return { ok: false };
    }
    if (!this.allowEvent(client, "rtc:answer", 4, 10_000) || typeof body.sdp !== "string" || body.sdp.length > 300_000) {
      client.emit("server:error", { code: "RTC_INVALID_ANSWER", message: "The WebRTC answer is invalid or rate limited." });
      return { ok: false };
    }
    client.to(partyId).emit("rtc:answer", { partyId, sdp: body.sdp, from: client.id });
    return { ok: true };
  }

  @SubscribeMessage("rtc:ice")
  async relayICE(@ConnectedSocket() client: Socket, @MessageBody() body: { partyId?: string; candidate?: { candidate?: string; sdpMid?: string; sdpMLineIndex?: number } }) {
    const user = await this.currentUser(client);
    const partyId = body?.partyId;
    const candidate = body?.candidate;
    if (!user || !partyId || !client.rooms.has(partyId) || !(await this.parties.isMember(partyId, user.id))) {
      client.emit("server:error", { code: "RTC_FORBIDDEN", message: "Join this room before exchanging ICE candidates." });
      return { ok: false };
    }
    if (!this.allowEvent(client, "rtc:ice", 40, 10_000) || typeof candidate?.candidate !== "string" || candidate.candidate.length > 4_096) {
      client.emit("server:error", { code: "RTC_INVALID_ICE", message: "The ICE candidate is invalid or rate limited." });
      return { ok: false };
    }
    client.to(partyId).emit("rtc:ice", { partyId, candidate, from: client.id });
    return { ok: true };
  }

  @SubscribeMessage("rtc:hangup")
  async relayHangup(@ConnectedSocket() client: Socket, @MessageBody() body: { partyId?: string }) {
    const user = await this.currentUser(client);
    const partyId = body?.partyId;
    if (!user || !partyId || !client.rooms.has(partyId) || !(await this.parties.isMember(partyId, user.id))) return { ok: false };
    client.to(partyId).emit("rtc:hangup", { partyId, from: client.id });
    return { ok: true };
  }

}
