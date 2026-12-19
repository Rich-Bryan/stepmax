import { Platform } from 'react-native';
import { CryptoDigestAlgorithm, digest, getRandomValues } from 'expo-crypto';

// Supabase uses Web Crypto to generate the verifier and its SHA-256 challenge.
if (Platform.OS !== 'web') {
  const cryptoApi = globalThis.crypto ?? {};
  if (!globalThis.crypto) Object.defineProperty(globalThis, 'crypto', { value: cryptoApi });
  if (!globalThis.crypto.getRandomValues) {
    Object.defineProperty(cryptoApi, 'getRandomValues', { value: getRandomValues });
  }
  if (!globalThis.crypto.subtle) {
    Object.defineProperty(cryptoApi, 'subtle', {
      value: {
        async digest(algorithm: string | { name: string }, bytes: BufferSource) {
          const name = typeof algorithm === 'string' ? algorithm : algorithm.name;
          if (name.toUpperCase() !== 'SHA-256') throw new Error('Unsupported digest algorithm');
          return digest(CryptoDigestAlgorithm.SHA256, bytes);
        },
      },
    });
  }
}
