// The notification and background libraries need a device. Tests that care
// about a call replace these again in their own file.
jest.mock('expo-notifications', () => ({
  AndroidImportance: { LOW: 4, DEFAULT: 5, HIGH: 6 },
  AndroidNotificationVisibility: { PRIVATE: 2 },
  DEFAULT_ACTION_IDENTIFIER: 'expo.modules.notifications.actions.DEFAULT',
  SchedulableTriggerInputTypes: { DATE: 'date' },
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  cancelAllScheduledNotificationsAsync: jest.fn(async () => {}),
  cancelScheduledNotificationAsync: jest.fn(async () => {}),
  clearLastNotificationResponse: jest.fn(),
  dismissAllNotificationsAsync: jest.fn(async () => {}),
  dismissNotificationAsync: jest.fn(async () => {}),
  getLastNotificationResponse: jest.fn(() => null),
  getExpoPushTokenAsync: jest.fn(async () => ({ type: 'expo', data: 'ExponentPushToken[test]' })),
  getExactAlarmPermissionsAsync: jest.fn(async () => ({ granted: false })),
  getAllScheduledNotificationsAsync: jest.fn(async () => []),
  getPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  getPresentedNotificationsAsync: jest.fn(async () => []),
  registerTaskAsync: jest.fn(async () => null),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  scheduleNotificationAsync: jest.fn(async () => 'id'),
  setNotificationCategoryAsync: jest.fn(async () => null),
  setNotificationChannelAsync: jest.fn(async () => null),
  setNotificationHandler: jest.fn(),
}));
jest.mock('react-native-android-widget', () => ({
  FlexWidget: 'FlexWidget',
  TextWidget: 'TextWidget',
  registerWidgetTaskHandler: jest.fn(),
  requestWidgetUpdate: jest.fn(async () => {}),
}));
jest.mock('expo-task-manager', () => ({ defineTask: jest.fn() }));
jest.mock('expo-background-task', () => ({
  BackgroundTaskResult: { Success: 1, Failed: 2 },
  registerTaskAsync: jest.fn(async () => {}),
}));
jest.mock('expo-intent-launcher', () => ({ startActivityAsync: jest.fn(async () => ({})) }));
// The camera, the gallery and the image editor need a device; tests that care replace these.
jest.mock('expo-image-picker', () => ({
  launchCameraAsync: jest.fn(async () => ({ canceled: true, assets: null })),
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: true, assets: null })),
  requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true })),
}));
jest.mock('expo-image-manipulator', () => {
  const image = {
    resize: jest.fn(() => image),
    renderAsync: jest.fn(async () => ({
      saveAsync: jest.fn(async () => ({ uri: 'file:///prepared.jpg', width: 1, height: 1 })),
    })),
  };
  return {
    ImageManipulator: { manipulate: jest.fn(() => image) },
    SaveFormat: { JPEG: 'jpeg' },
  };
});
// The photo calls need a server; a test that cares about one replaces it again.
jest.mock('@/features/medicines/photo-api', () => ({
  MAX_SIDE: 1024,
  preparePhoto: jest.fn(async () => 'file:///prepared.jpg'),
  uploadPhoto: jest.fn(async () => {}),
  removePhoto: jest.fn(async () => {}),
  fetchPhotoLinks: jest.fn(async () => ({})),
}));
// Signed-in screens would otherwise register this device, an extra server call.
jest.mock('@/features/push/push-token', () => ({
  registerPushToken: jest.fn(async () => {}),
  removePushToken: jest.fn(async () => {}),
  usePushRegistration: jest.fn(),
}));
// Tests look at end states, not animations.
jest.mock('@/components/use-reduced-motion', () => ({ useReducedMotion: () => true }));
// An ordinary phone at the ordinary font size. React Native's default here is a font scale
// of 2, which is the large-text layout; tests of that set it themselves.
const { Dimensions } = require('react-native');
const phone = { width: 390, height: 844, scale: 2, fontScale: 1 };
Dimensions.set({ window: phone, screen: phone });
