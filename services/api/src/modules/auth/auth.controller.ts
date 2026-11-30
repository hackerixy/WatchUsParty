import { Body, Controller, Headers, Post, Get } from "@nestjs/common";
import { AuthService } from "./auth.service";
@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}
  @Get("me") me(@Headers("authorization") h:string) { return { user:this.auth.authenticate(h) }; }\n  @Post("register") register(@Body() body: {username?:string;password?:string;acceptedTerms?:boolean}) { return this.auth.register(body); }
  @Post("login") login(@Body() body: {username?:string;password?:string}) { return this.auth.login(body); }
}
