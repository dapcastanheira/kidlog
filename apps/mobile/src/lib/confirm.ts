import { Alert, Platform } from 'react-native';

/** Asks before a destructive action. Uses the browser's dialog on web. */
export function confirmAction(title: string, message: string, onYes: () => void, yesLabel = 'Delete') {
  if (Platform.OS === 'web') {
    // eslint-disable-next-line no-alert
    if (globalThis.confirm?.(`${title}\n\n${message}`)) onYes();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: yesLabel, style: 'destructive', onPress: onYes },
  ]);
}
