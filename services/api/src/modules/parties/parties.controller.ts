import { Body, Controller, Get, Headers, Param, Post, Delete } from "@nestjs/common";
import { AuthService } from "../auth/auth.service";
import { PartiesService } from "./parties.service";

@Controller("parties")
export class PartiesController {
  constructor(private readonly auth: AuthService, private readonly parties: PartiesService) {}
  @Get("public") list() { return this.parties.list(); }
  @Post() async create(@Headers("authorization") header: string, @Body() body: { name?: string; visibility?: "PUBLIC" | "PRIVATE" }) {
    return this.parties.create(await this.auth.authenticate(header), body);
  }
  @Post(":id/join") async join(@Headers("authorization") header: string, @Param("id") id: string, @Body() body: { inviteCode?: string }) {
    return this.parties.join(await this.auth.authenticate(header), id, body.inviteCode);
  }
  @Delete(":id/leave") async leave(@Headers("authorization") header: string, @Param("id") id: string) {
    return this.parties.leave(await this.auth.authenticate(header), id);
  }
  @Post(":id/lock") async lock(@Headers("authorization") header: string, @Param("id") id: string, @Body() body: { locked?: boolean }) {
    return this.parties.setLock(await this.auth.authenticate(header), id, body.locked === true);
  }
}
