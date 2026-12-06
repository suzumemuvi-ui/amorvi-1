import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  StatusBar,
  Alert,
  ScrollView,
  Image,
  SafeAreaView,
  Modal,
  TextInput,
  Animated,
  Platform,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import { addInterestedProfile } from '../data/amorviRelationshipState';
import { FeedPost, User } from '../types';

interface StoryItem {
  id: string;
  author: string;
  avatar: string;
  imageUrl: string;
  caption: string;
  createdAt: number;
  isOwn?: boolean;
}

const SAMPLE_STORY_IMAGES = [
  'https://picsum.photos/800/1200?random=401',
  'https://picsum.photos/800/1200?random=402',
  'https://picsum.photos/800/1200?random=403',
];

const initialStories: StoryItem[] = [
  {
    id: 'story-1',
    author: 'Emily',
    avatar: 'https://picsum.photos/200/200?random=101',
    imageUrl: 'https://picsum.photos/800/1200?random=101',
    caption: 'Golden hour coffee run ✨',
    createdAt: Date.now() - 1000 * 60 * 45,
  },
  {
    id: 'story-2',
    author: 'Noah',
    avatar: 'https://picsum.photos/200/200?random=202',
    imageUrl: 'https://picsum.photos/800/1200?random=202',
    caption: 'Trail views today',
    createdAt: Date.now() - 1000 * 60 * 120,
  },
];

const homeFeedSeed: FeedPost[] = [
  {
    id: 'post-1',
    user: {
      id: 'p1',
      name: 'Emily',
      age: 24,
      bio: 'Travel • Coffee • Photography',
      images: ['https://picsum.photos/800/1000?random=101'],
      distance: 1.4,
      city: 'Downtown',
      interests: ['Travel', 'Coffee', 'Photography'],
    },
    text: 'Sunrise walk + espresso before the day starts. ☕️',
    mediaUrl: 'https://picsum.photos/800/1000?random=101',
    mediaType: 'photo',
    likes: 236,
    likedByCurrentUser: false,
    comments: [{ id: 'c1', author: 'Mia', text: 'This is gorgeous 😍' }],
  },
  {
    id: 'post-2',
    user: {
      id: 'p2',
      name: 'Noah',
      age: 27,
      bio: 'Weekend adventures and good playlists',
      images: ['https://picsum.photos/800/1000?random=202'],
      distance: 1.8,
      city: 'Old Town',
      interests: ['Hiking', 'Music', 'Travel'],
    },
    text: 'That view was worth the climb. Perfect spot for a quick reset.',
    mediaUrl: 'https://picsum.photos/800/1000?random=202',
    mediaType: 'photo',
    likes: 412,
    likedByCurrentUser: true,
    comments: [{ id: 'c2', author: 'Lina', text: 'This should be on a postcard' }],
  },
  {
    id: 'post-3',
    user: {
      id: 'p3',
      name: 'Ava',
      age: 25,
      bio: 'Street food and city nights',
      images: ['https://picsum.photos/800/1000?random=303'],
      distance: 2.1,
      city: 'Riverfront',
      interests: ['Food', 'Nightlife', 'Design'],
    },
    text: 'Quick reel from tonight’s walk-around. Best city lights are the quiet ones.',
    mediaUrl: 'https://picsum.photos/800/1000?random=303',
    mediaType: 'video',
    likes: 189,
    likedByCurrentUser: false,
    comments: [{ id: 'c3', author: 'Sam', text: 'Mood' }],
  },
];

