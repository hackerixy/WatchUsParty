import { Body, Controller, Headers, Post, Get, Delete, Param } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { AuthService } from "./auth.service";
import { BlockUserDto, GuestSessionDto, LoginDto, RegisterDto } from "../../common/dto/request.dto";

@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}
  @Get("me") async me(@Headers("authorization") header: string) { return { user: await this.auth.authenticate(header) }; }
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post("guest") guest(@Body() body: GuestSessionDto) { return this.auth.createGuest(body); }
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post("register") register(@Body() body: RegisterDto) { return this.auth.register(body); }
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post("login") login(@Body() body: LoginDto) { return this.auth.login(body); }
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post("blocks") blockUser(@Headers("authorization") header: string, @Body() body: BlockUserDto) { return this.auth.blockUser(header, body.blockedUserId); }
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Delete("blocks/:userId") unblockUser(@Headers("authorization") header: string, @Param("userId") userId: string) { return this.auth.unblockUser(header, userId); }
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Delete("account") deleteAccount(@Headers("authorization") header: string) { return this.auth.deleteAccount(header); }
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post("logout") logout(@Headers("authorization") header: string) { return this.auth.logout(header); }
}
