import { ConnectedSocket, MessageBody, OnGatewayConnection, SubscribeMessage, WebSocketGateway, WebSocketServer } from "@nestjs/websockets";
import { randomUUID } from "node:crypto";
import type { Server, Socket } from "socket.io";
import { AuthService } from "../auth/auth.service";
import { PartiesService } from "../parties/parties.service";

type User={id:string;username:string};
type Playback={partyId:string;revision:number;action:"PLAY"|"PAUSE"|"SEEK"|"SET_RATE";mediaId:string;positionMs:number;playing:boolean;playbackRate:number;serverTimestampMs:number;changedBy:string};
@WebSocketGateway({cors:{origin:process.env.CORS_ORIGIN?.split(",")??["http://localhost:8081"]}})
export class WatchPartyGateway implements OnGatewayConnection {
  @WebSocketServer() server!:Server;
  private readonly states=new Map<string,Playback>();
  constructor(private readonly auth:AuthService,private readonly parties:PartiesService){}
  handleConnection(client:Socket){
    try{
      const raw=client.handshake.auth?.token??client.handshake.headers.authorization;
      const header=typeof raw==="string"&&raw.startsWith("Bearer ")?raw:"Bearer "+String(raw??"");
      (client.data as {user?:User}).user=this.auth.authenticate(header);
    }catch{client.disconnect(true);}
  }
  @SubscribeMessage("party:join")
  join(@ConnectedSocket() client:Socket,@MessageBody() body:{partyId?:string}){
    const user=(client.data as {user?:User}).user;
    const partyId=body?.partyId;
    if(!user||!partyId||!this.parties.isMember(partyId,user.id)){client.emit("server:error",{code:"FORBIDDEN",message:"Join the party through the API before connecting."});return {ok:false};}
    void client.join(partyId);
    client.emit("party:state",{partyId,members:this.parties.members(partyId)});
    const state=this.states.get(partyId);if(state)client.emit("playback:state",state);
    return {ok:true};
  }
  @SubscribeMessage("playback:command")
  playback(@ConnectedSocket() client:Socket,@MessageBody() body:{partyId:string;action:"PLAY"|"PAUSE"|"SEEK"|"SET_RATE";positionMs?:number;playbackRate?:number;mediaId?:string}){
    const user=(client.data as {user?:User}).user;
    if(!user||!body?.partyId||!this.parties.canControl(body.partyId,user.id)){client.emit("server:error",{code:"FORBIDDEN",message:"Only the host or an admin can control playback."});return {ok:false};}
    if(!["PLAY","PAUSE","SEEK","SET_RATE"].includes(body.action)){client.emit("server:error",{code:"INVALID_ACTION",message:"Unsupported playback action."});return {ok:false};}\n    const previous=this.states.get(body.partyId);
    const position=body.positionMs??previous?.positionMs??0;
    const rate=body.playbackRate??previous?.playbackRate??1;
    if(!Number.isFinite(position)||position<0||!Number.isFinite(rate)||rate<0.5||rate>2){client.emit("server:error",{code:"INVALID_PLAYBACK",message:"Invalid position or playback rate."});return {ok:false};}
    const action=body.action;
    const state:Playback={partyId:body.partyId,revision:(previous?.revision??0)+1,action,mediaId:body.mediaId??previous?.mediaId??"",positionMs:position,playing:action==="PLAY"?true:action==="PAUSE"?false:previous?.playing??false,playbackRate:rate,serverTimestampMs:Date.now(),changedBy:user.id};
    this.states.set(body.partyId,state);this.server.to(body.partyId).emit("playback:state",state);return {ok:true,revision:state.revision};
  }
  @SubscribeMessage("chat:send")
  chat(@ConnectedSocket() client:Socket,@MessageBody() body:{partyId:string;message:string;clientMessageId?:string}){
    const user=(client.data as {user?:User}).user;
    if(!user||!body?.partyId||!this.parties.isMember(body.partyId,user.id)){client.emit("server:error",{code:"FORBIDDEN",message:"You are not a member of this party."});return {ok:false};}
    const message=typeof body.message==="string"?body.message.trim():"";
    if(!message||message.length>500){client.emit("server:error",{code:"INVALID_MESSAGE",message:"Chat messages must contain 1–500 characters."});return {ok:false};}
    const event={id:randomUUID(),partyId:body.partyId,userId:user.id,username:user.username,message,createdAt:new Date().toISOString()};
    this.server.to(body.partyId).emit("chat:message",event);return {ok:true,id:event.id};
  }
}
