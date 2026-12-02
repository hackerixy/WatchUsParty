import { Body, Controller, Get, Headers, Param, Post, Delete } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { AuthService } from "../auth/auth.service";
import { PartiesService } from "./parties.service";
import { CreatePartyDto, JoinPartyDto, LockPartyDto, ReportUserDto } from "../../common/dto/request.dto";

@Controller("parties")
export class PartiesController {
  constructor(private readonly auth: AuthService, private readonly parties: PartiesService) {}
  @Get("public") list() { return this.parties.list(); }
  @Get("mine") async listMine(@Headers("authorization") header: string) {
    return this.parties.listMine(await this.auth.authenticate(header));
  }
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post() async create(@Headers("authorization") header: string, @Body() body: CreatePartyDto) {
    return this.parties.create(await this.auth.authenticate(header), body);
  }
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post(":id/join") async join(@Headers("authorization") header: string, @Param("id") id: string, @Body() body: JoinPartyDto) {
    return this.parties.join(await this.auth.authenticate(header), id, body.inviteCode);
  }
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post(":id/report") async report(@Headers("authorization") header: string, @Param("id") id: string, @Body() body: ReportUserDto) {
    return this.parties.report(await this.auth.authenticate(header), id, body.reportedUserId, body.reason);
  }
  @Delete(":id/leave") async leave(@Headers("authorization") header: string, @Param("id") id: string) {
    return this.parties.leave(await this.auth.authenticate(header), id);
  }
  @Post(":id/lock") async lock(@Headers("authorization") header: string, @Param("id") id: string, @Body() body: LockPartyDto) {
    return this.parties.setLock(await this.auth.authenticate(header), id, body.locked);
  }
}