const HomeScreen = ({ navigation }: { navigation?: any }) => {
  const [posts, setPosts] = useState<FeedPost[]>(homeFeedSeed);
  const [stories, setStories] = useState<StoryItem[]>(initialStories);
  const [showAddStoryModal, setShowAddStoryModal] = useState(false);
  const [storyMediaUrl, setStoryMediaUrl] = useState(SAMPLE_STORY_IMAGES[0]);
  const [storyCaption, setStoryCaption] = useState('');
  const [viewingStory, setViewingStory] = useState<StoryItem | null>(null);

  const [activeCommentPostId, setActiveCommentPostId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState('');
  const likeAnimations = useRef<{ [key: string]: Animated.Value }>({});
  const commentModalScale = useRef(new Animated.Value(0)).current;

  const openAddStory = () => {
    setStoryMediaUrl(SAMPLE_STORY_IMAGES[0]);
    setStoryCaption('');
    setShowAddStoryModal(true);
  };

  const handlePublishStory = () => {
    const trimmedUrl = storyMediaUrl.trim();
    if (!trimmedUrl) {
      Alert.alert('Missing Photo', 'Please enter or select a photo URL for your story.');
      return;
    }

    const newStory: StoryItem = {
      id: `story-${Date.now()}`,
      author: 'You',
      avatar: trimmedUrl,
      imageUrl: trimmedUrl,
      caption: storyCaption.trim() || 'Shared a moment ✨',
      createdAt: Date.now(),
      isOwn: true,
    };

    setStories(prev => [newStory, ...prev]);
    setShowAddStoryModal(false);
    setStoryCaption('');
    Alert.alert('Story Posted', 'Your story is now live for 24 hours!');
  };

  const handleLike = (postId: string) => {
    if (!likeAnimations.current[postId]) {
      likeAnimations.current[postId] = new Animated.Value(1);
    }

    Animated.sequence([
      Animated.timing(likeAnimations.current[postId], {
        toValue: 1.2,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.timing(likeAnimations.current[postId], {
        toValue: 1,
        duration: 100,
        useNativeDriver: true,
      }),
    ]).start();

    setPosts(prev =>
      prev.map(post => {
        if (post.id !== postId) {
          return post;
        }

        const likedByCurrentUser = !post.likedByCurrentUser;

        return {
          ...post,
          likedByCurrentUser,
          likes: Math.max(0, post.likes + (likedByCurrentUser ? 1 : -1)),
        };
      }),
    );
  };

  const handleComment = (post: FeedPost) => {
    setActiveCommentPostId(post.id);
    setCommentDraft('');
    commentModalScale.setValue(0);
    Animated.spring(commentModalScale, {
      toValue: 1,
      useNativeDriver: true,
    }).start();
  };

  const submitComment = () => {
    if (!activeCommentPostId || !commentDraft.trim()) {
      return;
    }

    setPosts(prev =>
      prev.map(post => {
        if (post.id !== activeCommentPostId) {
          return post;
        }

        return {
          ...post,
          comments: [
            ...post.comments,
            {
              id: `${activeCommentPostId}-comment-${Date.now()}`,
              author: 'You',
              text: commentDraft.trim(),
            },
          ],
        };
      }),
    );

    setCommentDraft('');
    setActiveCommentPostId(null);
    Animated.timing(commentModalScale, {
      toValue: 0,
      duration: 200,
      useNativeDriver: true,
    }).start();
  };

  const handleInterested = (user: User) => {
    addInterestedProfile({
      id: user.id,
      name: user.name,
      age: user.age,
      bio: user.bio ?? 'Nearby match',
      images: user.images ?? [],
      city: user.city ?? 'Nearby',
      distance: user.distance ?? 1.4,
      interests: user.interests ?? ['Travel'],
    });

    Alert.alert('Added to Interested', `${user.name} is now in your Amorvi shortlist.`);
  };

  return (
    <LinearGradient
      colors={['#2E103C', '#180B28', '#220E36']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.gradientBackground}
    >
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />

        <View style={styles.header}>
          <View>
            <Text style={styles.headerLabel}>Amorvi</Text>
            <Text style={styles.headerTitle}>Discover</Text>
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity
              style={styles.headerBadge}
              onPress={openAddStory}
              activeOpacity={0.8}
              accessibilityLabel="Add story"
            >
              <Icon name="add" size={22} color="#FFF" />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.notificationButton}
              onPress={() => navigation?.navigate('Notifications')}
              activeOpacity={0.85}
            >
              <Icon name="notifications" size={20} color="#FFF" />
              <View style={styles.notificationDot}>
                <Text style={styles.notificationDotText}>8</Text>
              </View>
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.feedContent} showsVerticalScrollIndicator={false}>
          {/* Stories Strip */}
          <View style={styles.storiesSection}>
            <View style={styles.storiesHeaderRow}>
              <Text style={styles.storiesHeading}>Stories</Text>
              <View style={styles.expiryPill}>
                <Icon name="time-outline" size={13} color="rgba(255,255,255,0.8)" />
                <Text style={styles.expiryPillText}>Expires after 24 hours</Text>
              </View>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.storiesRow}
            >
              <TouchableOpacity style={styles.storyItem} onPress={openAddStory} activeOpacity={0.8}>
                <LinearGradient
                  colors={['#FF7EB9', '#FF2E93']}
                  style={styles.addStoryCircle}
                >
                  <Icon name="add" size={28} color="#FFF" />
                </LinearGradient>
                <Text style={styles.storyLabel} numberOfLines={1}>Your Story</Text>
              </TouchableOpacity>

              {stories.map(item => (
                <TouchableOpacity
                  key={item.id}
                  style={styles.storyItem}
                  onPress={() => setViewingStory(item)}
                  activeOpacity={0.85}
                >
                  <LinearGradient
                    colors={['#FF2E93', '#8B5CF6']}
                    style={styles.storyRing}
                  >
                    <Image source={{ uri: item.avatar }} style={styles.storyAvatar} />
                  </LinearGradient>
                  <Text style={styles.storyLabel} numberOfLines={1}>
                    {item.author}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>

          {/* Feed Posts */}
          {posts.map(post => (
            <View key={post.id} style={styles.postCard}>
              <View style={styles.postHeader}>
                <Image source={{ uri: post.user.images[0] }} style={styles.avatar} />

                <View style={styles.userMeta}>
                  <Text style={styles.userName}>
                    {post.user.name}, {post.user.age}
                  </Text>
                  <Text style={styles.userDistance}>
                    {post.user.city ?? 'Nearby'} • {post.user.distance ?? 1.4} km
                  </Text>
                </View>

                <TouchableOpacity style={styles.interestedButton} onPress={() => handleInterested(post.user)}>
                  <Text style={styles.interestedButtonText}>💗 Interested</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.postText}>{post.text}</Text>

              <Image source={{ uri: post.mediaUrl }} style={styles.media} resizeMode="cover" />

              <View style={styles.actionRow}>
                <TouchableOpacity style={styles.actionButton} onPress={() => handleLike(post.id)}>
                  <Animated.View
                    style={{
                      transform: [{ scale: likeAnimations.current[post.id] || new Animated.Value(1) }],
                    }}
                  >
                    <Icon
                      name={post.likedByCurrentUser ? 'heart' : 'heart-outline'}
                      size={22}
                      color={post.likedByCurrentUser ? '#FF4D8D' : '#fff'}
                    />
                  </Animated.View>
                  <Text style={styles.actionText}>{post.likes}</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.actionButton} onPress={() => handleComment(post)}>
                  <Icon name="chatbubble-outline" size={20} color="#fff" />
                  <Text style={styles.actionText}>{post.comments.length}</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.commentBox}>
                <Text style={styles.commentAuthor}>{post.comments[0]?.author ?? 'Amorvi'}:</Text>
                <Text style={styles.commentText}> {post.comments[0]?.text ?? 'Looks amazing.'}</Text>
              </View>
            </View>
          ))}
        </ScrollView>

        {/* Add Story Modal */}
        <Modal
          visible={showAddStoryModal}
          animationType="slide"
          transparent={true}
          onRequestClose={() => setShowAddStoryModal(false)}
        >
          <View style={styles.storyModalBackdrop}>
            <View style={styles.storyModalCard}>
              <View style={styles.storyModalHeader}>
                <Text style={styles.modalTitle}>Create a Story</Text>
                <TouchableOpacity onPress={() => setShowAddStoryModal(false)}>
                  <Icon name="close" size={24} color="#FFF" />
                </TouchableOpacity>
              </View>

              <Text style={styles.fieldLabel}>Quick Pick Photo</Text>
              <View style={styles.presetRow}>
                {SAMPLE_STORY_IMAGES.map((imgUrl, idx) => {
                  const selected = storyMediaUrl === imgUrl;
                  return (
                    <TouchableOpacity
                      key={imgUrl}
                      onPress={() => setStoryMediaUrl(imgUrl)}
                      style={[styles.presetThumbWrap, selected && styles.presetThumbSelected]}
                    >
                      <Image source={{ uri: imgUrl }} style={styles.presetThumb} />
                      <Text style={styles.presetLabel}>#{idx + 1}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.fieldLabel}>Photo URL</Text>
              <TextInput
                style={styles.storyInput}
                placeholder="https://..."
                placeholderTextColor="rgba(255,255,255,0.4)"
                value={storyMediaUrl}
                onChangeText={setStoryMediaUrl}
                autoCapitalize="none"
              />

              <Text style={styles.fieldLabel}>Caption</Text>
              <TextInput
                style={styles.storyInput}
                placeholder="What's on your mind?"
                placeholderTextColor="rgba(255,255,255,0.4)"
                value={storyCaption}
                onChangeText={setStoryCaption}
                maxLength={120}
              />

              <TouchableOpacity onPress={handlePublishStory} activeOpacity={0.85}>
                <LinearGradient
                  colors={['#FF2E93', '#8B5CF6']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.submitButton}
                >
                  <Text style={styles.submitButtonText}>Share Story</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* Story Viewer Modal */}
        <Modal
          visible={!!viewingStory}
          animationType="fade"
          transparent={true}
          onRequestClose={() => setViewingStory(null)}
        >
          <View style={styles.viewerBackdrop}>
            {viewingStory && (
              <View style={styles.viewerContainer}>
                <Image source={{ uri: viewingStory.imageUrl }} style={styles.viewerImage} resizeMode="cover" />
                <View style={styles.viewerTopBar}>
                  <View style={styles.viewerAuthorRow}>
                    <Image source={{ uri: viewingStory.avatar }} style={styles.viewerAvatar} />
                    <Text style={styles.viewerAuthor}>{viewingStory.author}</Text>
                  </View>
                  <TouchableOpacity onPress={() => setViewingStory(null)} style={styles.viewerCloseBtn}>
                    <Icon name="close" size={24} color="#FFF" />
                  </TouchableOpacity>
                </View>
                <View style={styles.viewerCaptionBox}>
                  <Text style={styles.viewerCaption}>{viewingStory.caption}</Text>
                </View>
              </View>
            )}
          </View>
        </Modal>

        {/* Comment Modal */}
        {activeCommentPostId && (
          <Modal
            animationType="fade"
            transparent={true}
            visible={!!activeCommentPostId}
            onRequestClose={() => setActiveCommentPostId(null)}
          >
            <View style={styles.modalContainer}>
              <Animated.View
                style={[
                  styles.modalContent,
                  {
                    transform: [{ scale: commentModalScale }],
                    opacity: commentModalScale,
                  },
                ]}
              >
                <Text style={styles.modalTitle}>Leave a Comment</Text>

                <TextInput
                  style={styles.commentInput}
                  placeholder="Write a comment..."
                  placeholderTextColor="#999"
                  value={commentDraft}
                  onChangeText={setCommentDraft}
                  multiline
                />

                <TouchableOpacity style={styles.submitButton} onPress={submitComment}>
                  <Text style={styles.submitButtonText}>Post Comment</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.closeButton} onPress={() => setActiveCommentPostId(null)}>
                  <Text style={styles.closeButtonText}>Close</Text>
                </TouchableOpacity>
              </Animated.View>
            </View>
          </Modal>
        )}
      </SafeAreaView>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  gradientBackground: {
    flex: 1,
  },
  container: {
    flex: 1,
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
  },
  header: {
    paddingTop: 12,
    paddingBottom: 14,
    paddingHorizontal: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerLabel: {
    color: '#FF9DBF',
    fontSize: 13,
    fontWeight: '600',
  },
  headerTitle: {
    color: '#fff',
    fontSize: 24,
    fontWeight: '800',
  },
  headerBadge: {
    backgroundColor: 'rgba(255, 46, 147, 0.25)',
    borderRadius: 14,
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#FF2F7D',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  notificationButton: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  notificationDot: {
    position: 'absolute',
    top: -5,
    right: -5,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#FF2F7D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  notificationDotText: {
    color: '#FFF',
    fontSize: 10,
    fontWeight: '900',
  },
  storiesSection: {
    marginBottom: 18,
  },
  storiesHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  storiesHeading: {
    color: '#FFF',
    fontSize: 18,
    fontWeight: '700',
  },
  expiryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  expiryPillText: {
    color: 'rgba(255, 255, 255, 0.82)',
    fontSize: 11,
    fontWeight: '600',
  },
  storiesRow: {
    paddingHorizontal: 20,
    gap: 14,
  },
  storyItem: {
    alignItems: 'center',
    width: 72,
  },
  addStoryCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
    shadowColor: '#FF2E93',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
  },
  storyRing: {
    width: 66,
    height: 66,
    borderRadius: 33,
    padding: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  storyAvatar: {
    width: '100%',
    height: '100%',
    borderRadius: 31,
    borderWidth: 2,
    borderColor: '#180B28',
  },
  storyLabel: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '600',
  },
  feedContent: {
    paddingBottom: 96,
  },
  postCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    padding: 16,
    marginHorizontal: 20,
    marginBottom: 20,
  },
  postHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginRight: 12,
  },
  userMeta: {
    flex: 1,
  },
  userName: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  userDistance: {
    color: 'rgba(255,255,255,0.65)',
    fontSize: 12,
    marginTop: 2,
  },
  interestedButton: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 99, 162, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255, 117, 177, 0.45)',
  },
  interestedButtonText: {
    color: '#FF9DBF',
    fontSize: 11,
    fontWeight: '700',
  },
  postText: {
    color: '#f2f2f2',
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 12,
  },
  media: {
    width: '100%',
    height: 360,
    borderRadius: 18,
    marginBottom: 12,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    marginBottom: 12,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
  },
  actionText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  commentBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  commentAuthor: {
    color: '#FF9DBF',
    fontWeight: '700',
    fontSize: 12,
  },
  commentText: {
    color: '#efefef',
    fontSize: 12,
    flexShrink: 1,
  },
  storyModalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
  },
  storyModalCard: {
    backgroundColor: '#210D35',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    padding: 20,
    paddingBottom: 32,
  },
  storyModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  fieldLabel: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 8,
  },
  presetRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
  },
  presetThumbWrap: {
    width: 68,
    height: 86,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  presetThumbSelected: {
    borderColor: '#FF2E93',
  },
  presetThumb: {
    width: '100%',
    height: '100%',
  },
  presetLabel: {
    position: 'absolute',
    bottom: 4,
    right: 6,
    color: '#FFF',
    fontSize: 11,
    fontWeight: '700',
  },
  storyInput: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: '#FFF',
    fontSize: 14,
    marginBottom: 14,
  },
  viewerBackdrop: {
    flex: 1,
    backgroundColor: '#090311',
  },
  viewerContainer: {
    flex: 1,
    justifyContent: 'space-between',
  },
  viewerImage: {
    ...StyleSheet.absoluteFillObject,
  },
  viewerTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 54,
    paddingHorizontal: 18,
  },
  viewerAuthorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(0,0,0,0.45)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  viewerAvatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
  },
  viewerAuthor: {
    color: '#FFF',
    fontWeight: '700',
    fontSize: 14,
  },
  viewerCloseBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewerCaptionBox: {
    margin: 20,
    marginBottom: 36,
    padding: 16,
    borderRadius: 16,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  viewerCaption: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
  },
  modalContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
  },
  modalContent: {
    width: '90%',
    backgroundColor: '#1e1e1e',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
  },
  modalTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
  },
  commentInput: {
    width: '100%',
    maxHeight: 120,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 12,
    padding: 12,
    color: '#fff',
    fontSize: 14,
    marginBottom: 16,
  },
  submitButton: {
    width: '100%',
    paddingVertical: 13,
    borderRadius: 14,
    backgroundColor: '#FF4D8D',
    alignItems: 'center',
    marginBottom: 12,
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  closeButton: {
    width: '100%',
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
  },
  closeButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '500',
  },
});

export default HomeScreen;