import {Alert, PermissionsAndroid, Platform} from 'react-native';

export async function requestStoryCameraPermissions(includeMicrophone = false): Promise<boolean> {
  if (Platform.OS !== 'android') return true;

  try {
    const camera = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA, {
      title: 'Camera access',
      message: 'Amorvi needs camera access to capture a story.',
      buttonPositive: 'Allow',
      buttonNegative: 'Not now',
    });
    if (camera !== PermissionsAndroid.RESULTS.GRANTED) {
      Alert.alert('Camera permission needed', 'Allow camera access in Android settings to take a story photo or video.');
      return false;
    }

    if (includeMicrophone) {
      const microphone = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO, {
        title: 'Microphone access',
        message: 'Amorvi needs microphone access to record story video with sound.',
        buttonPositive: 'Allow',
        buttonNegative: 'Not now',
      });
      if (microphone !== PermissionsAndroid.RESULTS.GRANTED) {
        Alert.alert('Microphone permission needed', 'Allow microphone access to record a story video with sound.');
        return false;
      }
    }

    return true;
  } catch (error) {
    console.warn('Could not request story camera permission:', error);
    Alert.alert('Could not access the camera', 'Check Amorvi’s camera permissions in Android settings and try again.');
    return false;
  }
}
