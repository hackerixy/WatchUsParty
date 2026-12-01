import { Injectable, UnauthorizedException, ConflictException, BadRequestException } from "@nestjs/common";
import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { PrismaService } from "../../database/prisma.service";

type AuthUser = { id: string; username: string };
@Injectable()
export class AuthService {
  private readonly secret = process.env.JWT_SECRET ?? "development-only-change-this-secret-before-deploying";
  constructor(private readonly prisma: PrismaService) {
    if (process.env.NODE_ENV === "production" && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)) {
      throw new Error("A JWT_SECRET of at least 32 characters must be configured in production.");
    }
  }
  private hash(password: string, salt: string) {
    return scryptSync(password, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }).toString("hex");
  }
  private async issue(user: AuthUser) {
    const id = randomUUID();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await this.prisma.session.create({ data: { id, userId: user.id, expiresAt } });
    const head = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
    const body = Buffer.from(JSON.stringify({ sub: user.id, username: user.username, jti: id, exp: Math.floor(expiresAt.getTime() / 1000) })).toString("base64url");
    const input = head + "." + body;
    const token = input + "." + createHmac("sha256", this.secret).update(input).digest("base64url");
    return { accessToken: token, user };
  }
  async register(input: { username?: string; password?: string; acceptedTerms?: boolean }) {
    const username = input.username?.trim().toLowerCase();
    const password = input.password ?? "";
    if (!username || !/^[a-z0-9_]{3,20}$/.test(username)) throw new BadRequestException("Username must be 3–20 characters: letters, numbers, underscore.");
    if (password.length < 10 || password.length > 128) throw new BadRequestException("Password must be 10–128 characters.");
    if (input.acceptedTerms !== true) throw new BadRequestException("You must accept the Terms and Privacy Policy.");
    const salt = randomBytes(16).toString("hex");
    try {
      const created = await this.prisma.user.create({
        data: { username, passwordHash: salt + ":" + this.hash(password, salt), acceptedTermsAt: new Date() },
        select: { id: true, username: true },
      });
      return this.issue(created);
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
        throw new ConflictException("Username is already taken.");
      }
      throw error;
    }
  }
  async login(input: { username?: string; password?: string }) {
    const user = await this.prisma.user.findUnique({ where: { username: (input.username ?? "").trim().toLowerCase() } });
    if (!user || !input.password) throw new UnauthorizedException("Invalid username or password.");
    const [salt, expected] = user.passwordHash.split(":");
    const actual = Buffer.from(this.hash(input.password, salt), "hex");
    const stored = Buffer.from(expected, "hex");
    if (actual.length !== stored.length || !timingSafeEqual(actual, stored)) throw new UnauthorizedException("Invalid username or password.");
    return this.issue({ id: user.id, username: user.username });
  }
  async createGuest(input: { username?: string; guestKey?: string }) {
    const username = input.username?.trim().toLowerCase();
    const guestKey = input.guestKey?.trim();
    if (!username || !/^[a-z0-9_]{3,20}$/.test(username)) {
      throw new BadRequestException("Choose a username with 3–20 letters, numbers or underscores.");
    }
    if (!guestKey || guestKey.length < 24 || guestKey.length > 128) {
      throw new BadRequestException("A valid temporary session key is required.");
    }
    const now = new Date();
    const leaseExpiredAt = new Date(now.getTime() - 2 * 60 * 1000);

    // Expired guests are temporary: remove them and their stale room memberships.
    await this.prisma.user.deleteMany({
      where: { isGuest: true, guestLastSeenAt: { lt: leaseExpiredAt } },
    });

    const existingKey = await this.prisma.user.findUnique({ where: { guestKey }, select: { id: true, username: true } });
    if (existingKey) {
      if (existingKey.username !== username) throw new ConflictException("This temporary session is already using another username.");
      await this.prisma.user.update({ where: { id: existingKey.id }, data: { guestLastSeenAt: now } });
      return this.issue(existingKey);
    }

    try {
      const user = await this.prisma.user.create({
        data: {
          username,
          passwordHash: "GUEST:" + randomBytes(32).toString("hex"),
          acceptedTermsAt: now,
          isGuest: true,
          guestKey,
          guestLastSeenAt: now,
        },
        select: { id: true, username: true },
      });
      return this.issue(user);
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
        throw new ConflictException("That username is currently in use. Try another one.");
      }
      throw error;
    }
  }
  async authenticate(header?: string): Promise<AuthUser> {
    try {
      if (!header?.startsWith("Bearer ")) throw new Error();
      const parts = header.slice(7).split(".");
      if (parts.length !== 3) throw new Error();
      const expected = createHmac("sha256", this.secret).update(parts[0] + "." + parts[1]).digest();
      const supplied = Buffer.from(parts[2], "base64url");
      if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) throw new Error();
      const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString()) as { sub: string; username: string; jti: string; exp: number };
      if (!payload.sub || !payload.jti || payload.exp < Date.now() / 1000) throw new Error();
      const session = await this.prisma.session.findUnique({ where: { id: payload.jti }, include: { user: { select: { id: true, username: true, isGuest: true, guestLastSeenAt: true } } } });
      if (!session || session.revokedAt || session.expiresAt.getTime() <= Date.now() || session.userId !== payload.sub) throw new Error();
      if (session.user.isGuest) {
        const lastSeen = session.user.guestLastSeenAt?.getTime() ?? 0;
        if (Date.now() - lastSeen > 2 * 60 * 1000) throw new Error();
        if (Date.now() - lastSeen > 30_000) {
          await this.prisma.user.update({ where: { id: session.user.id }, data: { guestLastSeenAt: new Date() } });
        }
      }
      return { id: session.user.id, username: session.user.username };
    } catch {
      throw new UnauthorizedException("A valid active bearer token is required.");
    }
  }
  async blockUser(header: string, blockedUserId: string) {
    const user = await this.authenticate(header);
    if (blockedUserId === user.id) throw new BadRequestException("You cannot block yourself.");
    if (!(await this.prisma.user.findUnique({ where: { id: blockedUserId }, select: { id: true } }))) throw new BadRequestException("User not found.");
    await this.prisma.userBlock.upsert({ where: { blockerId_blockedId: { blockerId: user.id, blockedId: blockedUserId } }, create: { blockerId: user.id, blockedId: blockedUserId }, update: {} });
    return { ok: true };
  }
  async unblockUser(header: string, blockedUserId: string) {
    const user = await this.authenticate(header);
    await this.prisma.userBlock.deleteMany({ where: { blockerId: user.id, blockedId: blockedUserId } });
    return { ok: true };
  }
  async deleteAccount(header?: string) {
    const user = await this.authenticate(header);
    await this.prisma.user.delete({ where: { id: user.id } });
    return { ok: true };
  }
  async logout(header?: string) {
    const user = await this.authenticate(header);
    const token = header!.slice(7);
    const payload = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()) as { jti: string };
    await this.prisma.session.updateMany({ where: { id: payload.jti, userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } });
    await this.prisma.user.deleteMany({ where: { id: user.id, isGuest: true } });
    return { ok: true };
  }
}
