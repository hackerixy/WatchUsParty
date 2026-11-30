import { Body, Controller, Get, Headers, Param, Post, Delete } from "@nestjs/common";
import { AuthService } from "../auth/auth.service";
import { PartiesService } from "./parties.service";
@Controller("parties")
export class PartiesController {
  constructor(private readonly auth:AuthService,private readonly parties:PartiesService){}
  @Get("public") list(){return this.parties.list();}
  @Post() create(@Headers("authorization") h:string,@Body() b:{name?:string;visibility?:"PUBLIC"|"PRIVATE"}){return this.parties.create(this.auth.authenticate(h),b);}
  @Post(":id/join") join(@Headers("authorization") h:string,@Param("id") id:string,@Body() b:{inviteCode?:string}){return this.parties.join(this.auth.authenticate(h),id,b.inviteCode);}
  @Delete(":id/leave") leave(@Headers("authorization") h:string,@Param("id") id:string){return this.parties.leave(this.auth.authenticate(h),id);}
  @Post(":id/lock") lock(@Headers("authorization") h:string,@Param("id") id:string,@Body() b:{locked?:boolean}){return this.parties.setLock(this.auth.authenticate(h),id,b.locked===true);}
}
