import { IsBoolean, IsIn, IsOptional, IsString, Length, Matches } from "class-validator";

export class RegisterDto {
  @IsString() @Matches(/^[a-zA-Z0-9_]{3,20}$/) username!: string;
  @IsString() @Length(10, 128) password!: string;
  @IsBoolean() acceptedTerms!: boolean;
}
export class LoginDto {
  @IsString() @Length(3, 20) username!: string;
  @IsString() @Length(1, 128) password!: string;
}
export class CreatePartyDto {
  @IsString() @Length(1, 60) name!: string;
  @IsOptional() @IsIn(["PUBLIC", "PRIVATE"]) visibility?: "PUBLIC" | "PRIVATE";
}
export class JoinPartyDto {
  @IsOptional() @IsString() @Length(8, 16) inviteCode?: string;
}
export class LockPartyDto {
  @IsBoolean() locked!: boolean;
}
