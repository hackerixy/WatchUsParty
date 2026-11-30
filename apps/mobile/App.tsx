import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Linking, Pressable, SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, TextInput, View, Share } from "react-native";
import * as SecureStore from "expo-secure-store";
import * as DocumentPicker from "expo-document-picker";
import { io } from "socket.io-client";
import type { Socket } from "socket.io-client";
import { VideoView, useVideoPlayer } from "expo-video";
import type { AudioTrack, SubtitleTrack } from "expo-video";

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? "";
type User={id:string;username:string};
type Member={userId:string;username:string;role:string};
type Party={id:string;name:string;visibility:"PUBLIC"|"PRIVATE";inviteCode?:string;locked:boolean;members:Member[]};
type ChatMessage={id:string;username:string;message:string;createdAt:string};
type PartyReaction={userId:string;username:string;emoji:string;createdAt:string};
type PlaylistChannel={title:string;url:string};
type PlaybackState={action:"PLAY"|"PAUSE"|"SEEK"|"SET_RATE";positionMs:number;playing:boolean;playbackRate:number;revision:number;serverTimestampMs:number};

export default function App(){
  const [token,setToken]=useState<string|null>(null),[user,setUser]=useState<User|null>(null);
  const [mode,setMode]=useState<"login"|"register">("login"),[username,setUsername]=useState(""),[password,setPassword]=useState("");
  const [accepted,setAccepted]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const [parties,setParties]=useState<Party[]>([]),[partyName,setPartyName]=useState("Movie night"),[visibility,setVisibility]=useState<"PUBLIC"|"PRIVATE">("PRIVATE");
  const [invite,setInvite]=useState(""),[activeParty,setActiveParty]=useState<Party|null>(null);
  const [pendingLink,setPendingLink]=useState<string|null>(null);
  async function request(path:string,method="GET",body?:unknown,auth=token){
    if(!API_URL)throw new Error("App is not configured: EXPO_PUBLIC_API_URL is missing.");
    const response=await fetch(API_URL+path,{method,headers:{"Content-Type":"application/json",...(auth?{Authorization:"Bearer "+auth}:{})},...(body?{body:JSON.stringify(body)}:{})});
    const data=await response.json().catch(()=>({message:"Unexpected server response"}));
    if(!response.ok)throw new Error(data.message??"Request failed");return data;
  }
  useEffect(()=>{(async()=>{const saved=await SecureStore.getItemAsync("watchusparty.token");if(saved)setToken(saved);})();},[]);
  useEffect(()=>{if(token){(async()=>{try{const me=await request("/auth/me","GET",undefined,token);setUser(me.user);await refresh();}catch(e){setError(e instanceof Error?e.message:"Session expired");}})();}},[token]);
  async function refresh(){try{setParties(await request("/parties/public"));}catch(e){setError(e instanceof Error?e.message:"Unable to load parties");}}
  async function authenticate(){
    setBusy(true);setError("");
    try{const result=await request("/auth/"+mode,"POST",{username,password,...(mode==="register"?{acceptedTerms:accepted}:{})},null);await SecureStore.setItemAsync("watchusparty.token",result.accessToken);setToken(result.accessToken);setUser(result.user);setPassword("");}
    catch(e){setError(e instanceof Error?e.message:"Authentication failed");}finally{setBusy(false);}
  }
  async function shareParty(p:Party){const link=`watchusparty://party/${p.id}${p.inviteCode?`?inviteCode=${encodeURIComponent(p.inviteCode)}`:""}`;await Share.share({message:`Join my WatchUsParty room "${p.name}": ${link}`});}
  async function createParty(){
    try{const p=await request("/parties","POST",{name:partyName,visibility});setActiveParty(p);if(p.visibility==="PRIVATE")Alert.alert("Party created","Invite code: "+p.inviteCode,[{text:"Share invite",onPress:()=>{void shareParty(p);}},{text:"Later",style:"cancel"}]);refresh();}
    catch(e){setError(e instanceof Error?e.message:"Could not create party");}
  }
  async function joinParty(id:string,code?:string){
    try{const p=await request("/parties/"+id+"/join","POST",{inviteCode:code});setActiveParty(p);setInvite("");}
    catch(e){setError(e instanceof Error?e.message:"Could not join party");}
  }
  useEffect(()=>{const accept=(url:string|null)=>{if(url&&url.startsWith("watchusparty://party/"))setPendingLink(url);};void Linking.getInitialURL().then(accept);const sub=Linking.addEventListener("url",event=>accept(event.url));return()=>sub.remove();},[]);
  useEffect(()=>{if(!token||!pendingLink)return;try{const parsed=new URL(pendingLink);const id=parsed.pathname.replace(/^\/+/, "");const code=parsed.searchParams.get("inviteCode")??undefined;if(id)void joinParty(id,code);}catch{}setPendingLink(null);},[token,pendingLink]);
  async function leaveParty(partyId:string){
    try{await request("/parties/"+partyId+"/leave","DELETE");}catch(e){setError(e instanceof Error?e.message:"Could not leave party");}
    setActiveParty(null);refresh();
  }
  async function logout(){try{await request("/auth/logout","POST");}catch{}if(activeParty)await leaveParty(activeParty.id);await SecureStore.deleteItemAsync("watchusparty.token");setToken(null);setUser(null);setParties([]);}
  function deleteAccount(){Alert.alert("Delete account","This permanently deletes your account, hosted parties, memberships and chat history.",[{text:"Cancel",style:"cancel"},{text:"Delete account",style:"destructive",onPress:async()=>{try{await request("/auth/account","DELETE");}catch(e){setError(e instanceof Error?e.message:"Account deletion failed");return;}await SecureStore.deleteItemAsync("watchusparty.token");setToken(null);setUser(null);setParties([]);}}]);}
  return <SafeAreaView style={s.safe}><StatusBar barStyle="light-content"/><ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
    <Text style={s.brand}>WATCHUS<Text style={s.brandAccent}>PARTY</Text></Text>
    {!token?<View style={s.panel}>
      <Text style={s.eyebrow}>WATCH TOGETHER</Text><Text style={s.title}>{mode==="login"?"Welcome back.":"Create your account."}</Text>
      <Text style={s.sub}>A private room for the people you want to watch with.</Text>
      <TextInput value={username} onChangeText={setUsername} placeholder="Username" placeholderTextColor="#74798D" autoCapitalize="none" style={s.input}/>
      <TextInput value={password} onChangeText={setPassword} placeholder="Password (10+ characters)" placeholderTextColor="#74798D" secureTextEntry style={s.input}/>
      {mode==="register"&&<Pressable onPress={()=>setAccepted(!accepted)} style={s.checkRow}><View style={[s.checkbox,accepted&&s.checked]}><Text style={s.checkText}>{accepted?"✓":""}</Text></View><Text style={s.checkLabel}>I agree to the <Text style={s.link} onPress={()=>Linking.openURL("https://github.com/hackerixy/WatchUsParty/blob/main/docs/TERMS.md")}>Terms of Service</Text> and <Text style={s.link} onPress={()=>Linking.openURL("https://github.com/hackerixy/WatchUsParty/blob/main/docs/PRIVACY.md")}>Privacy Policy</Text>.</Text></Pressable>}
      {!!error&&<Text style={s.error}>{error}</Text>}
      <Pressable disabled={busy||(mode==="register"&&!accepted)} onPress={authenticate} style={[s.button,(busy||(mode==="register"&&!accepted))&&s.disabled]}>{busy?<ActivityIndicator color="#fff"/>:<Text style={s.buttonText}>{mode==="login"?"Sign in":"Create account"}</Text>}</Pressable>
      <Pressable onPress={()=>{setMode(mode==="login"?"register":"login");setError("");}}><Text style={s.switch}>{mode==="login"?"New here? Create an account":"Already have an account? Sign in"}</Text></Pressable>
    </View>:activeParty?<PartyRoom party={activeParty} token={token} userId={user?.id??""} onLeave={()=>leaveParty(activeParty.id)} onShare={()=>shareParty(activeParty)}/>:<View>
      <View style={s.row}><View><Text style={s.eyebrow}>YOUR SPACE</Text><Text style={s.title}>Hey{user?.username?" @"+user.username:""}.</Text></View><View style={s.row}><Pressable onPress={deleteAccount}><Text style={s.error}>Delete account</Text></Pressable><Pressable onPress={logout}><Text style={s.switch}>Sign out</Text></Pressable></View></View>
      <View style={s.panel}><Text style={s.section}>Create a party</Text><TextInput value={partyName} onChangeText={setPartyName} placeholder="Party name" placeholderTextColor="#74798D" style={s.input}/>
        <View style={s.row}><Pressable onPress={()=>setVisibility("PRIVATE")} style={[s.choice,visibility==="PRIVATE"&&s.choiceOn]}><Text style={s.choiceText}>Private</Text></Pressable><Pressable onPress={()=>setVisibility("PUBLIC")} style={[s.choice,visibility==="PUBLIC"&&s.choiceOn]}><Text style={s.choiceText}>Public</Text></Pressable></View>
        <Pressable onPress={createParty} style={s.button}><Text style={s.buttonText}>Create party</Text></Pressable>
      </View>
      <View style={s.panel}><Text style={s.section}>Join a party</Text><TextInput value={invite} onChangeText={setInvite} placeholder="Party ID or private invite code" placeholderTextColor="#74798D" autoCapitalize="characters" style={s.input}/><Text style={s.note}>Paste the party ID or the invite code shared by the host.</Text><Pressable onPress={()=>joinParty(invite,invite)} style={s.button}><Text style={s.buttonText}>Join party</Text></Pressable></View>
      <View style={s.row}><Text style={s.section}>Public parties</Text><Pressable onPress={refresh}><Text style={s.switch}>Refresh</Text></Pressable></View>
      {parties.map(p=><View key={p.id} style={s.party}><View style={{flex:1}}><Text style={s.partyTitle}>{p.name}</Text><Text style={s.note}>{p.members.length}/4 members · {p.locked?"Locked":"Open"}</Text></View><Pressable onPress={()=>joinParty(p.id)}><Text style={s.switch}>Join →</Text></Pressable></View>)}
      {!parties.length&&<Text style={s.note}>No public parties yet.</Text>}
    </View>}
    {!!error&&token&&<Text style={s.error}>{error}</Text>}
    <Text style={s.footer}>Private by design. Watch responsibly.</Text>
  </ScrollView></SafeAreaView>;
}

