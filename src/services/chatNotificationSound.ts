import { NativeModules } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

type Settings = { newMessagesEnabled?: boolean };
type SoundModule = { play: () => void };

export async function playChatNotificationSound(): Promise<void> {
  try {
    const [settingsJson, legacyEnabled] = await Promise.all([
      AsyncStorage.getItem('amorviSettings'),
      AsyncStorage.getItem('newMessagesEnabled'),
    ]);
    const settings = settingsJson ? (JSON.parse(settingsJson) as Settings) : {};
    if (settings.newMessagesEnabled === false || (settingsJson == null && legacyEnabled === 'false')) return;

    (NativeModules.ChatNotificationSound as SoundModule | undefined)?.play();
  } catch (error) {
    console.warn('Could not play chat notification sound:', error);
  }
}
