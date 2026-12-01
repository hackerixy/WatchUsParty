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

export class BlockUserDto {
  @IsString() @Length(1, 64) blockedUserId!: string;
}
export class ReportUserDto {
  @IsString() @Length(1, 64) reportedUserId!: string;
  @IsString() @Length(5, 500) reason!: string;
}
export class ModerateMemberDto {
  @IsString() @Length(1, 64) userId!: string;
}
export class BanMemberDto extends ModerateMemberDto {
  @IsOptional() @IsString() @Length(0, 300) reason?: string;
}
export class SetMemberRoleDto extends ModerateMemberDto {
  @IsIn(["ADMIN", "MEMBER"]) role!: "ADMIN" | "MEMBER";
}

export class GuestSessionDto {
  @IsString() @Matches(/^[a-zA-Z0-9_]{3,20}$/) username!: string;
  @IsString() @Length(24, 128) guestKey!: string;
}
