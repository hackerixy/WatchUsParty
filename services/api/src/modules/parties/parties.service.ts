import { Injectable, ForbiddenException, NotFoundException, BadRequestException, ConflictException } from "@nestjs/common";
import { randomBytes, randomUUID } from "node:crypto";
type Member={userId:string;username:string;role:"HOST"|"ADMIN"|"MEMBER";joinedAt:string};
type Party={id:string;name:string;visibility:"PUBLIC"|"PRIVATE";inviteCode:string;hostId:string;createdAt:string;locked:boolean;members:Member[]};
@Injectable()
export class PartiesService {
  private readonly parties=new Map<string,Party>();
  create(user:{id:string;username:string},input:{name?:string;visibility?:"PUBLIC"|"PRIVATE"}) {
    const name=input.name?.trim();
    if(!name || name.length>60) throw new BadRequestException("Party name is required (max 60 characters).");
    const party:Party={id:randomUUID(),name,visibility:input.visibility==="PUBLIC"?"PUBLIC":"PRIVATE",inviteCode:randomBytes(4).toString("hex").toUpperCase(),hostId:user.id,createdAt:new Date().toISOString(),locked:false,members:[{userId:user.id,username:user.username,role:"HOST",joinedAt:new Date().toISOString()}]};
    this.parties.set(party.id,party); return this.view(party);
  }
  list(){return [...this.parties.values()].filter(p=>p.visibility==="PUBLIC").map(p=>this.view(p));}
  join(user:{id:string;username:string},id:string,code?:string){
    const p=this.parties.get(id) ?? [...this.parties.values()].find(x=>x.inviteCode===id.toUpperCase()); if(!p) throw new NotFoundException("Party not found.");
    if(p.visibility==="PRIVATE" && p.inviteCode!==code?.toUpperCase()) throw new ForbiddenException("A valid invite code is required.");
    if(p.locked && p.hostId!==user.id) throw new ForbiddenException("This party is locked.");
    if(!p.members.some(m=>m.userId===user.id)){if(p.members.length>=4) throw new ConflictException("Party is full (maximum 4 people).");p.members.push({userId:user.id,username:user.username,role:"MEMBER",joinedAt:new Date().toISOString()});}
    return this.view(p);
  }
  leave(user:{id:string},id:string){const p=this.parties.get(id);if(!p)throw new NotFoundException("Party not found.");p.members=p.members.filter(m=>m.userId!==user.id);if(!p.members.length||p.hostId===user.id)this.parties.delete(id);return {ok:true};}
  setLock(user:{id:string},id:string,locked:boolean){const p=this.parties.get(id);if(!p)throw new NotFoundException("Party not found.");if(p.hostId!==user.id)throw new ForbiddenException("Only the host can lock a party.");p.locked=locked;return this.view(p);}
  isMember(partyId:string,userId:string){return this.parties.get(partyId)?.members.some(m=>m.userId===userId)??false;}
  members(partyId:string){return this.parties.get(partyId)?.members??[];}\n  canControl(partyId:string,userId:string){return this.parties.get(partyId)?.members.some(m=>m.userId===userId&&(m.role==="HOST"||m.role==="ADMIN"))??false;}
  private view(p:Party){return {id:p.id,name:p.name,visibility:p.visibility,inviteCode:p.visibility==="PRIVATE"?p.inviteCode:undefined,createdAt:p.createdAt,locked:p.locked,members:p.members};}
}
