import { useColorScheme as useRNColorScheme } from 'react-native';

// RN 0.8x adds 'unspecified' to ColorSchemeName; the app only themes light/dark.
export function useColorScheme(): 'light' | 'dark' | null {
  const scheme = useRNColorScheme();
  return scheme === 'light' || scheme === 'dark' ? scheme : null;
}
