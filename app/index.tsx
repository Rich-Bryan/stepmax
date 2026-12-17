import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, TextInput, View } from 'react-native';
import type { Session } from '@supabase/supabase-js';
import { backendConfigured, supabase } from '../lib/supabase';
import { connectHealth, readTodaySteps } from '../lib/health';
import { dateKey, freshState, isHealthConnected, loadState, saveState, setHealthConnected, type GameState } from '../lib/store';

const C = { bg:'#10140F', panel:'#191F18', panel2:'#222B1F', line:'#303A2D', lime:'#C8F36B', text:'#F4F6EF', muted:'#A2AA9A', dim:'#737D6D', orange:'#F5B66D', red:'#FF8B7B' };
type Tab = 'Home'|'Quests'|'Pet'|'Profile';
const Button = ({label,onPress,secondary=false,disabled=false}:{label:string;onPress:()=>void;secondary?:boolean;disabled?:boolean}) => <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled} style={({pressed})=>[s.button,secondary&&s.button2,disabled&&s.disabled,pressed&&s.pressed]}><Text style={[s.buttonText,secondary&&s.buttonText2]}>{label}</Text></Pressable>;
const Meter = ({value,max}:{value:number;max:number}) => <View style={s.meter}><View style={[s.fill,{width:`${Math.max(0,Math.min(100,value/max*100))}%`}]} /></View>;

