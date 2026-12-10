import {PermissionsAndroid, Platform} from 'react-native';
import Geolocation from 'react-native-geolocation-service';

export type Coordinates = {latitude: number; longitude: number; accuracy: number};

export async function getDeviceLocation(background = false): Promise<Coordinates> {
  if (Platform.OS === 'ios') {
    const permission = await Geolocation.requestAuthorization(background ? 'always' : 'whenInUse');
    if (permission !== 'granted') throw new Error('Allow location access to find people nearby.');
  } else {
    const permission = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
      {
        title: 'Location access',
        message: 'Amorvi uses your location to find people nearby.',
        buttonPositive: 'Allow',
        buttonNegative: 'Not now',
      },
    );
    if (permission !== PermissionsAndroid.RESULTS.GRANTED) {
      throw new Error('Allow location access to find people nearby.');
    }
    if (background && Number(Platform.Version) >= 29) {
      const backgroundPermission = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.ACCESS_BACKGROUND_LOCATION,
        {
          title: 'Background proximity alerts',
          message: 'Allow Amorvi to update proximity while you are away from the app. You can turn this off at any time.',
          buttonPositive: 'Allow',
          buttonNegative: 'Not now',
        },
      );
      if (backgroundPermission !== PermissionsAndroid.RESULTS.GRANTED) {
        throw new Error('Allow background location to use proximity alarms while the app is closed.');
      }
    }
    if (background && Number(Platform.Version) >= 33) {
      await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS' as any, {
        title: 'Nearby alarm notifications',
        message: 'Allow Amorvi to notify you when someone who rang you is within 10 meters.',
        buttonPositive: 'Allow',
        buttonNegative: 'Not now',
      });
    }
  }

  return new Promise((resolve, reject) => {
    Geolocation.getCurrentPosition(
      position => resolve({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy,
      }),
      error => reject(new Error(error.message || 'Could not read your location.')),
      {enableHighAccuracy: true, timeout: 15000, maximumAge: 30000},
    );
  });
}
