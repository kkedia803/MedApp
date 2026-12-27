import { usePreventRemove } from 'expo-router';
import { Alert } from 'react-native';
import { strings } from '@/i18n';

/** Asks before Close or Android Back throws away what was typed. */
export function useDiscardGuard(unsaved: boolean) {
  usePreventRemove(unsaved, ({ repeat }) => {
    const { common } = strings();
    Alert.alert(common.discardTitle, undefined, [
      { text: common.keepEditing, style: 'cancel' },
      { text: common.discard, style: 'destructive', onPress: repeat },
    ]);
  });
}
