import type { VideoPlayer } from 'expo-video';

import { REEL_PLAYBACK } from '@/src/lib/reel-playback';

// =============================================================================
// The few imperative calls the reel makes on an expo-video player, kept in
// one place (and outside components, so the React Compiler never sees a
// hook's return value being written to).
//
// Sound with the iOS silent switch on: expo-video's AudioSessionPolicy
// (ios/AudioSessionPolicy.swift, SDK 58) moves the shared audio session to
// `.playback` / `.moviePlayback` whenever an unmuted player is playing, and
// `.playback` ignores the ring/silent switch. The one exception is a session
// left in `.playAndRecord` by a recorder, which also plays through the
// switch. So no expo-audio `setAudioModeAsync` call is needed here, and
// making one would reconfigure the voice-sample recorder's session too.
//
// Screen awake: `keepScreenOnWhilePlaying` (default true on iOS and Android)
// holds the screen on only while a video plays; expo-keep-awake is not a
// direct dependency and is not needed.
// =============================================================================

/** Setup for a freshly created reel player: autoplay, no loop, position events. */
export function configureReelPlayer(player: VideoPlayer, muted: boolean): void {
  // Self-tapes and showreels stop at the end instead of looping: a producer
  // is judging one take, and the end of it is the moment to decide
  // (shortlist, offer). A loop would restart the take unasked, blur whether
  // it was watched through, and keep spending mobile data.
  player.loop = false;
  player.muted = muted;
  player.keepScreenOnWhilePlaying = true;
  player.timeUpdateEventInterval = REEL_PLAYBACK.TIME_UPDATE_INTERVAL_S;
  player.play();
}

export function setReelMuted(player: VideoPlayer, muted: boolean): void {
  player.muted = muted;
}

export function seekReel(player: VideoPlayer, seconds: number): void {
  player.currentTime = seconds;
}
