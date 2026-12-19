import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { PetPark } from '../components/PetPark';
import { StepHistory } from '../components/StepHistory';
import { LevelUp } from '../components/LevelUp';
import { awardLevels, levelBonus, levelFor, milestones } from '../lib/levels';
import { PetSprite } from '../components/PetSprite';
import { pets } from '../lib/pets';
import { PetPicker } from '../components/PetPicker';
import { SafeAreaView } from 'react-native-safe-area-context';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { finishGoogleLogin, googleError } from '../lib/google';
import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import type { Session } from '@supabase/supabase-js';
import { backendConfigured, supabase } from '../lib/supabase';
import { connectHealth, readTodaySteps, stepSource } from '../lib/health';
import { DAILY_GOAL, STRETCH_GOAL, chooseFirstPet, dateKey, freshState, isHealthConnected, loadState, saveActivity, saveState, setHealthConnected, type GameState } from '../lib/store';

if (Platform.OS === 'web') WebBrowser.maybeCompleteAuthSession();

const C = { bg:'#10140F', panel:'#191F18', panel2:'#222B1F', line:'#303A2D', lime:'#C8F36B', text:'#F4F6EF', muted:'#A2AA9A', dim:'#737D6D', orange:'#F5B66D', red:'#FF8B7B' };
const tabs = ['Home', 'History', 'Quests', 'Pet', 'Profile'] as const;
type Tab = typeof tabs[number];
const tabIcons = { Home: '⌂', History: '▥', Quests: '✦', Pet: '♡', Profile: '○' };
const Button = ({label,onPress,secondary=false,disabled=false}:{label:string;onPress:()=>void;secondary?:boolean;disabled?:boolean}) => <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled} style={({pressed})=>[s.button,secondary&&s.button2,disabled&&s.disabled,pressed&&s.pressed]}><Text style={[s.buttonText,secondary&&s.buttonText2]}>{label}</Text></Pressable>;
const Meter = ({value,max}:{value:number;max:number}) => <View style={s.meter}><View style={[s.fill,{width:`${Math.max(0,Math.min(100,value/max*100))}%`}]} /></View>;

