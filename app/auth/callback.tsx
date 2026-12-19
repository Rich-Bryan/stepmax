import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Text, View } from 'react-native';
import { Link, router, useLocalSearchParams } from 'expo-router';
import { finishGoogleLogin } from '../../lib/google';

export default function GoogleCallback() {
  const { code, sb_flow_id, error, error_code, error_description } = useLocalSearchParams();
  const [failure, setFailure] = useState('');

  useEffect(() => {
    if (Platform.OS === 'web') {
      router.replace('/');
      return;
    }
    let active = true;
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries({ code, sb_flow_id, error, error_code, error_description })) {
      if (typeof value === 'string') params.set(key, value);
    }
    finishGoogleLogin(params).then(() => {
      if (active) router.replace('/');
    }).catch(reason => {
      if (active) setFailure(reason.message || 'Google sign-in failed.');
    });
    return () => { active = false; };
  }, [code, sb_flow_id, error, error_code, error_description]);

  return (
    <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 16 }}>
      {failure ? <>
        <Text style={{ color: 'white' }}>{failure}</Text>
        <Link href="/" replace style={{ color: '#C8F36B' }}>Return to sign in</Link>
      </> : <ActivityIndicator color="#C8F36B" />}
    </View>
  );
}
