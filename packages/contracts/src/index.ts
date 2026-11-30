export type PartyRole = "HOST" | "ADMIN" | "MEMBER";
export type PartyVisibility = "PUBLIC" | "PRIVATE";
export type PlaybackAction = "PLAY" | "PAUSE" | "SEEK" | "SET_RATE";

export interface PlaybackState {
  partyId: string;
  revision: number;
  action: PlaybackAction;
  mediaId: string;
  positionMs: number;
  playing: boolean;
  playbackRate: number;
  serverTimestampMs: number;
  changedBy: string;
}

export interface PartyMember {
  userId: string;
  username: string;
  role: PartyRole;
  joinedAt: string;
}

export interface ClientToServerEvents {
  "party:join": { partyId: string; inviteCode?: string };
  "playback:command": {
    partyId: string;
    action: PlaybackAction;
    positionMs?: number;
    playbackRate?: number;
    mediaId?: string;
    clientSentAtMs: number;
  };
  "chat:send": { partyId: string; message: string; clientMessageId: string };
}

export interface ServerToClientEvents {
  "party:state": { partyId: string; members: PartyMember[] };
  "playback:state": PlaybackState;
  "chat:message": {
    id: string;
    partyId: string;
    userId: string;
    username: string;
    message: string;
    createdAt: string;
  };
  "server:error": { code: string; message: string };
}
