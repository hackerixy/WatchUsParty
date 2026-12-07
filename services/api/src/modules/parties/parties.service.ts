import { Injectable, ForbiddenException, NotFoundException, BadRequestException, ConflictException } from "@nestjs/common";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { Prisma, PartyVisibility } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";

type User = { id: string; username: string };
const partyInclude = { members: { include: { user: { select: { id: true, username: true } } }, orderBy: { joinedAt: "asc" as const } } };

@Injectable()
export class PartiesService {
  constructor(private readonly prisma: PrismaService) {}
  private mediaKey() {
    const secret = process.env.JWT_SECRET;
    if (!secret || secret.length < 32) throw new Error("JWT_SECRET must be configured to protect shared media URLs.");
    return createHash("sha256").update(secret).digest();
  }
  private encryptMediaUrl(value: string) {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.mediaKey(), iv);
    const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
    return "enc:v1:" + iv.toString("base64url") + ":" + cipher.getAuthTag().toString("base64url") + ":" + encrypted.toString("base64url");
  }
  private decryptMediaUrl(value: string) {
    if (!value.startsWith("enc:v1:")) return value;
    const [, , iv, tag, data] = value.split(":");
    const decipher = createDecipheriv("aes-256-gcm", this.mediaKey(), Buffer.from(iv, "base64url"));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
  }
  private view(p: any) {
    return {
      id: p.id, name: p.name, visibility: p.visibility, inviteCode: p.visibility === "PRIVATE" ? p.inviteCode : undefined,
      createdAt: p.createdAt.toISOString(), locked: p.locked,
      members: p.members.map((m: any) => ({ userId: m.userId, username: m.user.username, role: m.role, joinedAt: m.joinedAt.toISOString() })),
    };
  }
  async create(user: User, input: { name?: string; visibility?: "PUBLIC" | "PRIVATE" }) {
    const name = input.name?.trim();
    if (!name || name.length > 60) throw new BadRequestException("Party name is required (max 60 characters).");
    const visibility = input.visibility === "PUBLIC" ? PartyVisibility.PUBLIC : PartyVisibility.PRIVATE;
    const inviteCode = visibility === "PRIVATE" ? randomBytes(5).toString("hex").toUpperCase() : null;
    const party = await this.prisma.party.create({
      data: { name, visibility, inviteCode, hostId: user.id, lastActivityAt: new Date(), members: { create: { userId: user.id, role: "HOST" } } },
      include: partyInclude,
    });
    return this.view(party);
  }
  async list() {
    const parties = await this.prisma.party.findMany({
      where: { visibility: PartyVisibility.PUBLIC },
      include: partyInclude,
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    return parties.map(p => this.view(p));
  }
  async listMine(user: User) {
    const parties = await this.prisma.party.findMany({
      where: { OR: [{ hostId: user.id }, { members: { some: { userId: user.id } } }] },
      include: partyInclude,
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    return parties.map(p => this.view(p));
  }
  async touchActivity(partyId: string) {
    await this.prisma.party.updateMany({ where: { id: partyId }, data: { lastActivityAt: new Date() } });
  }
  async cleanupEmptyParties(activePartyIds: string[] = []) {
    const cutoff = new Date(Date.now() - 5 * 60_000);
    return this.prisma.party.deleteMany({
      where: { lastActivityAt: { lt: cutoff }, id: { notIn: activePartyIds } },
    });
  }
  async join(user: User, idOrCode: string, code?: string) {
    const id = idOrCode.trim();
    try {
      return await this.prisma.$transaction(async tx => {
        const p = await tx.party.findFirst({ where: { OR: [{ id }, { inviteCode: id.toUpperCase() }] }, include: partyInclude });
        if (!p) throw new NotFoundException("Party not found.");
        const ban = await tx.partyBan.findUnique({ where: { partyId_userId: { partyId: p.id, userId: user.id } } });
        if (ban) throw new ForbiddenException("You are banned from this party.");
        const currentMemberIds = p.members.map(member => member.userId);
        if (currentMemberIds.length) {
          const block = await tx.userBlock.findFirst({ where: { OR: [
            { blockerId: user.id, blockedId: { in: currentMemberIds } },
            { blockerId: { in: currentMemberIds }, blockedId: user.id },
          ] } });
          if (block) throw new ForbiddenException("A user in this party has blocked you, or you have blocked a current member.");
        }
        if (p.visibility === PartyVisibility.PRIVATE && p.inviteCode !== code?.toUpperCase() && p.inviteCode !== id.toUpperCase()) {
          throw new ForbiddenException("A valid invite code is required.");
        }
        if (p.locked && p.hostId !== user.id) throw new ForbiddenException("This party is locked.");
        if (p.members.some(m => m.userId === user.id)) {
          await tx.party.update({ where: { id: p.id }, data: { lastActivityAt: new Date() } });
          return this.view(p);
        }
        if (p.members.length >= 4) throw new ConflictException("Party is full (maximum 4 people).");
        await tx.partyMember.create({ data: { partyId: p.id, userId: user.id, role: p.hostId === user.id ? "HOST" : "MEMBER" } });
        await tx.party.update({ where: { id: p.id }, data: { lastActivityAt: new Date() } });
        const updated = await tx.party.findUniqueOrThrow({ where: { id: p.id }, include: partyInclude });
        return this.view(updated);
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
        throw new ConflictException("Party membership changed concurrently. Please retry.");
      }
      throw error;
    }
  }
  async leave(user: User, id: string) {
    const party = await this.prisma.party.findUnique({ where: { id }, select: { id: true, hostId: true } });
    if (!party) throw new NotFoundException("Party not found.");
    // Keep the host's membership record when they leave the screen so host-only
    // actions (including reactions) remain authorized and they can rejoin later.
    if (party.hostId !== user.id) await this.prisma.partyMember.deleteMany({ where: { partyId: id, userId: user.id } });
    await this.prisma.party.update({ where: { id }, data: { lastActivityAt: new Date() } });
    return { ok: true };
  }
  async setLock(user: User, id: string, locked: boolean) {
    const party = await this.prisma.party.findUnique({ where: { id }, select: { hostId: true } });
    if (!party) throw new NotFoundException("Party not found.");
    if (party.hostId !== user.id) throw new ForbiddenException("Only the host can lock a party.");
    return this.prisma.party.update({ where: { id }, data: { locked }, include: partyInclude }).then(p => this.view(p));
  }
  async kick(user: User, partyId: string, targetUserId: string) {
    const party = await this.prisma.party.findUnique({ where: { id: partyId }, select: { hostId: true } });
    if (!party) throw new NotFoundException("Party not found.");
    if (!(await this.canControl(partyId, user.id))) throw new ForbiddenException("Only the host or an admin can remove members.");
    if (targetUserId === party.hostId || targetUserId === user.id) throw new BadRequestException("You cannot remove the host or yourself.");
    const removed = await this.prisma.partyMember.deleteMany({ where: { partyId, userId: targetUserId } });
    if (!removed.count) throw new NotFoundException("Party member not found.");
    return { ok: true, members: await this.members(partyId) };
  }
  async ban(user: User, partyId: string, targetUserId: string, reason?: string) {
    const party = await this.prisma.party.findUnique({ where: { id: partyId }, select: { hostId: true } });
    if (!party) throw new NotFoundException("Party not found.");
    if (party.hostId !== user.id) throw new ForbiddenException("Only the host can ban participants.");
    if (targetUserId === party.hostId || targetUserId === user.id) throw new BadRequestException("You cannot ban yourself or the host.");
    if (!(await this.prisma.user.findUnique({ where: { id: targetUserId }, select: { id: true } }))) throw new NotFoundException("User not found.");
    await this.prisma.$transaction([
      this.prisma.partyBan.upsert({ where: { partyId_userId: { partyId, userId: targetUserId } }, create: { partyId, userId: targetUserId, createdBy: user.id, reason: reason?.trim().slice(0, 300) || null }, update: { createdBy: user.id, reason: reason?.trim().slice(0, 300) || null } }),
      this.prisma.partyMember.deleteMany({ where: { partyId, userId: targetUserId } }),
    ]);
    return { ok: true, members: await this.members(partyId) };
  }
  async setMemberRole(user: User, partyId: string, targetUserId: string, role: "ADMIN" | "MEMBER") {
    const party = await this.prisma.party.findUnique({ where: { id: partyId }, select: { hostId: true } });
    if (!party) throw new NotFoundException("Party not found.");
    if (party.hostId !== user.id) throw new ForbiddenException("Only the host can change member roles.");
    if (targetUserId === party.hostId) throw new BadRequestException("The host role cannot be changed.");
    const result = await this.prisma.partyMember.updateMany({ where: { partyId, userId: targetUserId }, data: { role } });
    if (!result.count) throw new NotFoundException("Party member not found.");
    return { ok: true, members: await this.members(partyId) };
  }
  async report(user: User, partyId: string, targetUserId: string, reason: string) {
    if (!(await this.isMember(partyId, user.id))) throw new ForbiddenException("Join the party before reporting a participant.");
    if (targetUserId === user.id || !(await this.isMember(partyId, targetUserId))) throw new BadRequestException("Choose another member of this party to report.");
    const report = await this.prisma.userReport.create({ data: { reporterId: user.id, reportedUserId: targetUserId, partyId, reason: reason.trim().slice(0, 500) } });
    return { ok: true, reportId: report.id };
  }
  async setMedia(user: User, partyId: string, url: string, title: string) {
    const party = await this.prisma.party.findUnique({ where: { id: partyId }, select: { hostId: true } });
    if (!party) throw new NotFoundException("Party not found.");
    if (party.hostId !== user.id && !(await this.canControl(partyId, user.id))) throw new ForbiddenException("Only the host or an admin can select media.");
    await this.prisma.party.update({ where: { id: partyId }, data: { mediaKind: "REMOTE", mediaUrl: this.encryptMediaUrl(url), mediaTitle: title.slice(0, 120) } });
    return { ok: true };
  }
  async setLocalMedia(user: User, partyId: string, title: string) {
    const party = await this.prisma.party.findUnique({ where: { id: partyId }, select: { hostId: true } });
    if (!party) throw new NotFoundException("Party not found.");
    if (party.hostId !== user.id && !(await this.canControl(partyId, user.id))) throw new ForbiddenException("Only the host or an admin can select media.");
    await this.prisma.party.update({ where: { id: partyId }, data: { mediaKind: "LOCAL", mediaUrl: null, mediaTitle: title.slice(0, 120) } });
    return { ok: true };
  }

  private liveFrames = new Map<string, { jpegBase64: string; sequence: number; updatedAt: number; hostId: string }>();
  private frameRate = new Map<string, number>();

  async publishLiveFrame(user: User, partyId: string, jpegBase64: string, sequence: number) {
    const party = await this.prisma.party.findUnique({ where: { id: partyId }, select: { hostId: true } });
    if (!party) throw new NotFoundException("Watch room not found.");
    if (party.hostId !== user.id) throw new ForbiddenException("Only the room host can broadcast gameplay.");
    if (typeof jpegBase64 !== "string" || jpegBase64.length < 16 || jpegBase64.length > 94_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(jpegBase64)) {
      throw new BadRequestException("Gameplay frame is invalid or too large.");
    }
    const bytes = Buffer.from(jpegBase64, "base64");
    if (bytes.length > 70_000 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
      throw new BadRequestException("Only a compressed JPEG gameplay frame up to 70 KB is accepted.");
    }
    if (!Number.isSafeInteger(sequence) || sequence < 0) throw new BadRequestException("Frame sequence is invalid.");
    const now = Date.now();
    const previous = this.frameRate.get(partyId) ?? 0;
    if (now - previous < 110) return { ok: true, skipped: true };
    this.frameRate.set(partyId, now);
    for (const [id, frame] of this.liveFrames) {
      if (now - frame.updatedAt > 30_000) {
        this.liveFrames.delete(id);
        this.frameRate.delete(id);
      }
    }
    this.liveFrames.set(partyId, { jpegBase64, sequence, updatedAt: now, hostId: user.id });
    return { ok: true, sequence };
  }

  async readLiveFrame(user: User, partyId: string, after = -1) {
    if (!(await this.isMember(partyId, user.id))) throw new ForbiddenException("Join this watch room to view its stream.");
    const frame = this.liveFrames.get(partyId);
    if (!frame || Date.now() - frame.updatedAt > 8_000 || frame.sequence <= after) {
      return { sequence: after, jpegBase64: null, updatedAt: null };
    }
    return { sequence: frame.sequence, jpegBase64: frame.jpegBase64, updatedAt: frame.updatedAt };
  }

  async stopLiveFrame(user: User, partyId: string) {
    const party = await this.prisma.party.findUnique({ where: { id: partyId }, select: { hostId: true } });
    if (!party) throw new NotFoundException("Watch room not found.");
    if (party.hostId !== user.id) throw new ForbiddenException("Only the room host can stop the gameplay broadcast.");
    this.liveFrames.delete(partyId);
    this.frameRate.delete(partyId);
    return { ok: true };
  }

  async chatHistory(user: User, partyId: string) {
    if (!(await this.isMember(partyId, user.id))) throw new ForbiddenException("Join this watch room to view its chat.");
    const rows = await this.prisma.chatMessage.findMany({
      where: { partyId }, include: { user: { select: { username: true } } },
      orderBy: { createdAt: "desc" }, take: 50,
    });
    return rows.reverse().map(row => ({
      id: row.id, partyId, userId: row.userId, username: row.user.username,
      message: row.message, createdAt: row.createdAt.toISOString(),
    }));
  }

  async sendChatMessage(user: User, partyId: string, input: string) {
    if (!(await this.isMember(partyId, user.id))) throw new ForbiddenException("Join this watch room before sending chat.");
    const message = typeof input === "string" ? input.trim() : "";
    if (!message || message.length > 500) throw new BadRequestException("Chat messages must contain 1–500 characters.");
    const saved = await this.prisma.chatMessage.create({
      data: { partyId, userId: user.id, message },
      include: { user: { select: { username: true } } },
    });
    return {
      id: saved.id, partyId, userId: saved.userId, username: saved.user.username,
      message: saved.message, createdAt: saved.createdAt.toISOString(),
    };
  }

  async mediaSource(partyId: string) {
    const media = await this.prisma.party.findUnique({ where: { id: partyId }, select: { mediaKind: true, mediaUrl: true, mediaTitle: true } });
    return media ? { ...media, mediaUrl: media.mediaUrl ? this.decryptMediaUrl(media.mediaUrl) : null } : null;
  }
  async isHost(partyId: string, userId: string) {
    const party = await this.prisma.party.findUnique({ where: { id: partyId }, select: { hostId: true } });
    return party?.hostId === userId;
  }
  async isMember(partyId: string, userId: string) {
    const party = await this.prisma.party.findUnique({ where: { id: partyId }, select: { hostId: true } });
    if (party?.hostId === userId) return true;
    return (await this.prisma.partyMember.count({ where: { partyId, userId } })) > 0;
  }
  async members(partyId: string) {
    return this.prisma.partyMember.findMany({ where: { partyId }, include: { user: { select: { id: true, username: true } } }, orderBy: { joinedAt: "asc" } })
      .then(rows => rows.map(m => ({ userId: m.userId, username: m.user.username, role: m.role, joinedAt: m.joinedAt.toISOString() })));
  }
  async canControl(partyId: string, userId: string) {
    const party = await this.prisma.party.findUnique({ where: { id: partyId }, select: { hostId: true } });
    if (party?.hostId === userId) return true;
    return (await this.prisma.partyMember.count({ where: { partyId, userId, role: "ADMIN" } })) > 0;
  }
}