function PartyRoom({party,token,userId,onLeave,onShare}:{party:Party;token:string;userId:string;onLeave:()=>void;onShare:()=>void}){
  const socketRef=useRef<Socket|null>(null);
  const clockOffsetMs=useRef(0);
  const playbackRef=useRef<PlaybackState|null>(null);
  const player=useVideoPlayer(null);
  const [mediaUrl,setMediaUrl]=useState("");
  const [mediaTitle,setMediaTitle]=useState("");
  const [playerError,setPlayerError]=useState("");
  const [playerStatus,setPlayerStatus]=useState("idle");
  const [socketConnected,setSocketConnected]=useState(false);
  const [audioTracks,setAudioTracks]=useState<AudioTrack[]>([]);
  const [subtitleTracks,setSubtitleTracks]=useState<SubtitleTrack[]>([]);
  const [currentTime,setCurrentTime]=useState(0);
  const [localFileRequired,setLocalFileRequired]=useState(false);
  const [playlistUrl,setPlaylistUrl]=useState("");
  const [playlistChannels,setPlaylistChannels]=useState<PlaylistChannel[]>([]);
  const [playlistLoading,setPlaylistLoading]=useState(false);
  const [members,setMembers]=useState<Member[]>(party.members);
  const [locked,setLocked]=useState(party.locked);
  const [messages,setMessages]=useState<ChatMessage[]>([]);
  const [reactions,setReactions]=useState<PartyReaction[]>([]);
  const [draft,setDraft]=useState("");
  const [playback,setPlayback]=useState<PlaybackState|null>(null);
  const [error,setError]=useState("");
  useEffect(()=>{player.timeUpdateEventInterval=1;const timeSub=player.addListener("timeUpdate",event=>setCurrentTime(event.currentTime));const trackSub=player.addListener("sourceLoad",event=>{setAudioTracks(event.availableAudioTracks);setSubtitleTracks(event.availableSubtitleTracks);});const statusSub=player.addListener("statusChange",event=>{setPlayerStatus(event.status);if(event.error)setPlayerError(event.error.message);});return()=>{timeSub.remove();trackSub.remove();statusSub.remove();};},[player]);
  useEffect(()=>{
    if(!API_URL){setError("Set EXPO_PUBLIC_API_URL to your deployed HTTPS API.");return;}
    const socket=io(API_URL,{transports:["websocket"],auth:{token}});
    socketRef.current=socket;
    const syncClock=()=>{const sentAt=Date.now();socket.emit("clock:ping",{clientTimeMs:sentAt},(reply:{serverTimeMs:number})=>{if(Number.isFinite(reply?.serverTimeMs)){const receivedAt=Date.now();clockOffsetMs.current=((sentAt+receivedAt)/2)-reply.serverTimeMs;}});};
    socket.on("connect",()=>{setSocketConnected(true);socket.emit("party:join",{partyId:party.id});syncClock();});
    socket.on("disconnect",()=>setSocketConnected(false));
    const clockTimer=setInterval(syncClock,15000);
    socket.on("party:state",(state:{members:Member[]})=>setMembers(state.members));
    socket.on("party:removed",(event:{message:string})=>{setError(event.message);onLeave();});
    socket.on("party:reaction",(reaction:PartyReaction)=>setReactions(current=>[...current.slice(-7),reaction]));
    socket.on("chat:history",(history:ChatMessage[])=>setMessages(history.slice(-50)));
    socket.on("chat:message",(message:ChatMessage)=>setMessages(current=>[...current.slice(-49),message]));
    socket.on("media:local",(source:{title:string})=>{setMediaTitle(source.title);setMediaUrl("");setLocalFileRequired(true);setPlayerError("");});
    socket.on("media:source",(source:{url:string;title:string})=>{setLocalFileRequired(false);setMediaUrl(source.url);setMediaTitle(source.title);setPlayerError("");void player.replaceAsync(source.url).then(()=>{const state=playbackRef.current;if(state){const target=(state.positionMs+(state.playing?Math.max(0,Date.now()-clockOffsetMs.current-state.serverTimestampMs)*state.playbackRate:0))/1000;player.currentTime=target;player.playbackRate=state.playbackRate;if(state.playing)player.play();else player.pause();}}).catch(()=>setPlayerError("This media URL could not be opened by the device player."));});
    socket.on("playback:state",(state:PlaybackState)=>{playbackRef.current=state;setPlayback(state);const target=(state.positionMs+(state.playing?Math.max(0,Date.now()-clockOffsetMs.current-state.serverTimestampMs)*state.playbackRate:0))/1000;try{if(Math.abs(player.currentTime-target)>0.65)player.currentTime=target;player.playbackRate=state.playbackRate;if(state.playing)player.play();else player.pause();}catch{}});
    socket.on("server:error",(event:{message:string})=>setError(event.message));
    socket.on("connect_error",()=>{setSocketConnected(false);setError("Could not connect to the party server.");});
    return ()=>{clearInterval(clockTimer);socket.disconnect();socketRef.current=null;};
  },[party.id,token,player]);
  useEffect(()=>{if(!playback)return;const timer=setInterval(()=>{const elapsed=playback.playing?Math.max(0,Date.now()-clockOffsetMs.current-playback.serverTimestampMs)/1000:0;const target=playback.positionMs/1000+elapsed*playback.playbackRate;const drift=target-player.currentTime;try{if(Math.abs(drift)>1.25)player.currentTime=target;else if(playback.playing)player.playbackRate=Math.max(0.5,Math.min(2,playback.playbackRate+drift*0.025));else player.playbackRate=playback.playbackRate;}catch{}},2000);return()=>clearInterval(timer);},[playback,player]);
  async function toggleLock(){try{const response=await fetch(API_URL+"/parties/"+party.id+"/lock",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({locked:!locked})});if(!response.ok)throw new Error("Could not update room lock.");setLocked(!locked);}catch(e){setError(e instanceof Error?e.message:"Could not update room lock.");}}
  function kickMember(targetId:string){socketRef.current?.emit("member:kick",{partyId:party.id,userId:targetId});}
  function banMember(targetId:string){Alert.alert("Ban participant","They will be removed and cannot rejoin this party.",[{text:"Cancel",style:"cancel"},{text:"Ban",style:"destructive",onPress:()=>socketRef.current?.emit("member:ban",{partyId:party.id,userId:targetId,reason:"Removed by host"})}]);}
  function changeRole(targetId:string,role:"ADMIN"|"MEMBER"){socketRef.current?.emit("member:role",{partyId:party.id,userId:targetId,role});}
  async function reportMember(targetId:string){try{const response=await fetch(API_URL+"/parties/"+party.id+"/report",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({reportedUserId:targetId,reason:"Reported by a party participant."})});if(!response.ok)throw new Error("Could not submit report.");Alert.alert("Report submitted","Thank you. The report has been recorded.");}catch(e){setError(e instanceof Error?e.message:"Could not submit report.");}}
  async function blockMember(targetId:string){try{const response=await fetch(API_URL+"/auth/blocks",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({blockedUserId:targetId})});if(!response.ok)throw new Error("Could not block participant.");Alert.alert("Participant blocked","You and this user will not be able to join the same new party.");}catch(e){setError(e instanceof Error?e.message:"Could not block participant.");}}
  function react(emoji:string){socketRef.current?.emit("reaction:send",{partyId:party.id,emoji});}
  function send(){const message=draft.trim();if(!message)return;socketRef.current?.emit("chat:send",{partyId:party.id,message});setDraft("");}
  async function loadM3uPlaylist(){setPlaylistLoading(true);setPlayerError("");try{const value=playlistUrl.trim();const parsed=new URL(value);if(parsed.protocol!=="https:"||["localhost","127.0.0.1","::1"].includes(parsed.hostname.toLowerCase()))throw new Error("Use a public HTTPS playlist URL.");const response=await fetch(parsed.toString());if(!response.ok)throw new Error("Playlist request failed ("+response.status+").");const text=await response.text();if(text.length>5*1024*1024)throw new Error("Playlist is larger than 5 MB.");const lines=text.split(/\r?\n/);const channels:PlaylistChannel[]=[];let title="";for(const raw of lines){const line=raw.trim();if(line.startsWith("#EXTINF")){const comma=line.lastIndexOf(",");title=comma>=0?line.slice(comma+1).trim():"Channel";continue;}if(!line||line.startsWith("#"))continue;try{const stream=new URL(line);const sensitive=[...stream.searchParams.keys()].some(key=>/^(token|auth|key|password|username|api_key|secret)$/i.test(key));if(stream.protocol==="https:"&&!stream.username&&!stream.password&&!sensitive)channels.push({title:title||stream.hostname,url:stream.toString()});}catch{}title="";if(channels.length>=300)break;}if(!channels.length)throw new Error("No shareable public HTTPS channels were found. Credential-bearing URLs are skipped.");setPlaylistChannels(channels);}catch(e){setPlayerError(e instanceof Error?e.message:"Could not load the M3U playlist.");}finally{setPlaylistLoading(false);}}
  function selectChannel(channel:PlaylistChannel){setMediaTitle(channel.title);setMediaUrl(channel.url);setLocalFileRequired(false);socketRef.current?.emit("media:select",{partyId:party.id,url:channel.url,title:channel.title});}
  async function pickLocalVideo(){try{const result=await DocumentPicker.getDocumentAsync({type:"video/*",copyToCacheDirectory:true});if(result.canceled)return;const asset=result.assets[0];await player.replaceAsync(asset.uri);setMediaTitle(asset.name);setLocalFileRequired(false);setPlayerError("");const state=playbackRef.current;if(state){const target=(state.positionMs+(state.playing?Math.max(0,Date.now()-clockOffsetMs.current-state.serverTimestampMs)*state.playbackRate:0))/1000;player.currentTime=target;player.playbackRate=state.playbackRate;if(state.playing)player.play();else player.pause();}if(members.some(m=>m.userId===userId&&(m.role==="HOST"||m.role==="ADMIN")))socketRef.current?.emit("media:select-local",{partyId:party.id,title:asset.name});}catch(e){setPlayerError(e instanceof Error?e.message:"Could not open the selected video.");}}
  function loadMedia(){const value=mediaUrl.trim();if(!/^https:\/\//i.test(value)){setPlayerError("Enter a public HTTPS MP4 or HLS (.m3u8) URL.");return;}setLocalFileRequired(false);socketRef.current?.emit("media:select",{partyId:party.id,url:value,title:mediaTitle||"Shared stream"});}
  function command(action:"PLAY"|"PAUSE"|"SEEK"|"SET_RATE",positionMs?:number,rate?:number){socketRef.current?.emit("playback:command",{partyId:party.id,action,positionMs:positionMs??Math.max(0,Math.floor(player.currentTime*1000)),playbackRate:rate??player.playbackRate});}
  const clock=currentTime||((playback?.positionMs??0)/1000);
  const isHost=members.some(m=>m.userId===userId&&m.role==="HOST");
  const canModerate=members.some(m=>m.userId===userId&&(m.role==="HOST"||m.role==="ADMIN"));
  return <View>
    <View style={s.row}><View style={{flex:1}}><Text style={s.eyebrow}>PARTY LOBBY</Text><Text style={s.title}>{party.name}</Text></View><View style={s.row}><Pressable onPress={onShare}><Text style={s.switch}>Invite</Text></Pressable>{isHost&&<Pressable onPress={toggleLock}><Text style={s.switch}>{locked?"Unlock":"Lock"}</Text></Pressable>}<Pressable onPress={onLeave}><Text style={s.switch}>Leave</Text></Pressable></View></View>
    <View style={s.panel}><Text style={s.section}>Synchronized player</Text><VideoView player={player} style={s.video} contentFit="contain" nativeControls={false} allowsPictureInPicture fullscreenOptions={{enable:true}}/>
      {members.some(m=>m.userId===userId&&(m.role==="HOST"||m.role==="ADMIN"))&&<><TextInput value={mediaTitle} onChangeText={setMediaTitle} placeholder="Media title (optional)" placeholderTextColor="#74798D" style={s.input}/><TextInput value={mediaUrl} onChangeText={setMediaUrl} placeholder="Public HTTPS MP4 / HLS URL" placeholderTextColor="#74798D" autoCapitalize="none" autoCorrect={false} style={s.input}/><Pressable style={s.button} onPress={loadMedia}><Text style={s.buttonText}>Load and share stream</Text></Pressable><TextInput value={playlistUrl} onChangeText={setPlaylistUrl} placeholder="Authorized M3U playlist HTTPS URL" placeholderTextColor="#74798D" autoCapitalize="none" autoCorrect={false} style={s.input}/><Pressable style={s.choice} onPress={loadM3uPlaylist} disabled={playlistLoading}><Text style={s.choiceText}>{playlistLoading?"Loading playlist…":"Load M3U playlist"}</Text></Pressable>{playlistChannels.map((channel,index)=><Pressable key={channel.url+index} style={s.party} onPress={()=>selectChannel(channel)}><Text style={s.partyTitle}>{channel.title}</Text></Pressable>)}<Pressable style={s.choice} onPress={pickLocalVideo}><Text style={s.choiceText}>Choose local video & share</Text></Pressable></>}
      {localFileRequired&&<View><Text style={s.note}>The host selected a local file. Choose the same video from your own device to watch in sync.</Text><Pressable style={s.button} onPress={pickLocalVideo}><Text style={s.buttonText}>Choose matching local video</Text></Pressable></View>}
      {!!playerError&&<Text style={s.error}>{playerError}</Text>}
      <Text style={s.note}>{socketConnected?"Connected":"Reconnecting"} · {playerStatus==="loading"?"Buffering":playerStatus} · {mediaTitle||"No shared source selected"} · {playback?.playing?"Playing":"Paused"} · {Math.floor(clock/60)}:{String(Math.floor(clock%60)).padStart(2,"0")} · {playback?.playbackRate??1}×</Text>
      <View style={s.row}><Pressable style={s.choice} onPress={()=>command("SEEK",Math.max(0,Math.floor(player.currentTime*1000)-10000))}><Text style={s.choiceText}>−10s</Text></Pressable><Pressable style={s.choice} onPress={()=>command("SEEK",Math.max(0,Math.floor(player.currentTime*1000)-5000))}><Text style={s.choiceText}>−5s</Text></Pressable><Pressable style={s.choice} onPress={()=>command(playback?.playing?"PAUSE":"PLAY")}><Text style={s.choiceText}>{playback?.playing?"Pause":"Play"}</Text></Pressable><Pressable style={s.choice} onPress={()=>command("SEEK",Math.floor(player.currentTime*1000)+5000)}><Text style={s.choiceText}>+5s</Text></Pressable><Pressable style={s.choice} onPress={()=>command("SEEK",Math.floor(player.currentTime*1000)+10000)}><Text style={s.choiceText}>+10s</Text></Pressable></View>
      <View style={s.row}>{[0.75,1,1.25,1.5,2].map(rate=><Pressable key={rate} style={[s.choice,(playback?.playbackRate??1)===rate&&s.choiceOn]} onPress={()=>command("SET_RATE",Math.floor(player.currentTime*1000),rate)}><Text style={s.choiceText}>{rate}×</Text></Pressable>)}</View>
      {!!audioTracks.length&&<View style={s.trackPanel}><Text style={s.note}>Audio tracks</Text><View style={s.row}>{audioTracks.map((track,index)=><Pressable key={track.id??index} style={s.choice} onPress={()=>{player.audioTrack=track;}}><Text style={s.choiceText}>{track.label||track.language||"Audio "+(index+1)}</Text></Pressable>)}</View></View>}
      {!!subtitleTracks.length&&<View style={s.trackPanel}><Text style={s.note}>Subtitles</Text><View style={s.row}><Pressable style={s.choice} onPress={()=>{player.subtitleTrack=null;}}><Text style={s.choiceText}>Off</Text></Pressable>{subtitleTracks.map((track,index)=><Pressable key={track.id??index} style={s.choice} onPress={()=>{player.subtitleTrack=track;}}><Text style={s.choiceText}>{track.label||track.language||"Subtitle "+(index+1)}</Text></Pressable>)}</View></View>}
      
    </View>
    <View style={s.panel}><Text style={s.section}>People here · {members.length}/4 · {locked?"Locked":"Open"}</Text>{members.map((m,i)=><View key={m.userId+i} style={s.memberCard}><Text style={s.member}>●  {m.username} <Text style={s.note}>· {m.role.toLowerCase()}</Text></Text>{m.userId!==userId&&<View style={s.memberActions}><Pressable onPress={()=>reportMember(m.userId)}><Text style={s.switch}>Report</Text></Pressable><Pressable onPress={()=>blockMember(m.userId)}><Text style={s.switch}>Block</Text></Pressable>{canModerate&&<Pressable onPress={()=>kickMember(m.userId)}><Text style={s.error}>Kick</Text></Pressable>}{isHost&&<Pressable onPress={()=>banMember(m.userId)}><Text style={s.error}>Ban</Text></Pressable>}{isHost&&<Pressable onPress={()=>changeRole(m.userId,m.role==="ADMIN"?"MEMBER":"ADMIN")}><Text style={s.switch}>{m.role==="ADMIN"?"Remove admin":"Make admin"}</Text></Pressable>}</View>}</View>)}</View>
    <View style={s.panel}><Text style={s.section}>Quick reactions</Text><View style={s.row}>{["❤️","😂","🔥","👏","😮","🎉"].map(emoji=><Pressable key={emoji} style={s.choice} onPress={()=>react(emoji)}><Text style={{fontSize:22}}>{emoji}</Text></Pressable>)}</View><View style={s.row}>{reactions.slice(-5).map((reaction,index)=><Text key={reaction.createdAt+index} style={s.note}>{reaction.emoji} {reaction.username}</Text>)}</View></View>
    <View style={s.panel}><Text style={s.section}>Live chat</Text><ScrollView style={s.chatList} nestedScrollEnabled>
      {messages.map(m=><View key={m.id} style={s.message}><Text style={s.messageUser}>{m.username}</Text><Text style={s.messageText}>{m.message}</Text></View>)}
      {!messages.length&&<Text style={s.note}>Say hello to everyone in the room.</Text>}
    </ScrollView><View style={s.chatRow}><TextInput value={draft} onChangeText={setDraft} onSubmitEditing={send} placeholder="Write a message…" placeholderTextColor="#74798D" style={[s.input,{flex:1,marginTop:0}]}/><Pressable onPress={send} style={s.send}><Text style={s.buttonText}>Send</Text></Pressable></View>{!!error&&<Text style={s.error}>{error}</Text>}</View>
  </View>;
}

const s=StyleSheet.create({
 safe:{flex:1,backgroundColor:"#090B12"},video:{width:"100%",aspectRatio:16/9,backgroundColor:"#000",borderRadius:14,marginTop:12},page:{flexGrow:1,padding:24,paddingTop:30},brand:{color:"#F7F7FB",fontSize:15,fontWeight:"900",letterSpacing:2,marginBottom:34},brandAccent:{color:"#A78BFA"},
 trackPanel:{marginTop:10},panel:{backgroundColor:"#171A27",borderRadius:22,padding:20,borderWidth:1,borderColor:"#292D40",marginBottom:18},eyebrow:{color:"#A78BFA",fontSize:11,fontWeight:"800",letterSpacing:2},title:{color:"#FFF",fontSize:30,fontWeight:"800",marginTop:8},sub:{color:"#A6A9B8",fontSize:14,lineHeight:21,marginTop:8,marginBottom:18},input:{backgroundColor:"#0D101A",borderWidth:1,borderColor:"#303449",borderRadius:12,padding:14,color:"#FFF",marginTop:12,fontSize:15},button:{backgroundColor:"#7957E8",borderRadius:13,padding:15,alignItems:"center",marginTop:16},buttonText:{color:"#FFF",fontWeight:"800",fontSize:15},switch:{color:"#B8A5FF",fontWeight:"700",fontSize:13},checkRow:{flexDirection:"row",alignItems:"center",marginTop:16},checkbox:{width:22,height:22,borderWidth:1,borderColor:"#777B91",borderRadius:6,marginRight:10,alignItems:"center",justifyContent:"center"},checked:{backgroundColor:"#7957E8",borderColor:"#7957E8"},checkText:{color:"#FFF",fontWeight:"900"},checkLabel:{color:"#B9BDCA",flex:1,fontSize:12},link:{color:"#B8A5FF",textDecorationLine:"underline"},error:{color:"#FF8B9B",marginTop:12},footer:{color:"#686D80",textAlign:"center",fontSize:11,marginTop:30},row:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",marginBottom:14},section:{color:"#FFF",fontSize:18,fontWeight:"800"},choice:{flex:1,padding:12,alignItems:"center",borderRadius:10,backgroundColor:"#0D101A",marginRight:8,borderWidth:1,borderColor:"#303449"},choiceOn:{borderColor:"#A78BFA",backgroundColor:"#29213F"},choiceText:{color:"#FFF",fontWeight:"700"},note:{color:"#898EA2",fontSize:12,marginTop:8},party:{backgroundColor:"#171A27",padding:16,borderRadius:14,marginTop:10,flexDirection:"row",alignItems:"center"},partyTitle:{color:"#FFF",fontWeight:"700",fontSize:15},disabled:{opacity:.45},player:{backgroundColor:"#0D101A",borderRadius:16,minHeight:150,alignItems:"center",justifyContent:"center",padding:18,marginTop:12,marginBottom:14},playerIcon:{color:"#A78BFA",fontSize:28},playerTitle:{color:"#FFF",fontWeight:"800",fontSize:17,marginTop:8},member:{color:"#FFF",fontSize:14,marginTop:12},memberCard:{paddingVertical:8,borderBottomWidth:1,borderBottomColor:"#292D40"},memberActions:{flexDirection:"row",flexWrap:"wrap",gap:14,marginTop:10},chatList:{maxHeight:220,minHeight:90,marginTop:10},message:{paddingVertical:8,borderBottomWidth:1,borderBottomColor:"#292D40"},messageUser:{color:"#B8A5FF",fontSize:12,fontWeight:"800"},messageText:{color:"#F2F2F7",fontSize:14,marginTop:3},chatRow:{flexDirection:"row",alignItems:"center",gap:8,marginTop:12},send:{backgroundColor:"#7957E8",padding:14,borderRadius:12}
});
