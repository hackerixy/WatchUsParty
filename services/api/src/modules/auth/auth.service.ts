import { Injectable, UnauthorizedException, ConflictException, BadRequestException } from "@nestjs/common";
import { createHmac, randomBytes, scryptSync, timingSafeEqual, randomUUID } from "node:crypto";

type User = { id: string; username: string; passwordHash: string; createdAt: string };
@Injectable()
export class AuthService {
  private readonly users = new Map<string, User>();
  private readonly secret = process.env.JWT_SECRET ?? "development-only-change-this-secret-before-deploying";\n  constructor() { if (process.env.NODE_ENV === "production" && !process.env.JWT_SECRET) throw new Error("JWT_SECRET must be configured in production."); }
  private hash(password: string, salt: string) { return scryptSync(password, salt, 64).toString("hex"); }
  private token(user: User) {
    const head = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
    const body = Buffer.from(JSON.stringify({ sub: user.id, username: user.username, exp: Math.floor(Date.now()/1000)+60*60*24*7 })).toString("base64url");
    const input = head+"."+body;
    return input+"."+createHmac("sha256", this.secret).update(input).digest("base64url");
  }
  register(input: { username?: string; password?: string; acceptedTerms?: boolean }) {
    const username = input.username?.trim().toLowerCase();
    const password = input.password ?? "";
    if (!username || !/^[a-z0-9_]{3,20}$/.test(username)) throw new BadRequestException("Username must be 3–20 characters: letters, numbers, underscore.");
    if (password.length < 10 || password.length > 128) throw new BadRequestException("Password must be 10–128 characters.");
    if (input.acceptedTerms !== true) throw new BadRequestException("You must accept the Terms and Privacy Policy.");
    if (this.users.has(username)) throw new ConflictException("Username is already taken.");
    const salt = randomBytes(16).toString("hex");
    const user: User = { id: randomUUID(), username, passwordHash: salt+":"+this.hash(password,salt), createdAt: new Date().toISOString() };
    this.users.set(username,user);
    return { accessToken: this.token(user), user: { id:user.id, username:user.username } };
  }
  login(input: { username?: string; password?: string }) {
    const user = this.users.get((input.username ?? "").trim().toLowerCase());
    if (!user || !input.password) throw new UnauthorizedException("Invalid username or password.");
    const [salt, expected] = user.passwordHash.split(":");
    const actual = Buffer.from(this.hash(input.password,salt),"hex");
    const stored = Buffer.from(expected,"hex");
    if (actual.length !== stored.length || !timingSafeEqual(actual,stored)) throw new UnauthorizedException("Invalid username or password.");
    return { accessToken:this.token(user), user:{id:user.id,username:user.username} };
  }
  authenticate(header?: string) {
    try {
      if (!header?.startsWith("Bearer ")) throw new Error();
      const token=header.slice(7), parts=token.split(".");
      if(parts.length!==3) throw new Error();
      const expected=createHmac("sha256",this.secret).update(parts[0]+"."+parts[1]).digest();
      const supplied=Buffer.from(parts[2],"base64url");
      if(expected.length!==supplied.length || !timingSafeEqual(expected,supplied)) throw new Error();
      const payload=JSON.parse(Buffer.from(parts[1],"base64url").toString());
      if(payload.exp < Date.now()/1000) throw new Error();
      return {id:String(payload.sub),username:String(payload.username)};
    } catch { throw new UnauthorizedException("A valid bearer token is required."); }
  }
}