export default function HomeScreen() {
  const [session,setSession]=useState<Session|null>(null); const [authReady,setAuthReady]=useState(false); const [state,setState]=useState<GameState>(freshState); const [stateReady,setStateReady]=useState(false);
  const [tab,setTab]=useState<Tab>('Home'); const [mode,setMode]=useState<'in'|'up'>('in'); const [email,setEmail]=useState(''); const [password,setPassword]=useState(''); const [busy,setBusy]=useState(false); const [message,setMessage]=useState(''); const [error,setError]=useState(''); const [healthSource,setHealthSource]=useState('Not connected');

  useEffect(()=>{
    if (!supabase) { setAuthReady(true); return; }
    supabase.auth.getSession().then(({data})=>{setSession(data.session);setAuthReady(true);});
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,next)=>{setSession(next);setStateReady(!next);});
    return ()=>subscription.unsubscribe();
  },[]);

  useEffect(()=>{
    let active=true;
    if (!session) { setStateReady(true); return; }
    setStateReady(false); setError('');
    loadState(session.user.id).then(async loaded=>{
      if (!active) return;
      const today=dateKey();
      const current=loaded.lastStepDate===today ? loaded : {...loaded,steps:0,lastStepDate:today,stepBlocks:0,claimedDate:null};
      setState(current); setStateReady(true);
      const connected=await isHealthConnected(session.user.id);
      if (connected) {
        setHealthSource(Platform.OS==='ios'?'Apple Health':'Health Connect');
        try { const count=await readTodaySteps(); if(active) setState(prev=>applySteps(prev,count,today)); } catch { /* user can reconnect or refresh from the home screen */ }
      }
    }).catch(e=>{if(active){setError(e.message??'Could not load your saved progress.');setStateReady(true);}});
    return ()=>{active=false;};
  },[session?.user.id]);

  useEffect(()=>{
    if (!session || !stateReady || !supabase) return;
    const t=setTimeout(()=>saveState(session.user.id,state).catch(e=>setError(`Sync issue: ${e.message??'check your connection'}`)),500);
    return ()=>clearTimeout(t);
  },[session?.user.id,state,stateReady]);

  const authAction=async()=>{
    if(!supabase) return;
    setBusy(true);setError('');setMessage('');
    try {
      const result=mode==='in' ? await supabase.auth.signInWithPassword({email:email.trim(),password}) : await supabase.auth.signUp({email:email.trim(),password});
      if(result.error) throw result.error;
      if(mode==='up'&&!result.data.session) setMessage('Check your email to confirm your account, then sign in here.');
    } catch(e) { setError(e instanceof Error?e.message:'Sign in failed. Please try again.'); }
    finally {setBusy(false);}
  };

  const refreshSteps=async(ask=false)=>{
    setBusy(true);setError('');
    try { const count=ask?await connectHealth():await readTodaySteps(); const today=dateKey(); setState(prev=>applySteps(prev,count,today)); await setHealthConnected(session!.user.id,true); setHealthSource(Platform.OS==='ios'?'Apple Health':'Health Connect'); }
    catch(e) {const raw=e instanceof Error?e.message:'Could not read steps. Check health permissions and try again.';setError(/native module|health connect|healthkit/i.test(raw)&&raw.includes('native')?'Step sync needs the StepMaxing development build. Expo Go does not include HealthKit or Health Connect.':raw);}
    finally {setBusy(false);}
  };
  const claimQuest=()=>{const today=dateKey();if(state.steps>=6000&&state.claimedDate!==today)setState(p=>({...p,claimedDate:today,xp:p.xp+50,coins:p.coins+20}));};
  const level=Math.floor(state.xp/200)+1; const progress=state.xp%200; const stage=state.xp>=1000?'Trailblazer':state.xp>=300?'Sprout':'Hatchling';

  const card=(children:React.ReactNode)=> <View style={s.card}>{children}</View>;
  const title=(kicker:string,heading:string)=><View style={s.head}><Text style={s.kicker}>{kicker.toUpperCase()}</Text><Text style={s.heading}>{heading}</Text></View>;
  const home=<>
      <View style={s.top}><View>{title('STEPMAXING · YOUR ADVENTURE','One step at a time.')}</View><Text style={s.level}>LV {level}</Text></View>
    {card(<><View style={s.row}><View><Text style={s.label}>TODAY'S STEPS</Text><Text style={s.steps}>{state.steps.toLocaleString()}</Text><Text style={s.muted}>of {state.goal.toLocaleString()} steps</Text></View><View style={s.ring}><Text style={s.petEmoji}>🌱</Text><Text style={s.ringText}>{Math.min(100,Math.round(state.steps/state.goal*100))}%</Text></View></View><Meter value={state.steps} max={state.goal}/><View style={s.row}><Text style={s.muted}>{Math.max(0,state.goal-state.steps).toLocaleString()} to go</Text><Text style={s.reward}>⚡ {state.xp} XP</Text></View><Button label={busy?'Syncing…':'Connect / refresh steps'} onPress={()=>refreshSteps(healthSource==='Not connected')} disabled={busy}/><Text style={s.caption}>Source: {healthSource}. Sync when you open the app; background refresh depends on your phone.</Text></>)}
    {card(<View style={s.row}><Text style={s.petEmoji}>🦊</Text><View style={{flex:1}}><Text style={s.cardTitle}>{state.petName} · {stage}</Text><Text style={s.muted}>Your walking buddy is growing with you.</Text></View><Text style={s.reward}>✦</Text></View>)}
    <View style={s.row}><View style={[s.stat,{flex:1}]}><Text style={s.label}>STREAK</Text><Text style={s.statValue}>🔥 {state.streak} days</Text></View><View style={[s.stat,{flex:1}]}><Text style={s.label}>COINS</Text><Text style={s.statValue}>🪙 {state.coins}</Text></View></View>
    {card(<><View style={s.row}><Text style={s.label}>TODAY'S QUEST</Text><Text style={s.reward}>+50 XP · +20 coins</Text></View><Text style={s.cardTitle}>The neighborhood loop</Text><Text style={s.muted}>Reach 6,000 steps today.</Text><Meter value={state.steps} max={6000}/><View style={s.row}><Text style={s.muted}>{Math.min(state.steps,6000).toLocaleString()} / 6,000</Text><Text style={s.muted}>{state.claimedDate===dateKey()?'Claimed':`${Math.max(0,6000-state.steps).toLocaleString()} left`}</Text></View>{state.steps>=6000&&state.claimedDate!==dateKey()&&<Button label="Claim quest reward" onPress={claimQuest}/>}</>)}
    {card(<><View style={s.row}><Text style={s.cardTitle}>Level {level} Wayfinder</Text><Text style={s.reward}>{200-progress} XP to next</Text></View><Meter value={progress} max={200}/></>)}
  </>;
  const quests=<>{title('SMALL WINS, EVERY DAY','Your quests')}{card(<><Text style={s.label}>DAILY QUEST</Text><Text style={s.cardTitle}>The neighborhood loop</Text><Text style={s.muted}>Reach 6,000 real steps today.</Text><Meter value={state.steps} max={6000}/><Text style={s.reward}>Reward · 50 XP + 20 coins</Text>{state.steps>=6000&&state.claimedDate!==dateKey()?<Button label="Claim reward" onPress={claimQuest}/>:<Text style={s.muted}>{state.claimedDate===dateKey()?'Completed today':`${Math.max(0,6000-state.steps).toLocaleString()} more steps to finish`}</Text>}</>)}{card(<><Text style={s.label}>LEVEL PROGRESS</Text><Text style={s.cardTitle}>Level {level}</Text><Meter value={progress} max={200}/><Text style={s.muted}>{progress} / 200 XP</Text></>)}</>;
  const pet=<>{title('YOUR WALKING BUDDY','Meet Pip')}{card(<><Text style={s.petLarge}>🦊</Text><Text style={s.centerTitle}>{state.petName}</Text><Text style={s.center}>{stage} · Level {level}</Text><Text style={s.muted}>Pip grows as you earn XP from your steps and quests.</Text></>)}{card(<><Text style={s.label}>COMPANION NAME</Text><TextInput value={state.petName} onChangeText={v=>setState(p=>({...p,petName:v.slice(0,18)||'Pip'}))} style={s.input} maxLength={18} placeholderTextColor={C.dim}/><Text style={s.muted}>Name changes save to your account.</Text></>)}</>;
  const profile=<>{title('YOUR ACCOUNT','Your journey')}{card(<><Text style={s.cardTitle}>{session?.user.email}</Text><Text style={s.muted}>Signed in · progress syncs to your account</Text><Text style={[s.label,{marginTop:20}]}>DAILY STEP GOAL</Text><View style={s.row}><Button label="− 1,000" secondary onPress={()=>setState(p=>({...p,goal:Math.max(2000,p.goal-1000)}))}/><Text style={s.cardTitle}>{state.goal.toLocaleString()}</Text><Button label="+ 1,000" secondary onPress={()=>setState(p=>({...p,goal:Math.min(30000,p.goal+1000)}))}/></View><Text style={s.muted}>Current step source: {healthSource}</Text><Button label="Sign out" secondary onPress={()=>supabase?.auth.signOut()}/></>)}</>;

  if(!authReady) return <Splash/>;
  if(!session) return <AuthScreen mode={mode} setMode={setMode} email={email} setEmail={setEmail} password={password} setPassword={setPassword} onSubmit={authAction} busy={busy} message={message} error={error} configured={backendConfigured}/>;
  return <SafeAreaView style={s.safe}><StatusBar barStyle="light-content"/><ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">{error?card(<Text style={s.error}>{error}</Text>):null}{!stateReady?<Splash/>:({Home:home,Quests:quests,Pet:pet,Profile:profile}[tab])}</ScrollView><View style={s.tabs}>{(['Home','Quests','Pet','Profile'] as Tab[]).map((t,i)=><Pressable key={t} accessibilityRole="button" accessibilityState={{selected:tab===t}} style={s.tab} onPress={()=>setTab(t)}><Text style={[s.tabIcon,tab===t&&s.active]}>{['⌂','✦','♡','○'][i]}</Text><Text style={[s.tabLabel,tab===t&&s.active]}>{t}</Text></Pressable>)}</View></SafeAreaView>;
}

function applySteps(prev:GameState,steps:number,today:string):GameState {
  const same=prev.lastStepDate===today; const base=same?prev:{...prev,steps:0,stepBlocks:0,claimedDate:null};
  const blocks=Math.floor(steps/1000); const gained=Math.max(0,blocks-(base.stepBlocks??0));
  const crossed=base.steps<base.goal&&steps>=base.goal;
  return {...base,steps,stepBlocks:Math.max(blocks,base.stepBlocks??0),lastStepDate:today,xp:base.xp+gained*10,coins:base.coins+gained*2,streak:crossed?base.streak+1:base.streak};
}

function Splash(){return <View style={s.splash}><ActivityIndicator color={C.lime}/><Text style={s.muted}>Loading your adventure…</Text></View>}
function AuthScreen(p:{mode:'in'|'up';setMode:(v:'in'|'up')=>void;email:string;setEmail:(v:string)=>void;password:string;setPassword:(v:string)=>void;onSubmit:()=>void;busy:boolean;message:string;error:string;configured:boolean}){
 return <SafeAreaView style={s.safe}><StatusBar barStyle="light-content"/><KeyboardAvoidingView style={s.authWrap} behavior={Platform.OS==='ios'?'padding':undefined}><ScrollView contentContainerStyle={s.auth} keyboardShouldPersistTaps="handled"><Text style={s.brand}>STEPMAXING</Text><Text style={s.heading}>Walk a little.{`\n`}Grow a lot.</Text><View style={s.authPet}><Text style={s.petLarge}>🦊</Text><Text style={s.cardTitle}>Pip is ready to meet you</Text><Text style={s.muted}>Your steps, quests, and companion follow your account.</Text></View><View style={s.card}><Text style={s.cardTitle}>{p.mode==='in'?'Welcome back':'Create your account'}</Text><TextInput style={s.input} placeholder="Email address" placeholderTextColor={C.dim} autoCapitalize="none" keyboardType="email-address" autoComplete="email" value={p.email} onChangeText={p.setEmail}/><TextInput style={s.input} placeholder="Password (8+ characters)" placeholderTextColor={C.dim} secureTextEntry autoComplete={p.mode==='in'?'current-password':'new-password'} value={p.password} onChangeText={p.setPassword}/>{p.error?<Text style={s.error}>{p.error}</Text>:null}{p.message?<Text style={s.success}>{p.message}</Text>:null}<Button label={p.busy?'Please wait…':p.mode==='in'?'Sign in':'Create account'} onPress={p.onSubmit} disabled={p.busy||!p.configured}/><Pressable style={s.modeSwitch} onPress={()=>{p.setMode(p.mode==='in'?'up':'in')}}><Text style={s.modeText}>{p.mode==='in'?"New to StepMaxing? Create an account":"Already have an account? Sign in"}</Text></Pressable></View>{!p.configured?<Text style={s.setupNote}>Backend setup needed: add the Supabase project URL and publishable key to .env.local, then restart Expo.</Text>:<Text style={s.caption}>Your account keeps your game progress synced across devices.</Text>}</ScrollView></KeyboardAvoidingView></SafeAreaView>;
}

const s=StyleSheet.create({safe:{flex:1,backgroundColor:C.bg},content:{padding:20,paddingBottom:24,gap:14},top:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},head:{marginBottom:4},kicker:{color:C.lime,fontSize:10,fontWeight:'800',letterSpacing:1.5},heading:{color:C.text,fontSize:27,fontWeight:'800',marginTop:6},level:{color:C.lime,backgroundColor:C.panel2,borderRadius:18,paddingHorizontal:12,paddingVertical:9,fontSize:12,fontWeight:'800'},card:{backgroundColor:C.panel,borderWidth:1,borderColor:C.line,borderRadius:21,padding:16,gap:8},row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10},label:{color:C.muted,fontSize:10,fontWeight:'800',letterSpacing:1.2},steps:{color:C.text,fontSize:38,fontWeight:'800',marginTop:4},muted:{color:C.muted,fontSize:12,lineHeight:18,marginTop:2},ring:{width:82,height:82,borderRadius:41,borderWidth:5,borderColor:C.lime,alignItems:'center',justifyContent:'center'},petEmoji:{fontSize:34},ringText:{color:C.lime,fontSize:11,fontWeight:'800'},meter:{height:8,backgroundColor:'#30392D',borderRadius:8,overflow:'hidden',marginTop:5,marginBottom:5},fill:{height:'100%',backgroundColor:C.lime,borderRadius:8},reward:{color:C.lime,fontSize:12,fontWeight:'800'},caption:{color:C.dim,fontSize:10,lineHeight:15,marginTop:3},button:{backgroundColor:C.lime,borderRadius:14,paddingVertical:13,paddingHorizontal:14,alignItems:'center',marginTop:6},button2:{backgroundColor:C.panel2,borderWidth:1,borderColor:C.line},buttonText:{color:'#18200F',fontSize:13,fontWeight:'800'},buttonText2:{color:C.lime},disabled:{opacity:.55},pressed:{opacity:.76},cardTitle:{color:C.text,fontSize:17,fontWeight:'800'},stat:{backgroundColor:C.panel,borderRadius:18,padding:14},statValue:{color:C.text,fontSize:17,fontWeight:'800',marginTop:7},petLarge:{fontSize:72,textAlign:'center'},centerTitle:{color:C.text,fontSize:22,fontWeight:'800',textAlign:'center'},center:{color:C.lime,fontSize:13,fontWeight:'700',textAlign:'center'},input:{borderWidth:1,borderColor:C.line,borderRadius:13,padding:13,color:C.text,marginTop:8,backgroundColor:C.bg},tabs:{height:68,flexDirection:'row',alignItems:'center',justifyContent:'space-around',backgroundColor:'#151A14',borderTopWidth:1,borderTopColor:C.line},tab:{width:'25%',alignItems:'center',gap:3},tabIcon:{fontSize:19,color:C.dim},tabLabel:{fontSize:10,color:C.dim,fontWeight:'700'},active:{color:C.lime},splash:{minHeight:240,alignItems:'center',justifyContent:'center',gap:10},error:{color:C.red,fontSize:12,lineHeight:18},success:{color:C.lime,fontSize:12,lineHeight:18},authWrap:{flex:1},auth:{flexGrow:1,justifyContent:'center',padding:22,gap:18},brand:{color:C.lime,fontSize:11,fontWeight:'900',letterSpacing:2},authPet:{alignItems:'center',gap:6,paddingVertical:8},modeSwitch:{padding:10,alignItems:'center'},modeText:{color:C.lime,fontSize:12,fontWeight:'700'},setupNote:{color:C.orange,fontSize:12,lineHeight:18,textAlign:'center'},
});
