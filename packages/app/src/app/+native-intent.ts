import Constants from "expo-constants";

// The system auth session owns this URL. Never put an authorization code in router
// history, including when Android relaunches a terminated app to deliver a stale reply.
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  const callback = Constants.expoConfig?.extra?.accountRedirectUri;
  if (callback && path.split(/[?#]/, 1)[0] === callback)
    return initial ? "/settings/dovspace-account" : null;
  return path;
}