export default function HomeScreen() {
  const [session,setSession]=useState<Session|null>(null); const [authReady,setAuthReady]=useState(false); const [state,setState]=useState<GameState>(freshState); const [loadedUser, setLoadedUser] = useState<string | null>(null);
  const stateReady = !!session && loadedUser === session.user.id;
  const [choosingFor, setChoosingFor] = useState<string | null>(null);
  const [tab,setTab]=useState<Tab>('Home'); const [busy,setBusy]=useState(false); const [error,setError]=useState(''); const [healthSource,setHealthSource]=useState('Not connected');

  useEffect(()=>{
    if (!supabase) { setAuthReady(true); return; }
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      const failure = googleError(url.searchParams) || googleError(new URLSearchParams(url.hash.slice(1)));
      if (failure) {
        setError(failure);
        window.history.replaceState(window.history.state, '', url.pathname);
      }
    }
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next);
      setAuthReady(true);
      if (event === 'SIGNED_OUT') {
        setChoosingFor(null);
        setTab('Home');
        setState(freshState);
        setLoadedUser(null);
      }
    });
    return ()=>subscription.unsubscribe();
  },[]);

  useEffect(()=>{
    let active=true;
    if (!session) return;
    setLoadedUser(null); setError('');
    setChoosingFor(null);
    setHealthSource('Not connected');
    loadState(session.user.id).then(async loaded=>{
      if (!active) return;
      if (!loaded) {
        setChoosingFor(session.user.id);
        return;
      }
      const today=dateKey();
      const current=loaded.lastStepDate===today ? loaded : {...loaded,steps:0,lastStepDate:today,stepReadAt:undefined,stepBlocks:0,claimedDate:null};
      setState(current); setLoadedUser(session.user.id);
      const connected=await isHealthConnected(session.user.id);
      if (active && connected) {
        try {
          const count = await readTodaySteps();
          if (!active) return;
          setHealthSource(stepSource);
          recordSteps(session.user.id, count);
        } catch {
          // Keep the connect button available if step permissions have changed.
        }
      }
    }).catch(e=>{if(active){setError(e.message??'Could not load your saved progress.');}});
    return ()=>{active=false;};
  },[session?.user.id]);

  useEffect(()=>{
    if (!session || !stateReady || !supabase) return;
    const t=setTimeout(()=>saveState(session.user.id,state).catch(e=>setError(`Sync issue: ${e.message??'check your connection'}`)),500);
    return ()=>clearTimeout(t);
  },[session?.user.id,state,stateReady]);

  const googleAuthAction=async()=>{
    if(!supabase) return;
    setBusy(true);setError('');
    try {
      if(Platform.OS==='web') {
        const {error}=await supabase.auth.signInWithOAuth({provider:'google',options:{redirectTo:window.location.origin}});
        if(error) throw error;
        return;
      }
      // iOS hands the matching scheme back to the active ASWebAuthenticationSession.
      // Android Expo Go needs its own deep link to resume the app.
      const androidExpoGo = Platform.OS === 'android' &&
        Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
      const redirectTo = androidExpoGo
        ? AuthSession.makeRedirectUri({ path: 'auth/callback' })
        : 'stepmaxing://auth/callback';
      if (__DEV__) console.info('Google return address', redirectTo);
      const {data,error}=await supabase.auth.signInWithOAuth({provider:'google',options:{redirectTo,skipBrowserRedirect:true}});
      if(error) throw error;
      if(!data.url) throw new Error('Supabase did not return a Google sign-in URL.');
      const result=await WebBrowser.openAuthSessionAsync(data.url,redirectTo);
      if(result.type==='success') {
        if (result.url.split(/[?#]/)[0] !== redirectTo.split(/[?#]/)[0]) {
          throw new Error('Unexpected Google return address. Please try again.');
        }
        await finishGoogleLogin(new URL(result.url).searchParams);
      } else if (result.type === 'cancel' || result.type === 'dismiss') {
        const inExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
        setError(inExpoGo
          ? 'Sign-in closed before Google returned. If the browser showed localhost, reload StepMaxing in Expo Go and start a fresh sign-in.'
          : 'Sign-in was closed. Tap Continue with Google to try again.');
      }
    } catch(e) { setError(e instanceof Error?e.message:'Google sign-in failed. Please try again.'); }
    finally {setBusy(false);}
  };

  function recordSteps(userId: string, count: number) {
    const now = new Date();
    const day = dateKey(now);
    const timestamp = now.toISOString();
    setState(previous => applySteps(previous, count, day, timestamp));
    saveActivity(userId, day, count, timestamp).catch(() => {
      setError('Could not sync step history. Refresh steps to retry.');
    });
  }

  const refreshSteps=async(ask=false)=>{
    setBusy(true);setError('');
    try {
      const count = ask ? await connectHealth() : await readTodaySteps();
      recordSteps(session!.user.id, count);
      await setHealthConnected(session!.user.id, true);
      setHealthSource(stepSource);
    } catch (e) {
      setHealthSource('Not connected');
      setError(e instanceof Error ? e.message : 'Could not read steps. Check your permissions.');
    }
    finally {setBusy(false);}
  };
  const claimQuest = () => {
    const today = dateKey();
    setState(previous => {
      if (previous.lastStepDate !== today || previous.steps < DAILY_GOAL || previous.claimedDate === today) return previous;
      return awardLevels({
        ...previous, claimedDate: today, xp: previous.xp + 50, coins: previous.coins + 20,
      });
    });
  };
  const level = levelFor(state.xp);
  const progress = state.xp % 200;
  const nextReward = milestones.find(item => item.level > level);
  const stage = level >= 20 ? 'Sky Guardian' : level >= 5 ? 'Leaf Scout'
    : state.xp >= 300 ? 'Sprout' : 'Hatchling';

  const card=(children:React.ReactNode)=> <View style={s.card}>{children}</View>;
  const title=(kicker:string,heading:string)=><View style={s.head}><Text style={s.kicker}>{kicker.toUpperCase()}</Text><Text style={s.heading}>{heading}</Text></View>;
  const buddyName = state.companions[state.activePet]?.name || pets[state.activePet].name;
  const dailyDone = state.steps >= DAILY_GOAL;
  const stretchDone = state.steps >= STRETCH_GOAL;
  const claimed = state.claimedDate === dateKey();
  const dailyPercent = Math.min(100, Math.floor(state.steps * 100 / DAILY_GOAL));
  const stretchProgress = <>
    <View style={s.row}>
      <Text style={s.cardTitle}>Stretch goal</Text>
      <Text style={stretchDone ? s.reward : s.muted}>
        {stretchDone ? 'Complete · ' : ''}{STRETCH_GOAL.toLocaleString()} steps
      </Text>
    </View>
    <Meter value={state.steps} max={STRETCH_GOAL} />
    {!stretchDone && <Text style={s.muted}>
      {(STRETCH_GOAL - state.steps).toLocaleString()} more steps to reach the stretch goal
    </Text>}
  </>;
  const dailyQuest = card(<>
    <View style={s.row}>
      <Text style={s.label}>DAILY QUEST</Text>
      <Text style={s.reward}>+50 XP · +20 coins</Text>
    </View>
    <Text style={s.cardTitle}>The neighborhood loop</Text>
    <Text style={s.muted}>Reach {DAILY_GOAL.toLocaleString()} steps today.</Text>
    <Meter value={state.steps} max={DAILY_GOAL} />
    {claimed ? <Text style={s.reward}>Claimed today</Text> : dailyDone
      ? <Button label="Claim quest reward" onPress={claimQuest} />
      : <Text style={s.muted}>{(DAILY_GOAL - state.steps).toLocaleString()} steps left</Text>}
  </>);
  const home=<>
      <View style={s.top}><View>{title('STEPMAXING · YOUR ADVENTURE','One step at a time.')}</View><Text style={s.level}>LV {level}</Text></View>
    {card(<>
      <View style={s.row}>
        <View>
          <Text style={s.label}>TODAY'S STEPS</Text>
          <Text style={s.steps}>{state.steps.toLocaleString()}</Text>
          <Text style={s.muted}>Daily goal · {DAILY_GOAL.toLocaleString()} steps</Text>
        </View>
        <View style={s.ring}>
          <Text style={s.petEmoji}>{stretchDone ? '🏆' : dailyDone ? '🌳' : '🌱'}</Text>
          <Text style={s.ringText}>{dailyPercent}%</Text>
        </View>
      </View>
      <Meter value={state.steps} max={DAILY_GOAL} />
      <View style={s.row}>
        <Text style={dailyDone ? s.reward : s.muted}>
          {dailyDone ? 'Daily goal complete' : `${(DAILY_GOAL - state.steps).toLocaleString()} steps to go`}
        </Text>
        <Text style={s.reward}>⚡ {state.xp} XP</Text>
      </View>
      {stretchProgress}
      <Button label={busy ? 'Syncing…' : 'Connect / refresh steps'}
        onPress={() => refreshSteps(healthSource === 'Not connected')} disabled={busy} />
      <Text style={s.caption}>Source: {healthSource}</Text>
    </>)}
    <Pressable accessibilityRole="button" accessibilityLabel={`Play with ${buddyName}`}
      onPress={() => setTab('Pet')} style={[s.card, s.row]}>
      <PetSprite id={state.activePet} size={60} level={level} aurora={state.aurora} />
      <View style={{ flex: 1 }}>
        <Text style={s.cardTitle}>{buddyName}</Text>
        <Text style={s.muted}>{pets[state.activePet].species} · {stage}</Text>
      </View>
      <Text style={s.reward}>Play ›</Text>
    </Pressable>
    <View style={s.row}><View style={[s.stat,{flex:1}]}><Text style={s.label}>STREAK</Text><Text style={s.statValue}>🔥 {state.streak} days</Text></View><View style={[s.stat,{flex:1}]}><Text style={s.label}>COINS</Text><Text style={s.statValue}>🪙 {state.coins}</Text></View></View>
    {dailyQuest}
    {card(<>
      <View style={s.row}>
        <Text style={s.cardTitle}>Level {level} Wayfinder</Text>
        <Text style={s.reward}>{200-progress} XP to next</Text>
      </View>
      <Meter value={progress} max={200}/>
      <Text style={s.muted}>+{levelBonus} coins every level</Text>
      {nextReward && <Text style={s.reward}>Level {nextReward.level} · {nextReward.title}</Text>}
    </>)}
  </>;
  const quests = <>
    {title('SMALL WINS, EVERY DAY', 'Your quests')}
    {dailyQuest}
    {card(stretchProgress)}
    {card(<>
      <Text style={s.label}>LEVEL PROGRESS</Text>
      <Text style={s.cardTitle}>Level {level}</Text>
      <Meter value={progress} max={200} />
      <Text style={s.muted}>{progress} / 200 XP</Text>
    </>)}
  </>;
  const pet = (
    <PetPark
      key={`${session?.user.id}-${state.activePet}`}
      state={state}
      setState={setState}
      stage={stage}
    />
  );
  const profile = <>
    {title('YOUR ACCOUNT', 'Your journey')}
    {card(<>
      <Text style={s.cardTitle}>{session?.user.email}</Text>
      <Text style={s.label}>STEP GOALS</Text>
      <Text style={s.cardTitle}>Daily · {DAILY_GOAL.toLocaleString()} steps</Text>
      <Text style={s.muted}>Reach this goal to earn a streak day and claim your quest.</Text>
      <Text style={s.cardTitle}>Stretch · {STRETCH_GOAL.toLocaleString()} steps</Text>
      <Text style={s.muted}>Current step source: {healthSource}</Text>
      <Button label="Sign out" secondary onPress={() => supabase?.auth.signOut()} />
    </>)}
  </>;

  if (session && choosingFor === session.user.id) {
    const userId = session.user.id;
    return (
      <PetPicker
        key={userId}
        onConfirm={async id => {
          const saved = await chooseFirstPet(userId, id);
          if ((await supabase?.auth.getSession())?.data.session?.user.id !== userId) return;
          setState(saved);
          setTab('Home');
          setLoadedUser(userId);
          setChoosingFor(null);
        }}
        onSignOut={() => supabase?.auth.signOut()}
      />
    );
  }
  if (session && !stateReady && error) {
    return <SafeAreaView style={s.safe}><View style={s.auth}>
      <Text style={s.error}>{error}</Text>
      <Button label="Sign out" onPress={() => supabase?.auth.signOut()}/>
    </View></SafeAreaView>;
  }
  if(!authReady) return <Splash/>;
  if(!session) return <AuthScreen onGoogle={googleAuthAction} busy={busy} error={error} configured={backendConfigured}/>;
  return <SafeAreaView style={s.safe}><StatusBar barStyle="light-content"/>
    {stateReady && state.rewardedLevel > state.celebratedLevel && (
      <LevelUp
        state={state}
        dismiss={() => setState(previous => ({ ...previous, celebratedLevel: level }))}
      />
    )}
    <ScrollView key={tab} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      {error ? card(<Text style={s.error}>{error}</Text>) : null}
      {!stateReady ? <Splash/> : {
        Home: home,
        History: <StepHistory key={session.user.id} userId={session.user.id} state={state} />,
        Quests: quests, Pet: pet, Profile: profile,
      }[tab]}
    </ScrollView>
    <View style={s.tabs}>
      {tabs.map(t => (
        <Pressable key={t} accessibilityRole="button" accessibilityState={{ selected: tab === t }}
          style={s.tab} onPress={() => setTab(t)}>
          <Text style={[s.tabIcon, tab === t && s.active]}>{tabIcons[t]}</Text>
          <Text style={[s.tabLabel, tab === t && s.active]}>{t}</Text>
        </Pressable>
      ))}
    </View>
  </SafeAreaView>;
}

function applySteps(prev:GameState,steps:number,today:string,stepReadAt:string):GameState {
  const same=prev.lastStepDate===today; const base=same?prev:{...prev,steps:0,stepBlocks:0,claimedDate:null};
  const blocks=Math.floor(steps/1000); const gained=Math.max(0,blocks-(base.stepBlocks??0));
  const crossed = base.lastGoalDate !== today && steps >= DAILY_GOAL;
  return awardLevels({
    ...base, steps, stepReadAt, stepBlocks: Math.max(blocks, base.stepBlocks ?? 0), lastStepDate: today,
    xp: base.xp + gained * 10, coins: base.coins + gained * 2,
    streak: crossed ? base.streak + 1 : base.streak,
    lastGoalDate: crossed ? today : base.lastGoalDate,
  });
}

function Splash(){return <View style={s.splash}><ActivityIndicator color={C.lime}/><Text style={s.muted}>Loading your adventure…</Text></View>}
function AuthScreen(p:{onGoogle:()=>void;busy:boolean;error:string;configured:boolean}){
 return <SafeAreaView style={s.safe}><StatusBar barStyle="light-content"/><KeyboardAvoidingView style={s.authWrap} behavior={Platform.OS==='ios'?'padding':undefined}><ScrollView contentContainerStyle={s.auth} keyboardShouldPersistTaps="handled"><Text style={s.brand}>STEPMAXING</Text><Text style={s.heading}>Walk a little.{`\n`}Grow a lot.</Text><View style={s.authPet}><PetSprite id="fox" size={100} /><Text style={s.cardTitle}>Meet your walking buddy</Text><Text style={s.muted}>Your steps, quests, and companion follow your account.</Text></View><View style={s.card}><Text style={s.cardTitle}>Sign in or continue</Text><Text style={s.muted}>Use your Google account to save your journey and sync your progress.</Text>{p.error?<Text style={s.error}>{p.error}</Text>:null}<Button label={p.busy?'Connecting…':'Continue with Google'} onPress={p.onGoogle} disabled={p.busy||!p.configured}/></View>{!p.configured?<Text style={s.setupNote}>Backend setup needed: add the Supabase project URL and publishable key to .env.local, then restart Expo.</Text>:<Text style={s.caption}>Your account keeps your game progress synced across devices.</Text>}</ScrollView></KeyboardAvoidingView></SafeAreaView>;
}

const s=StyleSheet.create({safe:{flex:1,backgroundColor:C.bg},content:{padding:20,paddingBottom:24,gap:14},top:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},head:{marginBottom:4},kicker:{color:C.lime,fontSize:10,fontWeight:'800',letterSpacing:1.5},heading:{color:C.text,fontSize:27,fontWeight:'800',marginTop:6},level:{color:C.lime,backgroundColor:C.panel2,borderRadius:18,paddingHorizontal:12,paddingVertical:9,fontSize:12,fontWeight:'800'},card:{backgroundColor:C.panel,borderWidth:1,borderColor:C.line,borderRadius:21,padding:16,gap:8},row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10},label:{color:C.muted,fontSize:10,fontWeight:'800',letterSpacing:1.2},steps:{color:C.text,fontSize:38,fontWeight:'800',marginTop:4},muted:{color:C.muted,fontSize:12,lineHeight:18,marginTop:2},ring:{width:82,height:82,borderRadius:41,borderWidth:5,borderColor:C.lime,alignItems:'center',justifyContent:'center'},petEmoji:{fontSize:34},ringText:{color:C.lime,fontSize:11,fontWeight:'800'},meter:{height:8,backgroundColor:'#30392D',borderRadius:8,overflow:'hidden',marginTop:5,marginBottom:5},fill:{height:'100%',backgroundColor:C.lime,borderRadius:8},reward:{color:C.lime,fontSize:12,fontWeight:'800'},caption:{color:C.dim,fontSize:10,lineHeight:15,marginTop:3},button:{backgroundColor:C.lime,borderRadius:14,paddingVertical:13,paddingHorizontal:14,alignItems:'center',marginTop:6},button2:{backgroundColor:C.panel2,borderWidth:1,borderColor:C.line},buttonText:{color:'#18200F',fontSize:13,fontWeight:'800'},buttonText2:{color:C.lime},disabled:{opacity:.55},pressed:{opacity:.76},cardTitle:{color:C.text,fontSize:17,fontWeight:'800'},stat:{backgroundColor:C.panel,borderRadius:18,padding:14},statValue:{color:C.text,fontSize:17,fontWeight:'800',marginTop:7},petLarge:{fontSize:72,textAlign:'center'},centerTitle:{color:C.text,fontSize:22,fontWeight:'800',textAlign:'center'},center:{color:C.lime,fontSize:13,fontWeight:'700',textAlign:'center'},input:{borderWidth:1,borderColor:C.line,borderRadius:13,padding:13,color:C.text,marginTop:8,backgroundColor:C.bg},tabs:{height:68,flexDirection:'row',alignItems:'center',justifyContent:'space-around',backgroundColor:'#151A14',borderTopWidth:1,borderTopColor:C.line},tab:{flex:1,minHeight:48,justifyContent:'center',alignItems:'center',gap:3},tabIcon:{fontSize:19,color:C.dim},tabLabel:{fontSize:10,color:C.dim,fontWeight:'700'},active:{color:C.lime},splash:{minHeight:240,alignItems:'center',justifyContent:'center',gap:10},error:{color:C.red,fontSize:12,lineHeight:18},success:{color:C.lime,fontSize:12,lineHeight:18},authWrap:{flex:1},auth:{flexGrow:1,justifyContent:'center',padding:22,gap:18},brand:{color:C.lime,fontSize:11,fontWeight:'900',letterSpacing:2},authPet:{alignItems:'center',gap:6,paddingVertical:8},modeSwitch:{padding:10,alignItems:'center'},modeText:{color:C.lime,fontSize:12,fontWeight:'700'},setupNote:{color:C.orange,fontSize:12,lineHeight:18,textAlign:'center'},
});
