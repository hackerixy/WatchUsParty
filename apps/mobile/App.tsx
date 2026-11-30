import React, { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Linking, Pressable, SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, TextInput, View } from "react-native";
import * as SecureStore from "expo-secure-store";

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:3000";
type User={id:string;username:string};
type Party={id:string;name:string;visibility:"PUBLIC"|"PRIVATE";inviteCode?:string;locked:boolean;members:{username:string;role:string}[]};
export default function App(){
  const [token,setToken]=useState<string|null>(null),[user,setUser]=useState<User|null>(null);
  const [mode,setMode]=useState<"login"|"register">("login"),[username,setUsername]=useState(""),[password,setPassword]=useState("");
  const [accepted,setAccepted]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const [parties,setParties]=useState<Party[]>([]),[partyName,setPartyName]=useState("Movie night"),[visibility,setVisibility]=useState<"PUBLIC"|"PRIVATE">("PRIVATE");
  const [invite,setInvite]=useState("");
  async function request(path:string,method="GET",body?:unknown,auth=token){
    const response=await fetch(API_URL+path,{method,headers:{"Content-Type":"application/json",...(auth?{Authorization:"Bearer "+auth}:{})},...(body?{body:JSON.stringify(body)}:{})});
    const data=await response.json().catch(()=>({message:"Unexpected server response"}));
    if(!response.ok)throw new Error(data.message??"Request failed");return data;
  }
  useEffect(()=>{(async()=>{const saved=await SecureStore.getItemAsync("watchusparty.token");if(saved){setToken(saved);}})();},[]);
  useEffect(()=>{if(token){(async()=>{try{const me=await request("/auth/me","GET",undefined,token);setUser(me.user);await refresh();}catch(e){setError(e instanceof Error?e.message:"Session expired");}})();}},[token]);
  async function refresh(){try{setParties(await request("/parties/public"));}catch(e){setError(e instanceof Error?e.message:"Unable to load parties");}}
  async function authenticate(){
    setBusy(true);setError("");
    try{
      const result=await request("/auth/"+mode,"POST",{username,password,...(mode==="register"?{acceptedTerms:accepted}:{})},null);
      await SecureStore.setItemAsync("watchusparty.token",result.accessToken);
      setToken(result.accessToken);setUser(result.user);setPassword("");
    }catch(e){setError(e instanceof Error?e.message:"Authentication failed");}
    finally{setBusy(false);}
  }
  async function createParty(){
    try{const p=await request("/parties","POST",{name:partyName,visibility});Alert.alert("Party created",visibility==="PRIVATE"?"Invite code: "+p.inviteCode:"Your public party is live.");refresh();}
    catch(e){setError(e instanceof Error?e.message:"Could not create party");}
  }
  async function joinParty(id:string,code?:string){
    try{const p=await request("/parties/"+id+"/join","POST",{inviteCode:code});Alert.alert("Joined "+p.name,"You are in the lobby. Playback and chat are being built.");}
    catch(e){setError(e instanceof Error?e.message:"Could not join party");}
  }
  async function logout(){await SecureStore.deleteItemAsync("watchusparty.token");setToken(null);setUser(null);setParties([]);}
  return <SafeAreaView style={s.safe}><StatusBar barStyle="light-content"/><ScrollView contentContainerStyle={s.page}>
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
    </View>:<View>
      <View style={s.row}><View><Text style={s.eyebrow}>YOUR SPACE</Text><Text style={s.title}>Hey{user?.username?" @"+user.username:""}.</Text></View><Pressable onPress={logout}><Text style={s.switch}>Sign out</Text></Pressable></View>
      <View style={s.panel}><Text style={s.section}>Create a party</Text><TextInput value={partyName} onChangeText={setPartyName} placeholder="Party name" placeholderTextColor="#74798D" style={s.input}/>
        <View style={s.row}><Pressable onPress={()=>setVisibility("PRIVATE")} style={[s.choice,visibility==="PRIVATE"&&s.choiceOn]}><Text style={s.choiceText}>Private</Text></Pressable><Pressable onPress={()=>setVisibility("PUBLIC")} style={[s.choice,visibility==="PUBLIC"&&s.choiceOn]}><Text style={s.choiceText}>Public</Text></Pressable></View>
        <Pressable onPress={createParty} style={s.button}><Text style={s.buttonText}>Create party</Text></Pressable>
      </View>
      <View style={s.panel}><Text style={s.section}>Join with invite code</Text><TextInput value={invite} onChangeText={setInvite} placeholder="Party ID or invite code" placeholderTextColor="#74798D" autoCapitalize="characters" style={s.input}/><Text style={s.note}>Invite-code lookup is being added; use a party ID for this preview.</Text><Pressable onPress={()=>joinParty(invite,invite)} style={s.button}><Text style={s.buttonText}>Join party</Text></Pressable></View>
      <View style={s.row}><Text style={s.section}>Public parties</Text><Pressable onPress={refresh}><Text style={s.switch}>Refresh</Text></Pressable></View>
      {parties.map(p=><View key={p.id} style={s.party}><View style={{flex:1}}><Text style={s.partyTitle}>{p.name}</Text><Text style={s.note}>{p.members.length}/4 members · {p.locked?"Locked":"Open"}</Text></View><Pressable onPress={()=>joinParty(p.id)}><Text style={s.switch}>Join →</Text></Pressable></View>)}
      {!parties.length&&<Text style={s.note}>No public parties yet.</Text>}
    </View>}
    {!!error&&token&&<Text style={s.error}>{error}</Text>}
    <Text style={s.footer}>Private by design. Watch responsibly.</Text>
  </ScrollView></SafeAreaView>;
}
const s=StyleSheet.create({
 safe:{flex:1,backgroundColor:"#090B12"},page:{flexGrow:1,padding:24,paddingTop:30},brand:{color:"#F7F7FB",fontSize:15,fontWeight:"900",letterSpacing:2,marginBottom:34},brandAccent:{color:"#A78BFA"},
 panel:{backgroundColor:"#171A27",borderRadius:22,padding:20,borderWidth:1,borderColor:"#292D40",marginBottom:18},eyebrow:{color:"#A78BFA",fontSize:11,fontWeight:"800",letterSpacing:2},title:{color:"#FFF",fontSize:30,fontWeight:"800",marginTop:8},sub:{color:"#A6A9B8",fontSize:14,lineHeight:21,marginTop:8,marginBottom:18},input:{backgroundColor:"#0D101A",borderWidth:1,borderColor:"#303449",borderRadius:12,padding:14,color:"#FFF",marginTop:12,fontSize:15},button:{backgroundColor:"#7957E8",borderRadius:13,padding:15,alignItems:"center",marginTop:16},buttonText:{color:"#FFF",fontWeight:"800",fontSize:15},switch:{color:"#B8A5FF",fontWeight:"700",fontSize:13},checkRow:{flexDirection:"row",alignItems:"center",marginTop:16},checkbox:{width:22,height:22,borderWidth:1,borderColor:"#777B91",borderRadius:6,marginRight:10,alignItems:"center",justifyContent:"center"},checked:{backgroundColor:"#7957E8",borderColor:"#7957E8"},checkText:{color:"#FFF",fontWeight:"900"},checkLabel:{color:"#B9BDCA",flex:1,fontSize:12},link:{color:"#B8A5FF",textDecorationLine:"underline"},error:{color:"#FF8B9B",marginTop:12},footer:{color:"#686D80",textAlign:"center",fontSize:11,marginTop:30},row:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",marginBottom:14},section:{color:"#FFF",fontSize:18,fontWeight:"800"},choice:{flex:1,padding:12,alignItems:"center",borderRadius:10,backgroundColor:"#0D101A",marginRight:8,borderWidth:1,borderColor:"#303449"},choiceOn:{borderColor:"#A78BFA",backgroundColor:"#29213F"},choiceText:{color:"#FFF",fontWeight:"700"},note:{color:"#898EA2",fontSize:12,marginTop:8},party:{backgroundColor:"#171A27",padding:16,borderRadius:14,marginTop:10,flexDirection:"row",alignItems:"center"},partyTitle:{color:"#FFF",fontWeight:"700",fontSize:15},disabled:{opacity:.45}
});
