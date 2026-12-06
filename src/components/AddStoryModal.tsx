import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  Image,
  Alert,
  PermissionsAndroid,
  Platform,
} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import LinearGradient from 'react-native-linear-gradient';
import {
  launchCamera,
  launchImageLibrary,
  ImagePickerResponse,
  CameraOptions,
} from 'react-native-image-picker';

interface AddStoryModalProps {
  visible: boolean;
  onClose: () => void;
  onAddStory: (storyData: {
    uri: string;
    type: 'photo' | 'video';
    timestamp: number;
    sticker?: string;
  }) => void;
}

export const AddStoryModal: React.FC<AddStoryModalProps> = ({
  visible,
  onClose,
  onAddStory,
}) => {
  const [pendingStory, setPendingStory] = useState<{
    uri: string;
    type: 'photo' | 'video';
  } | null>(null);
  const [selectedSticker, setSelectedSticker] = useState('');
  const stickers = ['❤️', '😍', '🔥', '✨', '🌹', '💋'];

  const requestCameraPermission = async () => {
    if (Platform.OS === 'android') {
      try {
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.CAMERA,
          {
            title: 'Camera Permission',
            message: 'App needs access to your camera to take photos',
            buttonNeutral: 'Ask Me Later',
            buttonNegative: 'Cancel',
            buttonPositive: 'OK',
          },
        );
        return granted === PermissionsAndroid.RESULTS.GRANTED;
      } catch (err) {
        console.warn(err);
        return false;
      }
    }
    return true;
  };

  const handleCamera = async () => {
    const hasPermission = await requestCameraPermission();
    if (!hasPermission) {
      Alert.alert(
        'Permission Denied',
        'Camera permission is required to take photos',
      );
      return;
    }

    const options: CameraOptions = {
      mediaType: 'photo',
      quality: 1,
      saveToPhotos: true,
    };

    launchCamera(options, (response: ImagePickerResponse) => {
      if (response.didCancel) {
        console.log('User cancelled camera');
      } else if (response.errorCode) {
        Alert.alert('Error', response.errorMessage || 'Failed to open camera');
      } else if (response.assets && response.assets.length > 0) {
        const asset = response.assets[0];
        if (asset.uri) {
          setPendingStory({ uri: asset.uri, type: 'photo' });
        }
      }
    });
  };

  const handleVideo = async () => {
    const hasPermission = await requestCameraPermission();
    if (!hasPermission) {
      Alert.alert(
        'Permission Denied',
        'Camera permission is required to record videos',
      );
      return;
    }

    const options: CameraOptions = {
      mediaType: 'video',
      videoQuality: 'high',
      durationLimit: 30,
      saveToPhotos: true,
    };

    launchCamera(options, (response: ImagePickerResponse) => {
      if (response.didCancel) {
        console.log('User cancelled video recording');
      } else if (response.errorCode) {
        Alert.alert('Error', response.errorMessage || 'Failed to record video');
      } else if (response.assets && response.assets.length > 0) {
        const asset = response.assets[0];
        if (asset.uri) {
          setPendingStory({ uri: asset.uri, type: 'video' });
        }
      }
    });
  };

  const handleGallery = () => {
    const options: CameraOptions = {
      mediaType: 'mixed',
      quality: 1,
    };

    launchImageLibrary(options, (response: ImagePickerResponse) => {
      if (response.didCancel) {
        console.log('User cancelled gallery picker');
      } else if (response.errorCode) {
        Alert.alert('Error', response.errorMessage || 'Failed to open gallery');
      } else if (response.assets && response.assets.length > 0) {
        const asset = response.assets[0];
        if (asset.uri) {
          const type = asset.type?.includes('video') ? 'video' : 'photo';
          setPendingStory({ uri: asset.uri, type });
        }
      }
    });
  };

  const handleAddStory = () => {
    if (pendingStory) {
      onAddStory({ ...pendingStory, timestamp: Date.now(), sticker: selectedSticker });
      Alert.alert('Success', 'Story added!');
      closeModal();
    }
  };

  const closeModal = () => {
    setPendingStory(null);
    setSelectedSticker('');
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={closeModal}
    >
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Add Story</Text>
            <TouchableOpacity onPress={closeModal}>
              <Icon name="close" size={28} color="#000" />
            </TouchableOpacity>
          </View>

          <View style={styles.previewContainer}>
            {pendingStory && (
              <>
                <Image
                  source={{ uri: pendingStory.uri }}
                  style={styles.imagePreview}
                  resizeMode="cover"
                />
                {selectedSticker ? (
                  <Text style={styles.previewSticker}>{selectedSticker}</Text>
                ) : null}
              </>
            )}

            <View style={styles.stickerContainer}>
              {stickers.map((sticker) => (
                <TouchableOpacity
                  key={sticker}
                  onPress={() => setSelectedSticker(sticker)}
                  style={[
                    styles.stickerButton,
                    selectedSticker === sticker && styles.selectedSticker,
                  ]}
                >
                  <Text style={styles.sticker}>{sticker}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={styles.optionsContainer}>
            <TouchableOpacity style={styles.option} onPress={handleCamera}>
              <LinearGradient
                colors={['#FF6B9D', '#FF1493']}
                style={styles.optionIcon}
              >
                <Icon name="camera" size={32} color="#FFF" />
              </LinearGradient>
              <Text style={styles.optionText}>Take Photo</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.option} onPress={handleVideo}>
              <LinearGradient
                colors={['#9C27B0', '#E91E63']}
                style={styles.optionIcon}
              >
                <Icon name="videocam" size={32} color="#FFF" />
              </LinearGradient>
              <Text style={styles.optionText}>Record Video</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.option} onPress={handleGallery}>
              <LinearGradient
                colors={['#2196F3', '#00BCD4']}
                style={styles.optionIcon}
              >
                <Icon name="images" size={32} color="#FFF" />
              </LinearGradient>
              <Text style={styles.optionText}>Choose from Gallery</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            onPress={handleAddStory}
            style={styles.addStoryButton}
          >
            <Text style={styles.addStoryButtonText}>Add to Story</Text>
          </TouchableOpacity>

          <View style={styles.infoSection}>
            <Icon name="information-circle-outline" size={20} color="#666" />
            <Text style={styles.infoText}>
              Stories disappear after 24 hours
            </Text>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#FFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 30,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#000',
  },
  previewContainer: {
    position: 'relative',
    height: 300,
    marginBottom: 20,
  },
  imagePreview: {
    width: '100%',
    height: '100%',
    borderRadius: 15,
  },
  previewSticker: {
    position: 'absolute',
    top: 25,
    left: 20,
    fontSize: 64,
    textShadowColor: 'rgba(0,0,0,0.35)',
    textShadowOffset: { width: 1, height: 2 },
    textShadowRadius: 4,
  },
  stickerContainer: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  stickerButton: {
    padding: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  selectedSticker: {
    borderColor: '#FF1493',
  },
  sticker: {
    fontSize: 18,
  },
  optionsContainer: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    gap: 15,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 15,
    backgroundColor: '#F8F8F8',
    borderRadius: 15,
  },
  optionIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 15,
  },
  optionText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#000',
  },
  addStoryButton: {
    backgroundColor: '#FF1493',
    borderRadius: 15,
    paddingVertical: 12,
    marginHorizontal: 20,
    alignItems: 'center',
    marginTop: 10,
  },
  addStoryButtonText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#FFF',
  },
  infoSection: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 10,
    gap: 8,
  },
  infoText: {
    fontSize: 13,
    color: '#666',
  },
});
