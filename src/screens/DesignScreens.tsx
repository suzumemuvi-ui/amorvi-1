import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, ScrollView, TextInput, Dimensions, Alert, Modal, ActivityIndicator, StatusBar } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import LinearGradient from 'react-native-linear-gradient';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContextV2';
import { buildApiUrl } from '../config/api';
import { realtimeService } from '../services/realtimeService';
import { apiRequest } from '../services/apiClient';
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';
import Video from 'react-native-video';
import { getDeviceLocation } from '../services/deviceLocation';
import { requestStoryCameraPermissions } from '../services/storyPermissions';
import { useLanguage } from '../context/LanguageContext';
import { useFocusEffect } from '@react-navigation/native';

const { width } = Dimensions.get('window');
const pink = '#f20b5f';
const purple = '#6f2635';
const STORY_LIFETIME_MS = 24 * 60 * 60 * 1000;
const getStoryExpiry = (story: any) => {
  const explicitExpiry = Date.parse(story?.expiresAt ?? '');
  if (Number.isFinite(explicitExpiry)) return explicitExpiry;
  const createdAt = Date.parse(story?.createdAt ?? '');
  return Number.isFinite(createdAt) ? createdAt + STORY_LIFETIME_MS : 0;
};
const photos = {
  emily: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=700&q=85',
  sara: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=700&q=85',
  mia: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=700&q=85',
  lina: 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=700&q=85',
  alex: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=700&q=85',
  marko: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=700&q=85',
  mohamed: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=700&q=85',
};
const people = [
  ['Emily', 'New match! Say hello', '2m', photos.emily], ['Sara', 'Hey! How are you? 😊', '10m', photos.sara],
  ['Alex', "Let's grab coffee sometime ☕", '1h', photos.alex], ['Marko', 'See you at the event!', '3h', photos.marko],
  ['Lina', 'Sent you a photo  ▧', 'Yesterday', photos.lina], ['Derya', 'Sounds good!', 'Yesterday', photos.mia], ['Can', 'You: Thank you! ✓✓', '2d', photos.marko],
];

function usePalette() { const { dark, toggleTheme } = useTheme(); const { t } = useLanguage(); return { dark, toggleTheme, t, bg: dark ? '#07131d' : '#fff', surface: dark ? '#10202d' : '#f4f6f9', text: dark ? '#f8f9fc' : '#111318', muted: dark ? '#c8b9bc' : '#52627b', line: dark ? '#243744' : '#e7eaf0' }; }
function Header({ title, back, navigation, action = true }: any) { const p = usePalette(); return <View style={s.header}>{back ? <TouchableOpacity hitSlop={10} onPress={() => navigation.goBack()}><Icon name="chevron-back" size={28} color={p.text}/></TouchableOpacity> : <View style={{ width: 28 }}/>}<Text numberOfLines={1} style={[s.headerTitle,{color:p.text}]}>{p.t(title)}</Text>{action ? <TouchableOpacity hitSlop={10} onPress={p.toggleTheme}><Icon name={p.dark ? 'sunny-outline' : 'moon-outline'} size={23} color={p.text}/></TouchableOpacity> : <View style={{width:28}}/>}</View> }
function Search({ placeholder, value, onChangeText }: {placeholder:string; value?: string; onChangeText?: (value:string)=>void}) { const p=usePalette(); return <View style={[s.search,{backgroundColor:p.surface,borderColor:p.line}]}><Icon name="search-outline" size={18} color={p.muted}/><TextInput value={value} onChangeText={onChangeText} placeholder={p.t(placeholder)} placeholderTextColor={p.muted} style={[s.searchInput,{color:p.text}]}/>{value ? <TouchableOpacity onPress={()=>onChangeText?.('')}><Icon name="close-circle" size={17} color={p.muted}/></TouchableOpacity> : null}</View> }
function Avatar({ uri, size = 52, online = false }: any) { return <View><Image source={{uri}} style={{width:size,height:size,borderRadius:size/2,borderWidth:2,borderColor:pink}}/>{online && <View style={[s.online,{left:size-15,top:size-15}]}/>}</View> }
function Pill({label, active, onPress, color=pink}:any) { const p=usePalette(); return <TouchableOpacity onPress={onPress} style={[s.pill,{backgroundColor:active?color:p.surface,borderColor:active?color:p.line}]}><Text style={[s.pillText,{color:active?'#fff':p.text}]}>{p.t(label)}</Text></TouchableOpacity> }
function StoryRow() { const p=usePalette(); return <View style={s.stories}>{[['Emily',photos.emily],['Sara',photos.sara],['Mia',photos.mia],['Lina',photos.lina]].map(([name,uri],i)=><View key={name} style={s.story}><Avatar uri={uri} size={63} online={i===1}/><Text style={[s.storyName,{color:p.text}]}>{name}</Text>{i===0&&<Text style={s.newBadge}>New</Text>}</View>)}</View> }

export function HomeDesignScreen({navigation}:any) {
  const p = usePalette();
  const { token, user } = useAuth();
  const [feed, setFeed] = useState('For You');
  const [posts, setPosts] = useState<any[]>([]);
  const [caption, setCaption] = useState('');
  const [creating, setCreating] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [loading, setLoading] = useState(true);
  const [stories, setStories] = useState<any[]>([]);
  const [viewingStory, setViewingStory] = useState<any | null>(null);
  const [showStoryOptions, setShowStoryOptions] = useState(false);
  const [storyDraft, setStoryDraft] = useState<{uri:string;type:string;base64?:string;isVideo:boolean}|null>(null);
  const [storySticker, setStorySticker] = useState('');
  const [savingStory, setSavingStory] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const knownNotificationIds = useRef(new Set<string>());
  const liveUnreadNotificationIds = useRef(new Set<string>());
  const activeAccountId = useRef(user?.id);

  useEffect(() => {
    const now = Date.now();
    const activeStories = stories.filter((story:any) => getStoryExpiry(story) > now);
    if (activeStories.length !== stories.length) setStories(activeStories);

    if (viewingStory && getStoryExpiry(viewingStory) <= now) setViewingStory(null);

    const nextExpiry = activeStories.reduce(
      (soonest:number, story:any) => Math.min(soonest, getStoryExpiry(story)),
      Number.POSITIVE_INFINITY,
    );
    if (!Number.isFinite(nextExpiry)) return undefined;

    const timeout = setTimeout(() => {
      const expiryTime = Date.now();
      setStories(current => current.filter((story:any) => getStoryExpiry(story) > expiryTime));
      setViewingStory((current:any) => current && getStoryExpiry(current) <= expiryTime ? null : current);
    }, Math.max(0, nextExpiry - now));

    return () => clearTimeout(timeout);
  }, [stories, viewingStory]);

  useEffect(() => {
    if (activeAccountId.current === user?.id) return;
    activeAccountId.current = user?.id;
    setPosts([]);
    setStories([]);
    setCaption('');
    setShowCreate(false);
    setLoading(true);
  }, [user?.id]);

  const loadUnreadNotifications = useCallback(async () => {
    if (!token) return;
    try {
      const result = await apiRequest<{unread?: number; notifications?: Array<{id:string}>}>(token, '/notifications');
      const loadedIds = new Set((result.notifications ?? []).map(item => item.id));
      const liveNotificationsNotInResponse = [...liveUnreadNotificationIds.current].filter(id => !loadedIds.has(id)).length;
      loadedIds.forEach(id => liveUnreadNotificationIds.current.delete(id));
      loadedIds.forEach(id => knownNotificationIds.current.add(id));
      setUnreadNotifications((Number(result.unread) || 0) + liveNotificationsNotInResponse);
    } catch (error: any) {
      console.warn('Could not load notification count:', error?.message);
    }
  }, [token]);

  useFocusEffect(useCallback(() => {
    loadUnreadNotifications();
    return undefined;
  }, [loadUnreadNotifications]));

  useEffect(() => realtimeService.onNotification(notification => {
    if (notification.id && knownNotificationIds.current.has(notification.id)) return;
    if (notification.id) {
      knownNotificationIds.current.add(notification.id);
      if (!notification.read) liveUnreadNotificationIds.current.add(notification.id);
    }
    setUnreadNotifications(count => count + 1);
  }), []);

  const loadFeed = useCallback(async () => {
    if (!token) return;
    const requestedAccountId = user?.id;
    try {
      const result = await apiRequest<{posts?: any[]}>(token, '/feed');
      if (activeAccountId.current !== requestedAccountId) return;
      setPosts(result.posts ?? []);
    } catch (error: any) {
      if (activeAccountId.current !== requestedAccountId) return;
      Alert.alert('Feed unavailable', error?.message || 'Please try again.');
    } finally {
      if (activeAccountId.current === requestedAccountId) setLoading(false);
    }
  }, [token, user?.id]);

  useEffect(() => { loadFeed(); }, [loadFeed]);

  const loadStories = useCallback(async () => {
    if (!token) return;
    try {
      const result = await apiRequest<{stories?:any[]}>(token, '/stories');
      setStories((result.stories ?? []).filter((story:any) => getStoryExpiry(story) > Date.now()));
    } catch (error: any) {
      console.warn('Could not load stories:', error?.message);
    }
  }, [token]);
  useEffect(() => { loadStories(); }, [loadStories]);

  const acceptStoryMedia = (response:any) => {
    if (response.didCancel) return;
    const asset = response.assets?.[0];
    if (response.errorCode || !asset?.uri) {
      Alert.alert('Could not add story', response.errorMessage || 'Please choose a photo or video.');
      return;
    }
    const isVideo = asset.type?.startsWith('video/') || typeof asset.duration === 'number';
    const maxBytes = 12 * 1024 * 1024;
    if (asset.fileSize && asset.fileSize > maxBytes) {
      Alert.alert('Video is too large', 'Choose a video under 12 MB so it can upload as a story.');
      return;
    }
    setStoryDraft({uri:asset.uri,type:asset.type||(isVideo?'video/mp4':'image/jpeg'),base64:asset.base64,isVideo});
    setStorySticker('');
    setShowStoryOptions(false);
  };
  const createStory = () => setShowStoryOptions(true);
  const launchStoryAction = (action:()=>void) => {
    setShowStoryOptions(false);
    setTimeout(action,250);
  };
  const takeStoryPhoto = async () => {
    if (await requestStoryCameraPermissions()) launchCamera({mediaType:'photo',includeBase64:true,maxWidth:900,maxHeight:1600,quality:0.6},acceptStoryMedia);
  };
  const recordStoryVideo = async () => {
    if (await requestStoryCameraPermissions(true)) launchCamera({mediaType:'video',durationLimit:15,videoQuality:'low',formatAsMp4:true},acceptStoryMedia);
  };
  const importStoryMedia = () => launchImageLibrary({mediaType:'mixed',selectionLimit:1,includeBase64:true,maxWidth:900,maxHeight:1600,quality:0.6,videoQuality:'low',formatAsMp4:true},acceptStoryMedia);

  const saveStory = async () => {
    if (!token || !storyDraft || savingStory) return;
    setSavingStory(true);
    try {
      let base64=storyDraft.base64;
      if (!base64) {
        const response=await fetch(storyDraft.uri);
        const blob=await response.blob();
        const dataUrl=await new Promise<string>((resolve,reject)=>{
          const reader=new FileReader();
          reader.onerror=()=>reject(new Error('Could not read this video. Try importing another file.'));
          reader.onloadend=()=>typeof reader.result==='string'?resolve(reader.result):reject(new Error('Could not read this video.'));
          reader.readAsDataURL(blob);
        });
        const separator=dataUrl.indexOf(',');
        base64=dataUrl.slice(separator+1);
      }
      if (base64.length > 18_000_000) throw new Error('This media is too large to upload as a story. Choose a shorter video.');
      const mediaUrl=`data:${storyDraft.type};base64,${base64}`;
      await apiRequest(token, '/stories', {method:'POST',body:JSON.stringify({mediaUrl,sticker:storySticker||undefined})});
      setStoryDraft(null);
      setStorySticker('');
      await loadStories();
    } catch (error:any) {
      Alert.alert('Could not add story',error?.message||'Please try again.');
    } finally {
      setSavingStory(false);
    }
  };

  const createPost = async () => {
    const text = caption.trim();
    if (!text || !token) return;
    setCreating(true);
    try {
      const result = await apiRequest<{post?:any}>(token, '/posts', { method: 'POST', body: JSON.stringify({ caption: text, images: [] }) });
      if (!result.post) throw new Error('The server did not return the created post.');
      setPosts(current => [
        {
          ...result.post,
          user,
          likes: 0,
          comments: 0,
          liked: false,
          interested: false,
        },
        ...current.filter(post => post.id !== result.post.id),
      ]);
      setCaption('');
      setShowCreate(false);
    } catch (error: any) {
      Alert.alert('Could not create post', error?.message || 'Please try again.');
    } finally {
      setCreating(false);
    }
  };

  return <View style={homeStyles.container}>
    <LinearGradient
      colors={['#07131d','#0a1721','#07131d','#0a1721','#762333']}
      locations={[0,0.22,0.52,0.78,1]}
      start={{x:0,y:0.05}}
      end={{x:1,y:0.95}}
      style={StyleSheet.absoluteFillObject}
    />
    <View pointerEvents="none" style={homeStyles.ambientGlowLeft}/>
    <View pointerEvents="none" style={homeStyles.ambientGlowRight}/>
    <View pointerEvents="none" style={homeStyles.ambientHearts}>
      <Text style={[homeStyles.floatHeart,{top:90,left:'47%',fontSize:28,opacity:0.18}]}>♥</Text>
      <Text style={[homeStyles.floatHeart,{top:365,right:12,fontSize:55,opacity:0.30}]}>♥</Text>
      <Text style={[homeStyles.floatHeart,{top:630,left:8,fontSize:56,opacity:0.22}]}>♥</Text>
      <Text style={[homeStyles.floatHeart,{top:840,right:28,fontSize:54,opacity:0.18}]}>♥</Text>
    </View>
    <ScrollView contentContainerStyle={homeStyles.homeScroll} showsVerticalScrollIndicator={false}>
      <View style={homeStyles.homeTop}>
        <View style={homeStyles.brand}>
          <Icon name="heart" size={50} color="#ff86a1" />
          <Text style={homeStyles.homeLogo}>Amorvi</Text>
        </View>
        <View style={homeStyles.headerActions}>
          <TouchableOpacity accessibilityLabel={p.t('Create a post')} onPress={()=>{setCaption('');setShowCreate(true);}} style={homeStyles.headerAction}>
            <Icon name="add" size={31} color="#ff547d" />
          </TouchableOpacity>
          <TouchableOpacity accessibilityLabel={p.t('Notifications')} onPress={()=>navigation.navigate('Notifications')} style={homeStyles.headerAction}>
            <Icon name="notifications" size={26} color="#fff" />
            {unreadNotifications > 0 && <View style={homeStyles.notificationBadge}><Text style={homeStyles.notificationBadgeText}>{unreadNotifications > 99 ? '99+' : unreadNotifications}</Text></View>}
          </TouchableOpacity>
        </View>
      </View>

      <View style={homeStyles.storiesHeading}>
        <View>
          <Text style={homeStyles.storiesTitle}>{p.t('Stories')}</Text>
          <View style={homeStyles.headingUnderline}/>
        </View>
        <View style={homeStyles.expiryPill}>
          <Icon name="time-outline" size={17} color="#fff" />
          <Text style={homeStyles.expiryText}>{p.t('Expires after 24 hours')}</Text>
        </View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={homeStyles.homeStories}>
        <TouchableOpacity onPress={createStory} style={homeStyles.story}>
          <LinearGradient colors={['#fff4ef','#e88a82','#d9004f']} style={homeStyles.addStoryRing}>
            <View style={homeStyles.addStoryInner}><Icon name="add" size={44} color="#f20b5f" /></View>
          </LinearGradient>
          <Text style={homeStyles.storyName}>{p.t('Your Story')}</Text>
        </TouchableOpacity>
        {[...new Map(stories.map(item=>[item.user?.id,item])).values()].map((item:any)=>(
          <TouchableOpacity key={item.user.id} onPress={()=>setViewingStory(item)} style={homeStyles.story}>
            <LinearGradient colors={['#ffd2c8','#f04472','#762333']} style={homeStyles.storyAvatarRing}>
              <Avatar uri={item.user.images?.[0]||photos.emily} size={72}/>
            </LinearGradient>
            <Text numberOfLines={1} style={homeStyles.storyName}>{item.user.name}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <View style={homeStyles.feedTabs}>
        {[
          ['people','For You'],
          ['location','Nearby'],
          ['star','Following'],
        ].map(([icon,label])=>(
          <TouchableOpacity key={label} onPress={()=>setFeed(label)} activeOpacity={0.86} style={homeStyles.feedTabWrap}>
            {feed===label ? <LinearGradient colors={['#f04472','#c90049']} style={[homeStyles.feedTab,homeStyles.activeFeedTab]}><Icon name={icon} size={21} color="#fff"/><Text style={homeStyles.feedTabText}>{p.t(label)}</Text></LinearGradient> : <View style={homeStyles.feedTab}><Icon name={icon} size={21} color="#fff"/><Text style={homeStyles.feedTabText}>{p.t(label)}</Text></View>}
          </TouchableOpacity>
        ))}
      </View>

      {loading ? <ActivityIndicator color="#ff6b8f" style={{marginTop:54}}/> : posts.length ? posts.map(post=><FeedCard key={post.id} p={{...p,text:'#fff',muted:'rgba(255,255,255,0.72)',line:'rgba(255,255,255,0.18)',surface:'rgba(75,32,45,0.74)',bg:'rgba(38,26,34,0.96)'}} post={post} onChanged={loadFeed}/>) : (
        <View style={homeStyles.emptyState}>
          <View style={homeStyles.artworkArea}>
            <View style={homeStyles.orbit}/>
            <View style={[homeStyles.photoCard,homeStyles.photoCardBack]}><Icon name="image-outline" size={48} color="#ff91a9"/></View>
            <View style={[homeStyles.photoCard,homeStyles.photoCardFront]}><Icon name="image" size={47} color="#ffc4d2"/><View style={homeStyles.imageMountain}><Icon name="image" size={32} color="#ff6b8f"/></View></View>
            <Text style={homeStyles.artHeartOne}>♥</Text>
            <Text style={homeStyles.artHeartTwo}>♥</Text>
          </View>
          <Text style={homeStyles.emptyTitle}>{p.t('No posts yet')}</Text>
          <Text style={homeStyles.emptyCopy}>{p.t('Create a text post to start the conversation.')}</Text>
          <TouchableOpacity onPress={()=>setShowCreate(true)} activeOpacity={0.88} style={homeStyles.createPostButton}>
            <LinearGradient colors={['#f04472','#c90049','#762333']} start={{x:0,y:0.5}} end={{x:1,y:0.5}} style={homeStyles.createPostGradient} />
            <Icon name="create-outline" size={25} color="#fff" />
            <Text style={homeStyles.createPostText}>{p.t('Create Post')}</Text>
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
    <Modal visible={showCreate} transparent animationType="fade" onRequestClose={()=>setShowCreate(false)}>
      <View style={s.modalBackdrop}><View style={[s.modalCard,homeStyles.createModal]}><Text style={homeStyles.modalTitle}>{p.t('Create a post')}</Text><TextInput value={caption} onChangeText={setCaption} multiline maxLength={500} placeholder={p.t('What would you like to share?')} placeholderTextColor="rgba(255,255,255,0.55)" style={homeStyles.modalInput}/><View style={s.modalActions}><TouchableOpacity onPress={()=>setShowCreate(false)}><Text style={{color:'rgba(255,255,255,0.75)'}}>{p.t('Cancel')}</Text></TouchableOpacity><TouchableOpacity disabled={creating || !caption.trim()} onPress={createPost} style={[homeStyles.modalPostButton,{opacity:creating || !caption.trim()?0.5:1}]}>{creating?<ActivityIndicator color="#fff"/>:<Text style={{color:'#fff',fontWeight:'700'}}>{p.t('Post')}</Text>}</TouchableOpacity></View></View></View>
    </Modal>
    <Modal visible={showStoryOptions} transparent animationType="fade" onRequestClose={()=>setShowStoryOptions(false)}>
      <View style={s.modalBackdrop}><View style={[s.modalCard,homeStyles.createModal]}>
        <Text style={homeStyles.modalTitle}>Add to your story</Text>
        <TouchableOpacity style={homeStyles.storyOption} onPress={()=>launchStoryAction(takeStoryPhoto)}><Icon name="camera-outline" size={23} color="#ff6b8f"/><Text style={homeStyles.storyOptionText}>Take a photo</Text></TouchableOpacity>
        <TouchableOpacity style={homeStyles.storyOption} onPress={()=>launchStoryAction(recordStoryVideo)}><Icon name="videocam-outline" size={23} color="#ff6b8f"/><Text style={homeStyles.storyOptionText}>Record a video</Text></TouchableOpacity>
        <TouchableOpacity style={homeStyles.storyOption} onPress={()=>launchStoryAction(importStoryMedia)}><Icon name="images-outline" size={23} color="#ff6b8f"/><Text style={homeStyles.storyOptionText}>Import photo or video</Text></TouchableOpacity>
        <TouchableOpacity onPress={()=>setShowStoryOptions(false)} style={{alignSelf:'flex-end',padding:8}}><Text style={{color:'#fff'}}>Cancel</Text></TouchableOpacity>
      </View></View>
    </Modal>
    <Modal visible={Boolean(storyDraft)} animationType="slide" onRequestClose={()=>setStoryDraft(null)}>
      <View style={homeStyles.storyEditor}>
        <View style={homeStyles.storyEditorHeader}><TouchableOpacity onPress={()=>setStoryDraft(null)}><Icon name="close" size={27} color="#fff"/></TouchableOpacity><Text style={homeStyles.storyEditorTitle}>Preview story</Text><View style={{width:27}}/></View>
        <View style={homeStyles.storyPreview}>
          {storyDraft?.isVideo ? <Video source={{uri:storyDraft.uri}} style={StyleSheet.absoluteFillObject} resizeMode="cover" controls repeat/> : storyDraft ? <Image source={{uri:storyDraft.uri}} style={StyleSheet.absoluteFillObject} resizeMode="cover"/> : null}
          {!!storySticker&&<View style={homeStyles.storyStickerPreview}><Text style={homeStyles.storyStickerText}>{storySticker}</Text></View>}
        </View>
        <Text style={homeStyles.stickerLabel}>Add a sticker</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={homeStyles.stickerTray}>
          {['💖','✨','🥰','💕','📍 Skopje','😍','❤️‍🔥'].map(sticker=><TouchableOpacity key={sticker} onPress={()=>setStorySticker(current=>current===sticker?'':sticker)} style={[homeStyles.stickerChoice,storySticker===sticker&&homeStyles.stickerChoiceActive]}><Text style={homeStyles.stickerChoiceText}>{sticker}</Text></TouchableOpacity>)}
        </ScrollView>
        <TouchableOpacity disabled={savingStory} onPress={saveStory} style={[homeStyles.publishStoryButton,{opacity:savingStory?0.6:1}]}>{savingStory?<ActivityIndicator color="#fff"/>:<><Icon name="paper-plane" size={19} color="#fff"/><Text style={homeStyles.publishStoryText}>Share story</Text></>}</TouchableOpacity>
      </View>
    </Modal>
    <Modal visible={Boolean(viewingStory)} transparent animationType="fade" onRequestClose={()=>setViewingStory(null)}>
      <View style={[s.storyViewer,{backgroundColor:'#000'}]}><TouchableOpacity onPress={()=>setViewingStory(null)} style={s.storyClose}><Icon name="close" size={28} color="#fff"/></TouchableOpacity>{viewingStory?<><View style={{width:'100%',height:'84%',justifyContent:'center'}}>{viewingStory.mediaType==='video'||String(viewingStory.mediaUrl).startsWith('data:video/')?<Video source={{uri:buildApiUrl(`/stories/${viewingStory.id}/media`),headers:{Authorization:`Bearer ${token}`}}} style={s.storyMedia} resizeMode="contain" controls repeat/>:<Image source={{uri:viewingStory.mediaUrl}} style={s.storyMedia} />}{viewingStory.sticker?<Text style={homeStyles.storyViewerSticker}>{viewingStory.sticker}</Text>:null}</View><Text style={s.storyAuthor}>{viewingStory.user?.name}</Text></>:null}</View>
    </Modal>
  </View>;
}

const homeStyles = StyleSheet.create({
  container: {flex:1, backgroundColor:'#07131d'},
  homeScroll: {paddingHorizontal:20, paddingTop:42, paddingBottom:34},
  ambientGlowLeft: {position:'absolute',top:-60,left:-135,width:300,height:580,borderRadius:160,backgroundColor:'rgba(169,31,53,0.18)'},
  ambientGlowRight: {position:'absolute',top:280,right:-150,width:300,height:620,borderRadius:160,backgroundColor:'rgba(118,35,51,0.2)'},
  ambientHearts: {...StyleSheet.absoluteFillObject},
  floatHeart: {position:'absolute',color:'#ff6b8f',textShadowColor:'#c90049',textShadowRadius:16},
  homeTop: {flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:27},
  brand: {flexDirection:'row',alignItems:'center',gap:12},
  homeLogo: {fontSize:30,fontWeight:'900',color:'#fff',letterSpacing:0.2},
  headerActions: {flexDirection:'row',gap:10},
  headerAction: {width:48,height:48,borderRadius:24,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(118,35,51,0.2)',borderWidth:1,borderColor:'rgba(255,255,255,0.17)',shadowColor:'#762333',shadowOpacity:0.4,shadowRadius:12,elevation:7},
  storyOption:{minHeight:52,flexDirection:'row',alignItems:'center',gap:13,borderBottomWidth:1,borderBottomColor:'rgba(255,255,255,0.12)',paddingHorizontal:8},
  storyOptionText:{color:'#fff',fontSize:16,fontWeight:'600'},
  storyEditor:{flex:1,backgroundColor:'#090615',paddingTop:48,paddingHorizontal:18,paddingBottom:28},
  storyEditorHeader:{height:44,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
  storyEditorTitle:{color:'#fff',fontSize:18,fontWeight:'800'},
  storyPreview:{flex:1,minHeight:280,maxHeight:620,marginTop:16,borderRadius:20,overflow:'hidden',backgroundColor:'#151020',position:'relative',justifyContent:'center'},
  storyStickerPreview:{position:'absolute',top:'44%',alignSelf:'center',paddingHorizontal:12,paddingVertical:7,borderRadius:22,backgroundColor:'rgba(20,10,35,0.35)'},
  storyStickerText:{fontSize:38,color:'#fff',fontWeight:'800',textShadowColor:'#c90049',textShadowRadius:12},
  stickerLabel:{color:'#fff',fontSize:15,fontWeight:'700',marginTop:17},
  stickerTray:{gap:9,paddingVertical:12,alignItems:'center'},
  stickerChoice:{minWidth:48,height:46,paddingHorizontal:12,borderRadius:24,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(255,255,255,0.1)',borderWidth:1,borderColor:'rgba(255,255,255,0.16)'},
  stickerChoiceActive:{backgroundColor:'rgba(169,31,53,0.34)',borderColor:'#ff6b8f'},
  stickerChoiceText:{fontSize:21,color:'#fff'},
  publishStoryButton:{height:52,borderRadius:27,backgroundColor:'#f20b5f',flexDirection:'row',alignItems:'center',justifyContent:'center',gap:9,marginTop:6},
  publishStoryText:{fontSize:16,color:'#fff',fontWeight:'800'},
  storyViewerSticker:{position:'absolute',top:'43%',alignSelf:'center',fontSize:40,color:'#fff',fontWeight:'800',textShadowColor:'#c90049',textShadowRadius:12},
  notificationBadge:{position:'absolute',right:-4,top:-4,minWidth:19,height:19,paddingHorizontal:4,borderRadius:10,alignItems:'center',justifyContent:'center',backgroundColor:'#f20b5f',borderWidth:1,borderColor:'#fff'},
  notificationBadgeText:{fontSize:10,fontWeight:'900',color:'#fff'},
  storiesHeading: {flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:14},
  storiesTitle: {fontSize:23,fontWeight:'800',color:'#fff'},
  headingUnderline: {width:19,height:3,borderRadius:2,backgroundColor:'#f04472',marginTop:4},
  expiryPill: {height:36,paddingHorizontal:12,borderRadius:19,flexDirection:'row',alignItems:'center',gap:6,backgroundColor:'rgba(118,35,51,0.2)',borderWidth:1,borderColor:'rgba(255,255,255,0.12)'},
  expiryText: {fontSize:12,color:'rgba(255,255,255,0.9)',fontWeight:'500'},
  homeStories: {flexDirection:'row',gap:14,paddingBottom:4},
  story: {alignItems:'center',width:86},
  addStoryRing: {width:86,height:86,borderRadius:43,alignItems:'center',justifyContent:'center',borderWidth:2,borderColor:'#ff91a9',shadowColor:'#f20b5f',shadowOpacity:0.85,shadowRadius:13,elevation:9},
  addStoryInner: {width:78,height:78,borderRadius:39,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(255,255,255,0.78)'},
  storyAvatarRing: {width:82,height:82,borderRadius:41,alignItems:'center',justifyContent:'center',borderWidth:2,shadowColor:'#f20b5f',shadowOpacity:0.7,shadowRadius:10,elevation:7},
  storyName: {fontSize:12,color:'#fff',fontWeight:'600',marginTop:7},
  feedTabs: {flexDirection:'row',gap:8,marginTop:29,marginBottom:4},
  feedTabWrap: {flex:1},
  feedTab: {height:48,borderRadius:26,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8,backgroundColor:'rgba(75,32,45,0.35)',borderWidth:1,borderColor:'rgba(255,255,255,0.1)'},
  activeFeedTab: {borderColor:'rgba(255,255,255,0.62)',shadowColor:'#f20b5f',shadowOpacity:0.7,shadowRadius:13,elevation:8},
  feedTabText: {color:'#fff',fontSize:13,fontWeight:'700'},
  emptyState: {alignItems:'center',marginTop:42,paddingBottom:26},
  artworkArea: {width:260,height:164,alignItems:'center',justifyContent:'center',marginBottom:13},
  orbit: {position:'absolute',width:250,height:78,borderRadius:130,borderWidth:1.4,borderColor:'rgba(189,38,56,0.78)',transform:[{rotate:'-13deg'}],shadowColor:'#c90049',shadowOpacity:0.45,shadowRadius:12},
  photoCard: {position:'absolute',width:112,height:112,borderRadius:17,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(118,35,51,0.45)',borderWidth:2,borderColor:'rgba(224,128,133,0.8)',shadowColor:'#f20b5f',shadowOpacity:0.7,shadowRadius:14,elevation:10},
  photoCardBack: {left:49,top:15,transform:[{rotate:'9deg'}]},
  photoCardFront: {left:93,top:37,transform:[{rotate:'9deg'}],backgroundColor:'rgba(118,35,51,0.48)'},
  imageMountain: {position:'absolute',left:30,bottom:18,width:58,height:34,borderRadius:9,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(169,31,53,0.3)'},
  artHeartOne: {position:'absolute',left:20,top:39,fontSize:25,color:'#f20b5f',textShadowColor:'#c90049',textShadowRadius:12},
  artHeartTwo: {position:'absolute',right:28,bottom:19,fontSize:22,color:'#f20b5f',textShadowColor:'#c90049',textShadowRadius:12},
  emptyTitle: {fontSize:21,fontWeight:'800',color:'#ffe8ef',marginTop:5},
  emptyCopy: {fontSize:14,color:'#ff91a9',textAlign:'center',marginTop:8,marginHorizontal:14},
  createPostButton: {width:'78%',maxWidth:300,height:56,borderRadius:30,marginTop:24,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:10,borderWidth:1,borderColor:'rgba(255,255,255,0.54)',overflow:'hidden',shadowColor:'#f20b5f',shadowOpacity:0.7,shadowRadius:15,elevation:9},
  createPostGradient: {...StyleSheet.absoluteFillObject},
  createPostText: {color:'#fff',fontSize:17,fontWeight:'800'},
  createModal: {backgroundColor:'rgba(39,24,78,0.98)',borderWidth:1,borderColor:'rgba(255,255,255,0.24)'},
  modalTitle: {fontSize:20,fontWeight:'800',color:'#fff'},
  modalInput: {minHeight:120,borderWidth:1,borderColor:'rgba(255,255,255,0.24)',borderRadius:12,padding:12,textAlignVertical:'top',color:'#fff',backgroundColor:'rgba(255,255,255,0.06)'},
  modalPostButton: {paddingHorizontal:20,paddingVertical:10,borderRadius:22,backgroundColor:'#d9004f'},
});

export function NotificationsDesignScreen({navigation}:any) {
  const p=usePalette();
  const {token}=useAuth();
  const [items,setItems]=useState<any[]>([]);
  const [loading,setLoading]=useState(true);
  const load=useCallback(async()=>{
    if(!token)return;
    setLoading(true);
    try{const result=await apiRequest<{notifications?:any[]}>(token,'/notifications');setItems(current=>{
      const merged=new Map<string,any>((result.notifications??[]).map(item=>[item.id,item]));
      current.forEach(item=>{if(item.id&&!merged.has(item.id))merged.set(item.id,item);});
      return [...merged.values()].sort((a,b)=>String(b.createdAt??'').localeCompare(String(a.createdAt??''))).slice(0,100);
    });}
    catch(e:any){Alert.alert('Could not load notifications',e.message);}
    finally{setLoading(false);}
  },[token]);
  useFocusEffect(useCallback(()=>{load();return undefined;},[load]));
  useEffect(()=>realtimeService.onNotification(notification=>{
    setItems(current=>current.some(item=>item.id&&item.id===notification.id)?current:[notification,...current].slice(0,100));
  }),[]);
  const unreadCount=items.filter(item=>!item.read).length;
  const readAll=async()=>{
    if(!token)return;
    try{await apiRequest(token,'/notifications/read-all',{method:'PATCH'});setItems(current=>current.map(item=>({...item,read:true})));}
    catch(e:any){Alert.alert('Could not update notifications',e.message);}
  };
  const openItem=async(item:any)=>{
    if(!item.read&&token){
      try{await apiRequest(token,`/notifications/${item.id}/read`,{method:'PATCH'});setItems(current=>current.map(value=>value.id===item.id?{...value,read:true}:value));}
      catch(e){console.warn('Could not mark notification as read',e);}
    }
    const otherUserId=item.data?.senderId??item.data?.otherUserId;
    if(item.type==='proximity'){
      navigation.getParent()?.navigate('Radar');
      return;
    }
    if(token&&(item.type==='message'||item.type==='match'||item.type==='connection')&&typeof otherUserId==='string'){
      try{
        const user=await apiRequest<any>(token,`/profile/${otherUserId}`);
        navigation.getParent()?.navigate('Chats',{screen:'Conversation',params:{user,chatId:user.id}});
        return;
      }catch(error:any){
        Alert.alert('Could not open conversation',error?.message||'Please try again.');
      }
    }
    if(item.type==='message'||item.type==='match'||item.type==='connection')navigation.getParent()?.navigate('Chats');
    else if(item.type==='like')navigation.getParent()?.navigate('Amorvi');
  };

  return <View style={notificationGlassStyles.container}>
    <StatusBar barStyle="light-content"/>
    <LinearGradient colors={['#07131d','#0a1721','#07131d','#0a1721','#762333']} locations={[0,0.22,0.52,0.78,1]} start={{x:0,y:0.05}} end={{x:1,y:0.95}} style={StyleSheet.absoluteFillObject}/>
    <View pointerEvents="none" style={notificationGlassStyles.glowLeft}/>
    <View pointerEvents="none" style={notificationGlassStyles.glowRight}/>
    <ScrollView contentContainerStyle={notificationGlassStyles.scroll} showsVerticalScrollIndicator={false}>
      <View style={notificationGlassStyles.header}>
        <TouchableOpacity onPress={()=>navigation.goBack()} style={notificationGlassStyles.backButton} accessibilityLabel={p.t('Go back')}><Icon name="chevron-back" size={25} color="#fff"/></TouchableOpacity>
        <View style={notificationGlassStyles.headerCopy}><Text style={notificationGlassStyles.title}>{p.t('Notifications')}</Text><Text style={notificationGlassStyles.subtitle}>{unreadCount?`${unreadCount} ${p.t('unread updates')}`:p.t('You’re all caught up')}</Text></View>
        <View style={notificationGlassStyles.headerIcon}><Icon name="notifications" size={22} color="#fff"/>{unreadCount>0&&<View style={notificationGlassStyles.headerDot}/>}</View>
      </View>
      <View style={notificationGlassStyles.sectionLine}><Text style={notificationGlassStyles.sectionTitle}>{p.t('Recent activity')}</Text>{unreadCount>0&&<TouchableOpacity onPress={readAll} style={notificationGlassStyles.readAll}><Text style={notificationGlassStyles.readAllText}>{p.t('Mark all read')}</Text></TouchableOpacity>}</View>
      {loading?<ActivityIndicator color="#ff6b8f" size="large" style={{marginTop:80}}/>:items.length?(
        <View style={notificationGlassStyles.list}>
          {items.map(item=>{
            const isMessage=item.type==='message';
            const isProximity=item.type==='proximity';
            const iconName=isMessage?'chatbubble':isProximity?'radio':'heart';
            const time=item.createdAt?new Date(item.createdAt).toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'';
            return <TouchableOpacity key={item.id} onPress={()=>openItem(item)} activeOpacity={0.84} style={[notificationGlassStyles.row,!item.read&&notificationGlassStyles.unreadRow]}>
              <View style={[notificationGlassStyles.itemIcon,isMessage?notificationGlassStyles.messageIcon:isProximity?notificationGlassStyles.messageIcon:notificationGlassStyles.likeIcon]}><Icon name={iconName} size={22} color="#fff"/></View>
              <View style={notificationGlassStyles.copy}><Text style={notificationGlassStyles.itemTitle}>{item.title}</Text><Text style={notificationGlassStyles.body}>{item.body}</Text><Text style={notificationGlassStyles.time}>{time}</Text></View>
              {!item.read&&<View style={notificationGlassStyles.unreadDot}/>}
            </TouchableOpacity>;
          })}
        </View>
      ):(
        <View style={notificationGlassStyles.emptyState}>
          <View style={notificationGlassStyles.emptyIcon}><Icon name="checkmark-done" size={34} color="#ff91a9"/></View>
          <Text style={notificationGlassStyles.emptyTitle}>{p.t('You’re all caught up')}</Text>
          <Text style={notificationGlassStyles.emptyCopy}>New likes, matches, and messages will appear here.</Text>
        </View>
      )}
    </ScrollView>
  </View>;
}

const notificationGlassStyles = StyleSheet.create({
  container:{flex:1,backgroundColor:'#07131d'},
  glowLeft:{position:'absolute',top:10,left:-155,width:290,height:640,borderRadius:160,backgroundColor:'rgba(169,31,53,0.17)'},
  glowRight:{position:'absolute',right:-150,top:280,width:300,height:650,borderRadius:160,backgroundColor:'rgba(118,35,51,0.2)'},
  scroll:{paddingHorizontal:20,paddingTop:44,paddingBottom:35},
  header:{flexDirection:'row',alignItems:'center',gap:12,marginBottom:22},
  backButton:{width:42,height:42,borderRadius:21,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(120,85,215,0.25)',borderWidth:1,borderColor:'rgba(255,255,255,0.2)'},
  headerCopy:{flex:1},
  title:{fontSize:23,fontWeight:'900',color:'#fff'},
  subtitle:{fontSize:12,color:'rgba(255,255,255,0.68)',marginTop:2},
  headerIcon:{width:44,height:44,borderRadius:22,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(169,31,53,0.27)',borderWidth:1,borderColor:'rgba(255,255,255,0.25)'},
  headerDot:{position:'absolute',right:8,top:7,width:8,height:8,borderRadius:4,backgroundColor:'#f20b5f',borderWidth:1,borderColor:'#fff'},
  sectionLine:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:11},
  sectionTitle:{fontSize:17,fontWeight:'800',color:'#fff'},
  readAll:{paddingHorizontal:11,paddingVertical:7,borderRadius:17,backgroundColor:'rgba(169,31,53,0.2)',borderWidth:1,borderColor:'rgba(224,128,133,0.45)'},
  readAllText:{fontSize:12,fontWeight:'800',color:'#ff91a9'},
  list:{gap:9},
  row:{minHeight:84,paddingHorizontal:12,paddingVertical:11,flexDirection:'row',alignItems:'center',gap:12,borderRadius:20,backgroundColor:'rgba(75,32,45,0.45)',borderWidth:1,borderColor:'rgba(255,255,255,0.13)'},
  unreadRow:{backgroundColor:'rgba(118,35,51,0.57)',borderColor:'rgba(224,128,133,0.32)'},
  itemIcon:{width:44,height:44,borderRadius:22,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:'rgba(255,255,255,0.24)'},
  messageIcon:{backgroundColor:'rgba(118,35,51,0.58)'},
  likeIcon:{backgroundColor:'rgba(169,31,53,0.58)'},
  copy:{flex:1,minWidth:0},
  itemTitle:{fontSize:14,fontWeight:'800',color:'#fff'},
  body:{fontSize:12,lineHeight:17,color:'rgba(255,255,255,0.75)',marginTop:3},
  time:{fontSize:10,color:'rgba(255,255,255,0.52)',marginTop:4},
  unreadDot:{width:8,height:8,borderRadius:4,backgroundColor:'#f20b5f',shadowColor:'#f20b5f',shadowOpacity:0.8,shadowRadius:6},
  emptyState:{minHeight:300,alignItems:'center',justifyContent:'center',paddingHorizontal:25,borderRadius:25,backgroundColor:'rgba(75,32,45,0.48)',borderWidth:1,borderColor:'rgba(255,255,255,0.18)',marginTop:7},
  emptyIcon:{width:72,height:72,borderRadius:36,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(169,31,53,0.18)',borderWidth:1,borderColor:'rgba(224,128,133,0.45)',marginBottom:15},
  emptyTitle:{fontSize:19,fontWeight:'900',color:'#fff',textAlign:'center'},
  emptyCopy:{fontSize:13,lineHeight:20,color:'rgba(255,255,255,0.72)',textAlign:'center',marginTop:8},
});

function FeedCard({p, post, onChanged}:any) {
  const { token, user } = useAuth();
  const [liked,setLiked]=useState(Boolean(post.liked));
  const [likes,setLikes]=useState(Number(post.likes)||0);
  const [interested,setInterested]=useState(Boolean(post.interested));
  const [showComments,setShowComments]=useState(false);
  const [comments,setComments]=useState<any[]>([]);
  const [comment,setComment]=useState('');
  const [editingCommentId,setEditingCommentId]=useState<string|null>(null);
  const [sendingComment,setSendingComment]=useState(false);
  const [deletingCommentId,setDeletingCommentId]=useState<string|null>(null);
  const [busy,setBusy]=useState(false);
  const [commentCount,setCommentCount]=useState(Number(post.comments)||0);
  const author=post.user ?? {};
  const avatar=author.images?.[0] ?? photos.emily;
  const toggleLike=async()=>{if(!token)return;setBusy(true);try{const result=await apiRequest<{liked:boolean;likes:number}>(token,`/posts/${post.id}/like`,{method:'POST'});setLiked(result.liked);setLikes(result.likes);}catch(error:any){Alert.alert('Could not update like',error.message);}finally{setBusy(false);}};
  const toggleInterested=async()=>{if(!token || !author.id)return;setBusy(true);try{if(interested)await apiRequest(token,`/interested/${author.id}`,{method:'DELETE'});else await apiRequest(token,`/interested/${author.id}`,{method:'POST'});setInterested(!interested);onChanged?.();}catch(error:any){Alert.alert('Could not update',error.message);}finally{setBusy(false);}};
  const openComments=async()=>{if(!token)return;try{let result:any;try{result=await apiRequest<any>(token,`/posts/${post.id}/comments`);}catch(error:any){if(error?.message!=='Request failed (404)')throw error;result=await apiRequest<any>(token,`/posts/${post.id}/comment`);}const next=Array.isArray(result)?result:(result.comments??[]);setComments(next);setCommentCount(next.length);setShowComments(true);}catch(error:any){Alert.alert('Could not load comments',error.message);}};
  const sendComment=async()=>{
    const text=comment.trim();
    if(!token||!text||sendingComment)return;
    setSendingComment(true);
    try{
      let result:any;
      const payload={method:editingCommentId?'PATCH':'POST',body:JSON.stringify({content:text})};
      try{
        result=await apiRequest<any>(token,editingCommentId?`/posts/${post.id}/comments/${editingCommentId}`:`/posts/${post.id}/comments`,payload);
      }catch(error:any){
        // Older deployed backends expose comment creation at the singular route.
        if(editingCommentId||error?.message!=='Request failed (404)')throw error;
        result=await apiRequest<any>(token,`/posts/${post.id}/comment`,payload);
      }
      const savedComment=result?.comment??result;
      const sent=savedComment?.id?{...savedComment,user:savedComment.user??{id:user?.id,name:user?.name??'You'}}:{id:`local-${Date.now()}`,content:text,user:{id:user?.id,name:user?.name??'You'}};
      if(editingCommentId){
        setComments(current=>current.map(item=>item.id===editingCommentId?{...item,...sent}:item));
      }else{
        setComments(current=>[...current,sent]);
        setCommentCount(current=>current+1);
      }
      setComment('');
      setEditingCommentId(null);
      onChanged?.();
    }catch(error:any){
      const message=String(error?.message||'');
      const serverMessage=editingCommentId&&message==='Request failed (404)'
        ?'The connected API does not have comment editing enabled yet. Restart the local backend or deploy the latest backend before trying again.'
        :message||'Please try again.';
      Alert.alert(editingCommentId?'Could not update comment':'Could not send comment',serverMessage);
    }finally{
      setSendingComment(false);
    }
  };
  const editComment=(item:any)=>{setEditingCommentId(item.id);setComment(item.content);};
  const cancelCommentEdit=()=>{setEditingCommentId(null);setComment('');};
  const deleteComment=async(item:any)=>{
    if(!token||deletingCommentId)return;
    setDeletingCommentId(item.id);
    try{
      await apiRequest<void>(token,`/posts/${post.id}/comments/${item.id}`,{method:'DELETE'});
      setComments(current=>current.filter(commentItem=>commentItem.id!==item.id));
      setCommentCount(current=>Math.max(0,current-1));
      if(editingCommentId===item.id){setEditingCommentId(null);setComment('');}
      onChanged?.();
    }catch(error:any){
      Alert.alert('Could not delete comment',error?.message||'Please try again.');
    }finally{
      setDeletingCommentId(null);
    }
  };
  const confirmDeleteComment=(item:any)=>Alert.alert('Delete comment?','This comment will be removed from the post.',[
    {text:'Cancel',style:'cancel'},
    {text:'Delete',style:'destructive',onPress:()=>{void deleteComment(item);}},
  ]);
  useEffect(()=>setCommentCount(Number(post.comments)||0),[post.comments]);
  return <View style={[s.feedCard,{borderBottomColor:p.line}]}>
    <View style={s.feedHead}><Avatar uri={avatar} size={49}/><View style={{flex:1}}><Text style={[s.chatName,{color:p.text}]}>{author.name ?? 'Member'}{author.age ? `, ${author.age}` : ''}</Text><Text style={[s.detail,{color:p.muted}]}>{author.city ?? 'Amorvi member'}</Text><Text style={[s.detail,{color:p.muted}]}>{post.createdAt ? new Date(post.createdAt).toLocaleString() : ''}</Text></View></View>
    {post.images?.[0] ? <Image source={{uri:post.images[0]}} style={s.feedImage}/> : null}
    {post.caption ? <Text style={[s.feedCaption,{color:p.text}]}>{post.caption}</Text> : null}
    <View style={s.feedActions}><TouchableOpacity disabled={busy} onPress={toggleLike} style={{flexDirection:'row',gap:7}}><Icon name={liked?'heart':'heart-outline'} size={25} color={pink}/><Text style={[s.feedCount,{color:p.text}]}>{likes}</Text></TouchableOpacity><TouchableOpacity onPress={openComments} style={{flexDirection:'row',gap:7}}><Icon name="chatbubble-outline" size={23} color={p.text}/><Text style={[s.feedCount,{color:p.text}]}>{commentCount}</Text></TouchableOpacity>{author.id!==user?.id?<TouchableOpacity disabled={busy} onPress={toggleInterested} style={[s.interested,interested&&{backgroundColor:'#ffe8ef'}]}><Icon name={interested?'heart':'heart-outline'} size={18} color={pink}/><Text style={s.pinkText}>{interested?'Interested':'Interested'}</Text></TouchableOpacity>:null}</View>
    <Modal visible={showComments} transparent animationType="slide" onRequestClose={()=>setShowComments(false)}>
      <View style={s.modalBackdrop}>
        <View style={[s.modalCard,{backgroundColor:p.surface}]}>
          <View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center'}}>
            <Text style={[s.sectionTitle,{color:p.text}]}>Comments</Text>
            <TouchableOpacity onPress={()=>setShowComments(false)}><Icon name="close" size={23} color={p.text}/></TouchableOpacity>
          </View>
          <ScrollView keyboardShouldPersistTaps="always" style={{maxHeight:280,marginVertical:8}}>
            {comments.map(item=><View key={item.id} style={{backgroundColor:p.bg,borderRadius:12,paddingHorizontal:12,paddingVertical:9,marginBottom:7}}>
              <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}>
                <Text style={{color:p.text,fontWeight:'800',marginBottom:3}}>{item.user?.name ?? 'Member'}</Text>
                {item.user?.id===user?.id&&<View style={{flexDirection:'row',alignItems:'center'}}>
                  <TouchableOpacity accessibilityLabel="Edit comment" onPress={()=>editComment(item)} hitSlop={7} style={{paddingHorizontal:6,paddingVertical:3}}><Icon name="create-outline" size={17} color={pink}/></TouchableOpacity>
                  <TouchableOpacity accessibilityLabel="Delete comment" disabled={deletingCommentId===item.id} onPress={()=>confirmDeleteComment(item)} hitSlop={7} style={{paddingHorizontal:6,paddingVertical:3,opacity:deletingCommentId===item.id?0.45:1}}><Icon name="trash-outline" size={17} color={pink}/></TouchableOpacity>
                </View>}
              </View>
              <Text style={{color:p.text}}>{item.content}</Text>
            </View>)}
            {!comments.length?<Text style={{color:p.muted,marginVertical:10}}>No comments yet.</Text>:null}
          </ScrollView>
          {editingCommentId&&<View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:4}}>
            <Text style={{color:pink,fontSize:12,fontWeight:'700'}}>Editing your comment</Text>
            <TouchableOpacity onPress={cancelCommentEdit}><Text style={{color:p.muted,fontSize:12}}>Cancel</Text></TouchableOpacity>
          </View>}
          <View style={s.commentComposer}>
            <TextInput value={comment} onChangeText={setComment} onSubmitEditing={sendComment} returnKeyType="send" blurOnSubmit placeholder={editingCommentId?'Edit your comment...':'Write a comment...'} placeholderTextColor={p.muted} maxLength={500} editable={!sendingComment} style={[s.composerInput,{color:p.text,backgroundColor:p.bg}]}/>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={editingCommentId?'Save comment':'Send comment'} disabled={!comment.trim()||sendingComment} onPress={()=>{void sendComment();}} hitSlop={8} style={[s.sendButton,(!comment.trim()||sendingComment)&&{opacity:0.55}]}>
              {sendingComment?<ActivityIndicator color="#fff" size="small"/>:<Icon name={editingCommentId?'checkmark':'send'} color="#fff" size={18}/>}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  </View>;
}
export function ChatsScreen({navigation}:any) { 
  const p=usePalette();
  const { token, user: currentUser } = useAuth();
  const [tab,setTab]=useState('All');
  const [query,setQuery]=useState('');
  const [conversations,setConversations]=useState<any[]>([]);
  const [backendDown, setBackendDown] = useState(false);

  const loadConversations = useCallback(async () => {
    if (!token) return;
    try {
      setBackendDown(false);
      const response = await fetch(buildApiUrl('/conversations'), {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) {
        throw new Error(`Request failed: ${response.status}`);
      }
      const data = (await response.json()) as {
        conversations?: Array<{
          user: { id: string; name: string; images?: string[] };
          latestMessage?: string;
          latestAt?: string | null;
          unread?: number;
        }>;
      };
      setConversations(data.conversations ?? []);
    } catch (error) {
      console.error('Failed to load conversations:', error);
      setConversations([]);
      setBackendDown(true);
    }
  }, [token]);

  useFocusEffect(useCallback(() => {
    void loadConversations();
    const interval = setInterval(() => { void loadConversations(); }, 30_000);
    return () => clearInterval(interval);
  }, [loadConversations]));

  useEffect(() => {
    const updateLatestMessage = (message: any, incoming: boolean) => {
      if (!currentUser?.id || !message?.senderId || !message?.receiverId) return;
      const peerId = message.senderId === currentUser.id ? message.receiverId : message.senderId;
      const unreadDelta = incoming && navigation.isFocused() ? 1 : 0;
      setConversations(current => current.map(item => item.user?.id === peerId ? {
        ...item,
        latestMessage: message.content,
        latestAt: message.createdAt,
        unread: Math.max(0, Number(item.unread ?? 0) + unreadDelta),
      } : item).sort((a, b) => String(b.latestAt ?? '').localeCompare(String(a.latestAt ?? ''))));
    };
    const unsubscribeReceived = realtimeService.onMessageReceived(({message}) => updateLatestMessage(message, true));
    const unsubscribeSent = realtimeService.onMessageSent(({message}) => updateLatestMessage(message, false));
    return () => {
      unsubscribeReceived();
      unsubscribeSent();
    };
  }, [currentUser?.id, navigation]);

  const visible = conversations.filter((item: { user: { name?: string; id?: string }; latestMessage?: string; unread?: number }) => {
    const name = (item.user?.name ?? '').toLowerCase();
    const preview = (item.latestMessage ?? '').toLowerCase();
    const matchesQuery = !query || name.includes(query.toLowerCase()) || preview.includes(query.toLowerCase());
    return matchesQuery && (tab === 'All' || (tab === 'Unread' ? (item.unread ?? 0) > 0 : true));
  });

  const unreadTotal=conversations.reduce((total,item)=>total+(Number(item.unread)||0),0);

  return <View style={chatGlassStyles.container}>
    <StatusBar barStyle="light-content"/>
    <LinearGradient colors={['#07131d','#0a1721','#07131d','#0a1721','#762333']} locations={[0,0.22,0.52,0.78,1]} start={{x:0,y:0.05}} end={{x:1,y:0.95}} style={StyleSheet.absoluteFillObject}/>
    <View pointerEvents="none" style={chatGlassStyles.glowLeft}/>
    <View pointerEvents="none" style={chatGlassStyles.glowRight}/>
    <ScrollView contentContainerStyle={chatGlassStyles.scroll} showsVerticalScrollIndicator={false}>
      <View style={chatGlassStyles.header}>
        <View style={chatGlassStyles.brandIcon}><Icon name="chatbubbles" size={25} color="#fff"/></View>
        <View style={chatGlassStyles.headerCopy}><Text style={chatGlassStyles.title}>{p.t('Chats')}</Text><Text style={chatGlassStyles.subtitle}>{p.t('Your conversations')}</Text></View>
        {unreadTotal>0&&<View style={chatGlassStyles.totalBadge}><Text style={chatGlassStyles.totalBadgeText}>{unreadTotal}</Text></View>}
      </View>
      <View style={chatGlassStyles.searchBox}>
        <Icon name="search" size={19} color="rgba(255,255,255,0.7)"/>
        <TextInput value={query} onChangeText={setQuery} placeholder={p.t('Search messages')} placeholderTextColor="rgba(255,255,255,0.55)" style={chatGlassStyles.searchInput}/>
        {query.length>0&&<TouchableOpacity onPress={()=>setQuery('')}><Icon name="close-circle" size={18} color="rgba(255,255,255,0.68)"/></TouchableOpacity>}
      </View>
      <View style={chatGlassStyles.sectionHeading}><Text style={chatGlassStyles.sectionTitle}>{p.t('Recent conversations')}</Text><View style={chatGlassStyles.livePill}><View style={chatGlassStyles.liveDot}/><Text style={chatGlassStyles.liveText}>{p.t('Live')}</Text></View></View>
      <View style={chatGlassStyles.tabs}>
        {['All','Unread'].map(item=><TouchableOpacity key={item} onPress={()=>setTab(item)} style={chatGlassStyles.tabWrap}>
          {tab===item?<LinearGradient colors={['#f04472','#d9004f']} style={[chatGlassStyles.tab,chatGlassStyles.tabActive]}><Text style={chatGlassStyles.tabText}>{p.t(item)}</Text>{item==='Unread'&&unreadTotal>0?<Text style={chatGlassStyles.tabCount}>{unreadTotal}</Text>:null}</LinearGradient>:<View style={chatGlassStyles.tab}><Text style={chatGlassStyles.tabText}>{p.t(item)}</Text>{item==='Unread'&&unreadTotal>0?<Text style={chatGlassStyles.tabCount}>{unreadTotal}</Text>:null}</View>}
        </TouchableOpacity>)}
      </View>
      {backendDown ? (
        <View style={chatGlassStyles.emptyState}>
          <View style={chatGlassStyles.emptyIcon}><Icon name="cloud-offline-outline" size={34} color="#ff91a9"/></View>
          <Text style={chatGlassStyles.emptyTitle}>{p.t('Chats are offline')}</Text>
          <Text style={chatGlassStyles.emptyCopy}>{p.t('The chat service is unavailable right now. Try refreshing in a moment.')}</Text>
          <TouchableOpacity onPress={loadConversations} style={chatGlassStyles.retryButton}><Icon name="refresh" size={18} color="#fff"/><Text style={chatGlassStyles.retryText}>{p.t('Refresh chats')}</Text></TouchableOpacity>
        </View>
      ) : visible.length===0 ? (
        <View style={chatGlassStyles.emptyState}>
          <View style={chatGlassStyles.emptyIcon}><Icon name="chatbubble-ellipses-outline" size={34} color="#ff91a9"/></View>
          <Text style={chatGlassStyles.emptyTitle}>{p.t(tab==='Unread'?'No unread messages':'No conversations found')}</Text>
          <Text style={chatGlassStyles.emptyCopy}>{p.t(query?'Try another name or message.':'When you connect with someone, your conversation will show up here.')}</Text>
        </View>
      ) : (
        <View style={chatGlassStyles.conversationList}>
          {visible.map((item:any)=>{
            const unread=Number(item.unread)||0;
            const time=item.latestAt?new Date(item.latestAt).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}):'Now';
            return <TouchableOpacity key={item.user.id} activeOpacity={0.82} onPress={()=>navigation.navigate('Conversation',{user:item.user,chatId:item.user.id})} style={chatGlassStyles.conversationRow}>
              <Avatar uri={item.user.images?.[0]??photos.emily} size={54}/>
              <View style={chatGlassStyles.conversationCopy}>
                <View style={chatGlassStyles.nameLine}><Text numberOfLines={1} style={chatGlassStyles.name}>{item.user.name}</Text><Text style={chatGlassStyles.time}>{time}</Text></View>
                <View style={chatGlassStyles.previewLine}><Text numberOfLines={1} style={[chatGlassStyles.preview,{color:unread>0?'#fff':'rgba(255,255,255,0.66)',fontWeight:unread>0?'700':'500'}]}>{item.latestMessage||p.t('Start a conversation')}</Text>{unread>0&&<View style={chatGlassStyles.unreadBadge}><Text style={chatGlassStyles.unreadText}>{unread}</Text></View>}</View>
              </View>
            </TouchableOpacity>;
          })}
        </View>
      )}
    </ScrollView>
  </View>;
}

const chatGlassStyles = StyleSheet.create({
  container:{flex:1,backgroundColor:'#07131d'},
  glowLeft:{position:'absolute',top:10,left:-155,width:290,height:640,borderRadius:160,backgroundColor:'rgba(169,31,53,0.17)'},
  glowRight:{position:'absolute',right:-150,top:280,width:300,height:650,borderRadius:160,backgroundColor:'rgba(118,35,51,0.2)'},
  scroll:{paddingHorizontal:20,paddingTop:44,paddingBottom:35},
  header:{flexDirection:'row',alignItems:'center',gap:12,marginBottom:20},
  brandIcon:{width:48,height:48,borderRadius:24,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(169,31,53,0.3)',borderWidth:1,borderColor:'rgba(255,255,255,0.28)',shadowColor:'#f20b5f',shadowOpacity:0.5,shadowRadius:11,elevation:7},
  headerCopy:{flex:1},
  title:{fontSize:27,fontWeight:'900',color:'#fff'},
  subtitle:{fontSize:12,color:'rgba(255,255,255,0.68)',marginTop:1},
  totalBadge:{minWidth:27,height:27,paddingHorizontal:7,borderRadius:14,alignItems:'center',justifyContent:'center',backgroundColor:'#f20b5f'},
  totalBadgeText:{fontSize:13,fontWeight:'900',color:'#fff'},
  searchBox:{height:47,borderRadius:25,flexDirection:'row',alignItems:'center',gap:9,paddingHorizontal:15,backgroundColor:'rgba(75,32,45,0.54)',borderWidth:1,borderColor:'rgba(255,255,255,0.17)'},
  searchInput:{flex:1,color:'#fff',fontSize:14,paddingVertical:0},
  sectionHeading:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginTop:22,marginBottom:8},
  sectionTitle:{fontSize:17,fontWeight:'800',color:'#fff'},
  livePill:{height:24,paddingHorizontal:9,borderRadius:13,flexDirection:'row',alignItems:'center',gap:5,backgroundColor:'rgba(72,198,143,0.15)',borderWidth:1,borderColor:'rgba(116,255,191,0.22)'},
  liveDot:{width:6,height:6,borderRadius:3,backgroundColor:'#62f0aa'},
  liveText:{fontSize:11,fontWeight:'700',color:'#aaffd1'},
  tabs:{flexDirection:'row',gap:8,marginBottom:12},
  tabWrap:{flex:1},
  tab:{height:40,borderRadius:22,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:7,backgroundColor:'rgba(75,32,45,0.23)',borderWidth:1,borderColor:'rgba(255,255,255,0.14)'},
  tabActive:{borderColor:'rgba(255,255,255,0.58)',shadowColor:'#f20b5f',shadowOpacity:0.45,shadowRadius:9,elevation:6},
  tabText:{fontSize:13,fontWeight:'800',color:'#fff'},
  tabCount:{fontSize:10,fontWeight:'900',color:'#fff',paddingHorizontal:6,paddingVertical:2,borderRadius:9,overflow:'hidden',backgroundColor:'rgba(75,32,45,0.48)'},
  conversationList:{gap:9},
  conversationRow:{minHeight:78,paddingHorizontal:12,paddingVertical:10,flexDirection:'row',alignItems:'center',gap:12,borderRadius:20,backgroundColor:'rgba(75,32,45,0.5)',borderWidth:1,borderColor:'rgba(255,255,255,0.14)'},
  conversationCopy:{flex:1,minWidth:0},
  nameLine:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
  name:{flex:1,fontSize:15,fontWeight:'800',color:'#fff'},
  time:{fontSize:11,color:'rgba(255,255,255,0.55)'},
  previewLine:{flexDirection:'row',alignItems:'center',gap:8,marginTop:5},
  preview:{flex:1,fontSize:13},
  unreadBadge:{minWidth:21,height:21,paddingHorizontal:5,borderRadius:11,alignItems:'center',justifyContent:'center',backgroundColor:'#f20b5f'},
  unreadText:{fontSize:11,fontWeight:'900',color:'#fff'},
  emptyState:{minHeight:300,alignItems:'center',justifyContent:'center',paddingHorizontal:25,borderRadius:25,backgroundColor:'rgba(75,32,45,0.48)',borderWidth:1,borderColor:'rgba(255,255,255,0.18)',marginTop:7},
  emptyIcon:{width:72,height:72,borderRadius:36,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(169,31,53,0.18)',borderWidth:1,borderColor:'rgba(224,128,133,0.45)',marginBottom:15},
  emptyTitle:{fontSize:19,fontWeight:'900',color:'#fff',textAlign:'center'},
  emptyCopy:{fontSize:13,lineHeight:20,color:'rgba(255,255,255,0.72)',textAlign:'center',marginTop:8},
  retryButton:{height:43,paddingHorizontal:16,borderRadius:23,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:7,backgroundColor:'#d9004f',marginTop:17},
  retryText:{fontSize:13,fontWeight:'800',color:'#fff'},
});

export function ConversationScreen({navigation,route}:any) {
  const p = usePalette();
  const { user: currentUser, token } = useAuth();
  const { user, chatId } = route.params ?? {};
  const [draft, setDraft] = useState('');
  const [messages, setMessages] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const messagesScrollRef = useRef<ScrollView>(null);

  const loadMessages = useCallback(async () => {
    if (!token || !user?.id) return;
    try {
      const response = await fetch(buildApiUrl(`/messages/${user.id}`), {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) return;
      const data = (await response.json()) as { messages?: Array<{ id: string; senderId: string; receiverId: string; content: string; createdAt?: string }> };
      const fetchedMessages = data.messages ?? [];
      setMessages(current => {
        const merged = new Map(current.map(message => [message.id, message]));
        fetchedMessages.forEach(message => merged.set(message.id, message));
        return [...merged.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      });
    } catch (error) {
      console.warn('Could not refresh messages:', error);
    }
  }, [token, user]);

  useFocusEffect(useCallback(() => {
    void loadMessages();
    return undefined;
  }, [loadMessages]));

  useEffect(() => {
    if (!token || !user?.id) return;

    const unsubscribe = realtimeService.onMessageReceived(({message}) => {
      const isThisConversation =
        (message.senderId === currentUser?.id && message.receiverId === user.id) ||
        (message.senderId === user.id && message.receiverId === currentUser?.id);
      if (!isThisConversation) return;
      setMessages(previous => previous.some(item => item.id === message.id)
        ? previous
        : [...previous, message].sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
    });
    return unsubscribe;
  }, [token, user?.id, currentUser?.id]);

  const send = async () => {
    const text = draft.trim();
    if (!text || !token || !user?.id) return;

    setLoading(true);
    try {
      let sentMessage;
      if (realtimeService.isConnected()) {
        sentMessage = await realtimeService.sendMessage(user.id, text);
      } else {
        const response = await fetch(buildApiUrl('/messages'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ receiverId: user.id, content: text }),
        });
        const result = (await response.json().catch(() => ({}))) as { error?: string; message?: any };
        if (!response.ok) throw new Error(result?.error || 'Message could not be sent');
        if (!result.message) throw new Error('Server returned an invalid message response');
        sentMessage = result.message;
      }
      setMessages(current => current.some(item => item.id === sentMessage.id)
        ? current
        : [...current, sentMessage].sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
      setDraft('');
    } catch (error: any) {
      await loadMessages();
      Alert.alert('Message not sent', error?.message || 'Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  return <View style={[s.page, { backgroundColor: p.bg }]}> 
    <View style={[s.conversationHeader, { borderBottomColor: p.line }]}> 
      <TouchableOpacity hitSlop={12} onPress={() => navigation.goBack()}><Icon name="chevron-back" size={28} color={p.text}/></TouchableOpacity>
      <Avatar uri={user?.images?.[0] ?? 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=700&q=85'} size={39} online/>
      <View style={{ flex: 1 }}><Text style={[s.chatName, { color: p.text }]}>{user?.name ?? 'Conversation'}</Text><Text style={[s.sub, { color: '#00a935', marginTop: 0 }]}>Online</Text></View>
      <TouchableOpacity hitSlop={12} onPress={() => Alert.alert('Voice calls unavailable', 'This app is not connected to a voice-calling service yet.')}><Icon name="call-outline" size={24} color={pink}/></TouchableOpacity>
    </View>
    <ScrollView ref={messagesScrollRef} style={{ flex: 1 }} contentContainerStyle={s.messageList} onContentSizeChange={() => messagesScrollRef.current?.scrollToEnd({animated:true})}>
      {messages.map((message: any) => {
        const mine = message.senderId === currentUser?.id;
        return <View key={message.id} style={[s.messageRow, mine ? s.messageMine : s.messageTheirs]}>
          <View style={[s.messageBubble, { backgroundColor: mine ? pink : p.surface }]}>
            <Text style={{ color: mine ? '#fff' : p.text }}>{message.content}</Text>
          </View>
          <Text style={[s.messageTime, { color: p.muted }]}>{message.createdAt ? new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Now'}</Text>
        </View>;
      })}
    </ScrollView>
    <View style={[s.composer, { borderTopColor: p.line, backgroundColor: p.bg }]}><TextInput value={draft} onChangeText={setDraft} onSubmitEditing={send} placeholder="Message..." placeholderTextColor={p.muted} style={[s.composerInput, { color: p.text, backgroundColor: p.surface }]} /> <TouchableOpacity onPress={send} disabled={loading} style={s.sendButton}><Icon name="send" color="#fff" size={19}/></TouchableOpacity></View>
  </View>;
}

export function ProfileScreen({navigation}:any) {
  const p=usePalette();
  const {user,token}=useAuth();
  const [counts,setCounts]=useState({matches:0,likes:0,connections:0});
  useEffect(()=>{if(!token)return;Promise.all([
    apiRequest<{matches?:any[]}>(token,'/matches'),apiRequest<{profiles?:any[]}>(token,'/likes/received'),apiRequest<{connections?:any[]}>(token,'/connections'),
  ]).then(([m,l,c])=>setCounts({matches:m.matches?.length??0,likes:l.profiles?.length??0,connections:c.connections?.length??0})).catch(e=>console.warn('Could not load profile counts',e));},[token]);
  const openEdit=()=>navigation.navigate('EditProfile');
  const photosToShow=(user?.images?.length?user.images:[user?.images?.[0]||photos.mohamed]).slice(0,2);
  return <View style={profileGlassStyles.container}>
    <StatusBar barStyle="light-content" />
    <LinearGradient colors={['#07131d','#0a1721','#0a1721','#0a1721','#762333']} locations={[0,0.22,0.52,0.8,1]} start={{x:0,y:0.05}} end={{x:1,y:0.95}} style={StyleSheet.absoluteFillObject}/>
    <View pointerEvents="none" style={profileGlassStyles.glowLeft}/>
    <View pointerEvents="none" style={profileGlassStyles.glowRight}/>
    <ScrollView contentContainerStyle={profileGlassStyles.scroll} showsVerticalScrollIndicator={false}>
      <View style={profileGlassStyles.topLine}>
        <View><Text style={profileGlassStyles.pageTitle}>{p.t('My profile')}</Text><View style={profileGlassStyles.titleUnderline}/></View>
        <TouchableOpacity onPress={()=>navigation.navigate('Settings')} style={profileGlassStyles.settingsButton} accessibilityLabel="Settings">
          <Icon name="settings" size={25} color="#fff" />
        </TouchableOpacity>
      </View>

      <View style={profileGlassStyles.hero}>
        <TouchableOpacity onPress={openEdit} style={profileGlassStyles.avatarWrap} accessibilityLabel={p.t('Edit profile')}>
          <LinearGradient colors={['#ffc4d2','#f04472','#762333']} style={profileGlassStyles.avatarRing}>
            <Image source={{uri:user?.images?.[0]||photos.mohamed}} style={profileGlassStyles.avatar}/>
          </LinearGradient>
          <View style={profileGlassStyles.cameraButton}><Icon name="camera" size={18} color="#fff"/></View>
        </TouchableOpacity>
        <Text style={profileGlassStyles.profileName}>{user?.name||p.t('Your profile')}{user?.age?`, ${user.age}`:''}</Text>
        <View style={profileGlassStyles.locationPill}><Icon name="location" size={21} color="#f04472"/><Text style={profileGlassStyles.locationText}>{user?.city||p.t('Add your city')}</Text></View>
      </View>

      <TouchableOpacity onPress={openEdit} style={profileGlassStyles.editButton} activeOpacity={0.85}>
        <LinearGradient colors={['rgba(169,31,53,0.25)','rgba(75,32,45,0.72)','rgba(118,35,51,0.35)']} start={{x:0,y:0.5}} end={{x:1,y:0.5}} style={profileGlassStyles.editGradient}/>
        <Icon name="create-outline" color="#ff6b8f" size={23}/><Text style={profileGlassStyles.editText}>{p.t('Edit profile')}</Text>
      </TouchableOpacity>

      <View style={profileGlassStyles.statsCard}>
        <TouchableOpacity onPress={()=>navigation.navigate('Connections')} style={profileGlassStyles.statItem}>
          <Icon name="heart-outline" size={24} color="#f20b5f"/><Text style={profileGlassStyles.statNumber}>{counts.matches}</Text><Text style={profileGlassStyles.statLabel}>{p.t('Matches')}</Text>
        </TouchableOpacity>
        <View style={profileGlassStyles.statDivider}/>
        <TouchableOpacity onPress={()=>navigation.navigate('Likes')} style={profileGlassStyles.statItem}>
          <Icon name="thumbs-up" size={23} color="#f20b5f"/><Text style={profileGlassStyles.statNumber}>{counts.likes}</Text><Text style={profileGlassStyles.statLabel}>{p.t('Likes You')}</Text>
        </TouchableOpacity>
        <View style={profileGlassStyles.statDivider}/>
        <TouchableOpacity onPress={()=>navigation.navigate('Connections')} style={profileGlassStyles.statItem}>
          <Icon name="people" size={24} color="#f20b5f"/><Text style={profileGlassStyles.statNumber}>{counts.connections}</Text><Text style={profileGlassStyles.statLabel}>{p.t('Connections')}</Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity onPress={openEdit} activeOpacity={0.85}>
        <View style={profileGlassStyles.sectionHeading}><Icon name="heart" size={21} color="#f20b5f"/><Text style={profileGlassStyles.sectionTitle}>{p.t('Dating intentions')}</Text></View>
        <LinearGradient colors={['#f04472','#d9004f','#762333']} start={{x:0,y:0.5}} end={{x:1,y:0.5}} style={profileGlassStyles.intentions}>
          <Icon name="heart" size={21} color="rgba(255,255,255,0.85)"/><Text numberOfLines={1} style={profileGlassStyles.intentionText}>{user?.goals?.join(' · ')||p.t('Add your dating intentions')}</Text><Icon name="chevron-forward" size={23} color="#fff"/>
        </LinearGradient>
      </TouchableOpacity>

      <TouchableOpacity onPress={openEdit} activeOpacity={0.85}>
        <View style={profileGlassStyles.sectionHeading}><Icon name="person" size={21} color="#f20b5f"/><Text style={profileGlassStyles.sectionTitle}>{p.t('About me')}</Text></View>
        <View style={profileGlassStyles.bioCard}><Text style={profileGlassStyles.bioText}>{user?.bio||p.t('Add a short bio to your profile.')}</Text><View style={profileGlassStyles.pencilButton}><Icon name="pencil" size={17} color="#fff"/></View></View>
      </TouchableOpacity>

      <View style={profileGlassStyles.sectionHeading}><Icon name="star" size={21} color="#f20b5f"/><Text style={profileGlassStyles.sectionTitle}>{p.t('Interests')}</Text></View>
      <View style={profileGlassStyles.interestsRow}>
        {(user?.interests??[]).length ? (user?.interests??[]).slice(0,8).map((interest:string)=><View key={interest} style={profileGlassStyles.interestChip}><Text style={profileGlassStyles.interestText}>{interest}</Text></View>) : <TouchableOpacity onPress={openEdit} style={profileGlassStyles.addInterests}><Icon name="add" size={20} color="#ff6b8f"/><Text style={profileGlassStyles.interestText}>{p.t('Add interests')}</Text></TouchableOpacity>}
        {(user?.interests??[]).length>0&&<TouchableOpacity onPress={openEdit} style={profileGlassStyles.addInterestSmall}><Icon name="add" size={19} color="#ff6b8f"/></TouchableOpacity>}
      </View>

      <View style={profileGlassStyles.photosHeader}><View style={profileGlassStyles.sectionHeading}><Icon name="images" size={21} color="#f20b5f"/><Text style={profileGlassStyles.sectionTitle}>{p.t('My photos')}</Text></View><TouchableOpacity onPress={openEdit}><Text style={profileGlassStyles.manageText}>{p.t('Manage ›')}</Text></TouchableOpacity></View>
      <View style={profileGlassStyles.photosRow}>
        {photosToShow.map((uri:string)=><TouchableOpacity key={uri} onPress={openEdit}><Image source={{uri}} style={profileGlassStyles.photoThumb}/></TouchableOpacity>)}
        <TouchableOpacity onPress={openEdit} style={profileGlassStyles.addPhoto}><Icon name="add" size={30} color="#f20b5f"/><Text style={profileGlassStyles.addPhotoText}>{p.t('Add photo')}</Text></TouchableOpacity>
      </View>
    </ScrollView>
  </View>;
}

const profileGlassStyles = StyleSheet.create({
  container:{flex:1,backgroundColor:'#07131d'},
  scroll:{paddingHorizontal:20,paddingTop:44,paddingBottom:34},
  glowLeft:{position:'absolute',top:20,left:-150,width:290,height:650,borderRadius:160,backgroundColor:'rgba(169,31,53,0.18)'},
  glowRight:{position:'absolute',right:-150,top:280,width:290,height:640,borderRadius:160,backgroundColor:'rgba(118,35,51,0.2)'},
  topLine:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:5},
  pageTitle:{fontSize:28,fontWeight:'900',color:'#fff'},
  titleUnderline:{width:27,height:3,borderRadius:2,backgroundColor:'#f04472',marginTop:5},
  settingsButton:{width:48,height:48,borderRadius:24,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(131,99,255,0.2)',borderWidth:1,borderColor:'rgba(255,255,255,0.22)',shadowColor:'#762333',shadowOpacity:0.45,shadowRadius:12,elevation:8},
  hero:{alignItems:'center',marginTop:-2,marginBottom:17},
  avatarWrap:{width:148,height:148,alignItems:'center',justifyContent:'center',marginBottom:10},
  avatarRing:{width:144,height:144,borderRadius:72,alignItems:'center',justifyContent:'center',padding:5,borderWidth:1.5,borderColor:'#ff91a9',shadowColor:'#f04472',shadowOpacity:0.9,shadowRadius:17,elevation:12},
  avatar:{width:132,height:132,borderRadius:66,borderWidth:2,borderColor:'rgba(255,255,255,0.7)'},
  cameraButton:{position:'absolute',right:2,bottom:4,width:40,height:40,borderRadius:20,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(88,48,160,0.95)',borderWidth:1.5,borderColor:'rgba(255,255,255,0.7)',elevation:5},
  profileName:{fontSize:27,fontWeight:'900',color:'#fff',marginBottom:9},
  locationPill:{height:42,alignSelf:'stretch',flexDirection:'row',alignItems:'center',gap:9,paddingHorizontal:15,borderRadius:24,backgroundColor:'rgba(46,36,104,0.48)',borderWidth:1,borderColor:'rgba(255,130,224,0.52)'},
  locationText:{fontSize:15,fontWeight:'700',color:'#fff'},
  editButton:{height:52,borderRadius:28,borderWidth:1.6,borderColor:'#ff6b8f',alignItems:'center',justifyContent:'center',flexDirection:'row',gap:10,overflow:'hidden',shadowColor:'#f20b5f',shadowOpacity:0.45,shadowRadius:12,elevation:7,marginBottom:17},
  editGradient:{...StyleSheet.absoluteFillObject},
  editText:{fontSize:16,fontWeight:'800',color:'#ff91a9'},
  statsCard:{height:88,borderRadius:24,flexDirection:'row',alignItems:'center',backgroundColor:'rgba(53,38,104,0.58)',borderWidth:1,borderColor:'rgba(255,255,255,0.18)',marginBottom:18,shadowColor:'#762333',shadowOpacity:0.2,shadowRadius:13,elevation:5},
  statItem:{flex:1,alignItems:'center',justifyContent:'center',gap:2},
  statNumber:{fontSize:17,fontWeight:'800',color:'#fff'},
  statLabel:{fontSize:12,color:'rgba(255,255,255,0.84)'},
  statDivider:{width:1,height:54,backgroundColor:'rgba(207,126,255,0.45)'},
  sectionHeading:{flexDirection:'row',alignItems:'center',gap:9,marginTop:3,marginBottom:8},
  sectionTitle:{fontSize:16,fontWeight:'800',color:'#fff'},
  intentions:{height:53,borderRadius:28,flexDirection:'row',alignItems:'center',gap:10,paddingHorizontal:15,marginBottom:16},
  intentionText:{flex:1,color:'#fff',fontWeight:'700',fontSize:15},
  bioCard:{minHeight:66,borderRadius:20,paddingHorizontal:15,paddingVertical:12,flexDirection:'row',alignItems:'center',justifyContent:'space-between',backgroundColor:'rgba(75,32,45,0.55)',borderWidth:1,borderColor:'rgba(224,128,133,0.35)',marginBottom:15},
  bioText:{flex:1,color:'#fff',fontSize:15,lineHeight:21,marginRight:10},
  pencilButton:{width:34,height:34,borderRadius:17,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(176,82,245,0.65)',borderWidth:1,borderColor:'rgba(255,255,255,0.22)'},
  interestsRow:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:8,marginBottom:17},
  interestChip:{paddingHorizontal:13,paddingVertical:8,borderRadius:20,backgroundColor:'rgba(75,32,45,0.55)',borderWidth:1,borderColor:'rgba(224,128,133,0.48)'},
  interestText:{fontSize:13,fontWeight:'700',color:'#ffc4d2'},
  addInterests:{minWidth:146,height:39,paddingHorizontal:13,borderRadius:22,flexDirection:'row',alignItems:'center',gap:7,backgroundColor:'rgba(75,32,45,0.58)',borderWidth:1,borderColor:'rgba(224,128,133,0.52)'},
  addInterestSmall:{width:38,height:38,borderRadius:19,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(75,32,45,0.58)',borderWidth:1,borderColor:'rgba(224,128,133,0.52)'},
  photosHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:9},
  manageText:{fontSize:14,fontWeight:'800',color:'#f20b5f'},
  photosRow:{flexDirection:'row',alignItems:'center',gap:12},
  photoThumb:{width:100,height:118,borderRadius:16,borderWidth:1.5,borderColor:'rgba(255,156,235,0.78)'},
  addPhoto:{width:100,height:118,borderRadius:16,alignItems:'center',justifyContent:'center',borderWidth:1.5,borderStyle:'dashed',borderColor:'rgba(202,76,224,0.78)',backgroundColor:'rgba(36,25,80,0.35)'},
  addPhotoText:{fontSize:12,fontWeight:'700',color:'#ff6b8f',marginTop:4},
});
function ProfileDetails({user}:any){const p=usePalette();return <View><Text style={[s.label,{color:p.text}]}>Dating intentions</Text><View style={[s.intention,{backgroundColor:p.dark?'#421332':'#ffe8ef'}]}><Text>💗</Text><Text style={s.pinkText}>{user?.goals?.join(' · ')||'Add your dating intentions'}</Text></View><Text style={[s.label,{color:p.text}]}>About me</Text><Text style={[s.detail,{color:p.muted}]}>{user?.bio||'Add a short bio to your profile.'}</Text>{user?.jobTitle||user?.education?<Text style={[s.detail,{color:p.muted,marginTop:4}]}>{[user.jobTitle,user.education].filter(Boolean).join(' · ')}</Text>:null}<Text style={[s.label,{color:p.text}]}>Interests</Text><View style={s.chips}>{(user?.interests??[]).map((x:string)=><View key={x} style={[s.chip,{backgroundColor:p.dark?'#491334':'#ffe8ef'}]}><Text style={s.chipText}>{x}</Text></View>)}</View></View>}

export function LikesScreen({navigation}:any){
  const p=usePalette(); const {token}=useAuth(); const [likes,setLikes]=useState<any[]>([]); const [query,setQuery]=useState(''); const [loading,setLoading]=useState(true);
  const load=useCallback(async()=>{if(!token)return;try{const data=await apiRequest<{profiles?:any[]}>(token,'/likes/received');setLikes(data.profiles??[]);}catch(e:any){Alert.alert('Could not load likes',e.message);}finally{setLoading(false);}},[token]);
  useEffect(()=>{load();},[load]);
  const act=async(profile:any,likeBack:boolean)=>{if(!token)return;try{if(likeBack){const result=await apiRequest<{match:any}>(token,`/likes/${profile.id}`,{method:'POST'});if(result.match)Alert.alert('It’s a match!',`You and ${profile.name} can start chatting.`);}else await apiRequest(token,`/likes/${profile.id}`,{method:'DELETE'});await load();}catch(e:any){Alert.alert('Could not update like',e.message);}};
  const visible=likes.filter(x=>(x.name??'').toLowerCase().includes(query.toLowerCase()));
  return <View style={[s.page,{backgroundColor:p.bg}]}><Header title="Likes You" back navigation={navigation}/><ScrollView contentContainerStyle={s.scroll}><Search placeholder="Search likes..." value={query} onChangeText={setQuery}/><View style={s.sectionHead}><View><Text style={[s.sectionTitle,{color:p.text}]}>Likes you · {likes.length}</Text><Text style={[s.sub,{color:p.muted}]}>They liked you. Like back to match.</Text></View></View>{loading?<ActivityIndicator color={pink} style={{marginTop:28}}/>:<View style={s.likeGrid}>{visible.map(profile=><View key={profile.id} style={s.likeCard}><TouchableOpacity onPress={()=>Alert.alert(profile.name,profile.bio||'')}><Image source={{uri:profile.images?.[0]||photos.emily}} style={s.likeImage}/><LinearGradient colors={['transparent','rgba(0,0,0,.9)']} style={s.likeCaption}><Text style={s.likeName}>{profile.name}{profile.age?`, ${profile.age}`:''}</Text><Text style={s.likeDistance}>{profile.city||''}</Text></LinearGradient></TouchableOpacity><View style={s.likeActions}><TouchableOpacity onPress={()=>act(profile,false)} style={s.pass}><Icon name="close" size={22}/></TouchableOpacity><TouchableOpacity onPress={()=>act(profile,true)} style={s.likeBack}><Icon name="heart-outline" color="#fff"/><Text style={s.likeBackText}>Like back</Text></TouchableOpacity></View></View>)}</View>}{!loading&&visible.length===0?<Text style={[s.emptySearch,{color:p.muted}]}>No likes to show</Text>:null}</ScrollView></View>;
}

export function ConnectionsScreen({navigation}:any){
  const p=usePalette(); const {token}=useAuth(); const [tab,setTab]=useState('All'); const [query,setQuery]=useState(''); const [data,setData]=useState<any[]>([]); const [loading,setLoading]=useState(true);
  useEffect(()=>{if(!token)return;apiRequest<{connections?:any[]}>(token,'/connections').then(result=>setData(result.connections??[])).catch((e:any)=>Alert.alert('Could not load connections',e.message)).finally(()=>setLoading(false));},[token]);
  const visible=data.filter(item=>{const user=item.user??{};const friends=(user.goals??[]).some((x:string)=>x.toLowerCase().includes('friend'));return (tab==='All'||(tab==='Friends'?friends:!friends))&&(user.name??'').toLowerCase().includes(query.toLowerCase());});
  return <View style={[s.page,{backgroundColor:p.bg}]}><Header title="Connections" back navigation={navigation}/><ScrollView contentContainerStyle={s.scroll}><Search placeholder="Search connections" value={query} onChangeText={setQuery}/><Text style={[s.connectionsTitle,{color:p.text}]}>Your connections · {data.length}</Text><Text style={[s.sub,{color:p.muted}]}>People you’ve connected with.</Text><View style={s.tabs}>{['All','Dating','Friends'].map(x=><Pill key={x} label={x} active={tab===x} onPress={()=>setTab(x)}/>)}</View>{loading?<ActivityIndicator color={pink}/>:visible.map(item=>{const person=item.user;return <TouchableOpacity onPress={()=>navigation.getParent()?.navigate('Chats',{screen:'Conversation',params:{user:person,chatId:person.id}})} key={item.id} style={[s.connection,{borderBottomColor:p.line}]}><Avatar uri={person.images?.[0]||photos.sara} online/><View style={s.chatCopy}><Text style={[s.connectionName,{color:p.text}]}>{person.name}{person.age?`, ${person.age}`:''}</Text><Text style={[s.detail,{color:p.muted}]}>{person.city||person.interests?.slice(0,2).join(' · ')}</Text></View><Icon name="chatbubble-outline" size={23} color={p.text}/><Icon name="chevron-forward" size={20} color={p.text}/></TouchableOpacity>;})}{!loading&&visible.length===0?<Text style={[s.emptySearch,{color:p.muted}]}>No connections found</Text>:null}</ScrollView></View>;
}

export function EditProfileScreen({navigation}:any){
  const p=usePalette();
  const {user,updateProfile}=useAuth();
  const [name,setName]=useState(user?.name||'');
  const [age,setAge]=useState(String(user?.age??''));
  const [bio,setBio]=useState(user?.bio||'');
  const [city,setCity]=useState(user?.city||'');
  const [job,setJob]=useState(user?.jobTitle||'');
  const [education,setEducation]=useState(user?.education||'');
  const [routine,setRoutine]=useState(user?.dailyRoutine||'');
  const [additional,setAdditional]=useState(user?.additionalInfo||'');
  const [goals,setGoals]=useState(user?.goals??[]);
  const [interests,setInterests]=useState(user?.interests??[]);
  const [newInterest,setNewInterest]=useState('');
  const [images,setImages]=useState(user?.images??[]);
  const [saving,setSaving]=useState(false);

  const save=async()=>{
    const parsedAge=Number(age);
    if(!name.trim()){Alert.alert('Name required','Enter your name to save the profile.');return;}
    if(!Number.isInteger(parsedAge)||parsedAge<18||parsedAge>100){Alert.alert('Invalid age','Enter an age from 18 to 100.');return;}
    setSaving(true);
    try{
      await updateProfile({name:name.trim(),age:parsedAge,bio,city,jobTitle:job,education,dailyRoutine:routine,additionalInfo:additional,goals,interests,images});
      Alert.alert('Profile saved','Your changes have been saved.');
      navigation.goBack();
    }catch(e:any){Alert.alert('Could not save',e?.message||'Please try again.');}
    finally{setSaving(false);}
  };
  const choosePhoto=()=>launchImageLibrary({mediaType:'photo',selectionLimit:1,includeBase64:true,maxWidth:720,maxHeight:720,quality:0.5},response=>{
    if(response.didCancel||response.errorCode)return;
    const asset=response.assets?.[0];
    if(!asset?.base64){Alert.alert('Could not add photo','Please choose another image.');return;}
    const dataUri=`data:${asset.type||'image/jpeg'};base64,${asset.base64}`;
    setImages(items=>items.length>=6?items:[...items,dataUri]);
  });
  const addInterest=()=>{
    const value=newInterest.trim();
    if(value&&!interests.includes(value))setInterests(items=>[...items,value]);
    setNewInterest('');
  };
  const Field=({label,value,onChangeText,multiline=false,keyboardType}:any)=><View style={editGlassStyles.fieldWrap}>
    <Text style={editGlassStyles.fieldLabel}>{label}</Text>
    <TextInput value={value} onChangeText={onChangeText} multiline={multiline} keyboardType={keyboardType} placeholder={label} placeholderTextColor="rgba(232,207,246,0.52)" style={[editGlassStyles.input,multiline&&editGlassStyles.multilineInput]}/>
  </View>;

  return <View style={editGlassStyles.container}>
    <StatusBar barStyle="light-content"/>
    <LinearGradient colors={['#07131d','#0a1721','#0a1721','#0a1721','#762333']} locations={[0,0.22,0.52,0.8,1]} start={{x:0,y:0.05}} end={{x:1,y:0.95}} style={StyleSheet.absoluteFillObject}/>
    <View pointerEvents="none" style={editGlassStyles.glowLeft}/>
    <View pointerEvents="none" style={editGlassStyles.glowRight}/>
    <View style={editGlassStyles.header}>
      <TouchableOpacity onPress={()=>navigation.goBack()} style={editGlassStyles.backButton} accessibilityLabel="Go back"><Icon name="chevron-back" size={25} color="#fff"/></TouchableOpacity>
      <View style={editGlassStyles.headerTitleWrap}><Text style={editGlassStyles.headerTitle}>{p.t('Edit profile')}</Text><Text style={editGlassStyles.headerSubtitle}>{p.t('Make it yours')}</Text></View>
      <TouchableOpacity disabled={saving} onPress={save} style={editGlassStyles.headerSave}><Text style={editGlassStyles.headerSaveText}>{saving?'Saving…':p.t('Save')}</Text></TouchableOpacity>
    </View>
    <ScrollView contentContainerStyle={editGlassStyles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <View style={editGlassStyles.sectionHead}><Icon name="images" size={20} color="#f20b5f"/><Text style={editGlassStyles.sectionTitle}>{p.t('Photos')}</Text><Text style={editGlassStyles.sectionHint}>{images.length}/6</Text></View>
      <Text style={editGlassStyles.helper}>Choose up to six photos for your profile.</Text>
      <View style={editGlassStyles.photoGrid}>
        {images.map((uri,index)=><View key={`${index}-${uri.slice(0,30)}`} style={editGlassStyles.photoWrap}>
          <Image source={{uri}} style={editGlassStyles.photo}/>
          <TouchableOpacity style={editGlassStyles.removePhoto} onPress={()=>Alert.alert('Remove photo?','Remove this photo from your profile?', [{text:'Cancel',style:'cancel'},{text:'Remove',style:'destructive',onPress:()=>setImages(items=>items.filter((_,i)=>i!==index))}])} accessibilityLabel="Remove photo"><Icon name="close" size={15} color="#fff"/></TouchableOpacity>
        </View>)}
        {images.length<6&&<TouchableOpacity onPress={choosePhoto} style={editGlassStyles.addPhoto}><Icon name="add" size={30} color="#f04472"/><Text style={editGlassStyles.addPhotoText}>{p.t('Add photo')}</Text></TouchableOpacity>}
      </View>

      <View style={editGlassStyles.sectionHead}><Icon name="person" size={20} color="#f20b5f"/><Text style={editGlassStyles.sectionTitle}>{p.t('Basic info')}</Text></View>
      <View style={editGlassStyles.inlineFields}><View style={{flex:1}}><Field label={p.t('Name')} value={name} onChangeText={setName}/></View><View style={editGlassStyles.ageField}><Field label={p.t('Age')} value={age} onChangeText={setAge} keyboardType="number-pad"/></View></View>
      <Field label={p.t('City')} value={city} onChangeText={setCity}/>
      <Field label={p.t('About me')} value={bio} onChangeText={setBio} multiline/>

      <View style={editGlassStyles.sectionHead}><Icon name="heart" size={20} color="#f20b5f"/><Text style={editGlassStyles.sectionTitle}>{p.t('Dating intentions')}</Text></View>
      <View style={editGlassStyles.chips}>{['Long-term relationship','Something casual','Friendship'].map(goal=>{
        const selected=goals.includes(goal);
        return <TouchableOpacity key={goal} onPress={()=>setGoals(items=>items.includes(goal)?items.filter(item=>item!==goal):[...items,goal])} style={[editGlassStyles.chip,selected&&editGlassStyles.chipSelected]}><Text style={[editGlassStyles.chipText,selected&&editGlassStyles.chipTextSelected]}>{selected?'✓  ':''}{goal}</Text></TouchableOpacity>;
      })}</View>

      <View style={editGlassStyles.sectionHead}><Icon name="star" size={20} color="#f20b5f"/><Text style={editGlassStyles.sectionTitle}>Interests</Text></View>
      <View style={editGlassStyles.chips}>{interests.map((item:string)=><TouchableOpacity onPress={()=>setInterests(items=>items.filter(value=>value!==item))} key={item} style={editGlassStyles.chip}><Text style={editGlassStyles.chipText}>{item}  ×</Text></TouchableOpacity>)}</View>
      <View style={editGlassStyles.addInterestRow}><TextInput value={newInterest} onChangeText={setNewInterest} onSubmitEditing={addInterest} placeholder="Add an interest" placeholderTextColor="rgba(232,207,246,0.52)" style={editGlassStyles.interestInput}/><TouchableOpacity onPress={addInterest} style={editGlassStyles.addInterestButton}><Icon name="add" size={22} color="#fff"/></TouchableOpacity></View>
      <Text style={editGlassStyles.helper}>Tap an interest to remove it.</Text>

      <View style={editGlassStyles.sectionHead}><Icon name="briefcase" size={20} color="#f20b5f"/><Text style={editGlassStyles.sectionTitle}>{p.t('Work & education')}</Text></View>
      <Field label={p.t('Job title')} value={job} onChangeText={setJob}/>
      <Field label={p.t('Education')} value={education} onChangeText={setEducation}/>
      <View style={editGlassStyles.sectionHead}><Icon name="sparkles" size={20} color="#f20b5f"/><Text style={editGlassStyles.sectionTitle}>{p.t('Lifestyle')}</Text></View>
      <Field label={p.t('Daily routine')} value={routine} onChangeText={setRoutine}/>
      <Field label={p.t('Additional info')} value={additional} onChangeText={setAdditional} multiline/>
      <TouchableOpacity disabled={saving} onPress={save} activeOpacity={0.86} style={editGlassStyles.saveButton}>
        <LinearGradient colors={['#f04472','#d9004f','#762333']} start={{x:0,y:0.5}} end={{x:1,y:0.5}} style={editGlassStyles.saveGradient}/>
        <Icon name="checkmark-circle-outline" size={22} color="#fff"/><Text style={editGlassStyles.saveButtonText}>{saving?'Saving…':p.t('Save profile')}</Text>
      </TouchableOpacity>
    </ScrollView>
  </View>;
}

const editGlassStyles = StyleSheet.create({
  container:{flex:1,backgroundColor:'#07131d'},
  glowLeft:{position:'absolute',top:20,left:-155,width:290,height:620,borderRadius:160,backgroundColor:'rgba(169,31,53,0.18)'},
  glowRight:{position:'absolute',right:-155,top:330,width:300,height:650,borderRadius:160,backgroundColor:'rgba(118,35,51,0.2)'},
  header:{paddingTop:42,paddingHorizontal:20,paddingBottom:12,flexDirection:'row',alignItems:'center',gap:12},
  backButton:{width:42,height:42,borderRadius:21,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(120,85,215,0.25)',borderWidth:1,borderColor:'rgba(255,255,255,0.2)'},
  headerTitleWrap:{flex:1},
  headerTitle:{fontSize:23,fontWeight:'900',color:'#fff'},
  headerSubtitle:{fontSize:12,color:'rgba(255,255,255,0.65)',marginTop:2},
  headerSave:{paddingHorizontal:17,paddingVertical:9,borderRadius:20,backgroundColor:'rgba(237,42,150,0.23)',borderWidth:1,borderColor:'rgba(255,111,213,0.65)'},
  headerSaveText:{fontSize:14,fontWeight:'800',color:'#ff91a9'},
  scroll:{paddingHorizontal:20,paddingTop:8,paddingBottom:34},
  sectionHead:{flexDirection:'row',alignItems:'center',gap:9,marginTop:14,marginBottom:6},
  sectionTitle:{fontSize:17,fontWeight:'800',color:'#fff'},
  sectionHint:{marginLeft:'auto',fontSize:12,fontWeight:'700',color:'#ff91a9'},
  helper:{fontSize:12,color:'rgba(255,255,255,0.65)',marginBottom:10},
  photoGrid:{flexDirection:'row',flexWrap:'wrap',gap:9,marginBottom:3},
  photoWrap:{position:'relative'},
  photo:{width:(width-67)/3,height:124,borderRadius:16,borderWidth:1.5,borderColor:'rgba(255,151,232,0.75)'},
  removePhoto:{position:'absolute',right:6,top:6,width:25,height:25,borderRadius:13,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(31,20,65,0.86)',borderWidth:1,borderColor:'rgba(255,255,255,0.35)'},
  addPhoto:{width:(width-67)/3,height:124,borderRadius:16,alignItems:'center',justifyContent:'center',borderWidth:1.5,borderStyle:'dashed',borderColor:'rgba(208,86,224,0.8)',backgroundColor:'rgba(36,25,80,0.35)'},
  addPhotoText:{fontSize:12,fontWeight:'700',color:'#ff91a9',marginTop:4},
  inlineFields:{flexDirection:'row',gap:10},
  ageField:{width:94},
  fieldWrap:{marginBottom:10},
  fieldLabel:{fontSize:12,fontWeight:'700',color:'#ff91a9',marginBottom:6,marginLeft:3},
  input:{minHeight:46,paddingHorizontal:13,paddingVertical:10,borderRadius:15,borderWidth:1,borderColor:'rgba(255,105,205,0.34)',backgroundColor:'rgba(45,32,100,0.55)',fontSize:15,color:'#fff'},
  multilineInput:{minHeight:96,textAlignVertical:'top'},
  chips:{flexDirection:'row',flexWrap:'wrap',gap:8,marginBottom:7},
  chip:{paddingHorizontal:13,paddingVertical:9,borderRadius:20,backgroundColor:'rgba(75,32,45,0.58)',borderWidth:1,borderColor:'rgba(224,128,133,0.45)'},
  chipSelected:{backgroundColor:'rgba(228,28,140,0.45)',borderColor:'#ff91a9'},
  chipText:{fontSize:13,fontWeight:'700',color:'#ffc4d2'},
  chipTextSelected:{color:'#fff'},
  addInterestRow:{flexDirection:'row',alignItems:'center',gap:8,marginTop:4},
  interestInput:{flex:1,height:44,paddingHorizontal:14,borderRadius:23,borderWidth:1,borderColor:'rgba(224,128,133,0.4)',backgroundColor:'rgba(75,32,45,0.58)',color:'#fff'},
  addInterestButton:{width:42,height:42,borderRadius:21,alignItems:'center',justifyContent:'center',backgroundColor:'#d9004f',borderWidth:1,borderColor:'rgba(255,255,255,0.35)'},
  saveButton:{height:52,borderRadius:28,marginTop:20,marginBottom:18,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:9,overflow:'hidden',borderWidth:1,borderColor:'rgba(255,255,255,0.5)',shadowColor:'#f20b5f',shadowOpacity:0.65,shadowRadius:13,elevation:8},
  saveGradient:{...StyleSheet.absoluteFillObject},
  saveButtonText:{fontSize:16,fontWeight:'800',color:'#fff'},
});

export function AmorviScreen(){
  const p=usePalette();
  const {token,updateLocation,proximityEnabled,setProximityEnabled}=useAuth();
  const [tab,setTab]=useState('Discover');
  const [profiles,setProfiles]=useState<any[]>([]);
  const [index,setIndex]=useState(0);
  const [loading,setLoading]=useState(false);
  const [loadError,setLoadError]=useState('');

  const load=useCallback(async()=>{
    if(!token)return;
    setLoading(true);
    setLoadError('');
    try{
      const path=tab==='Discover'?'/users/nearby':tab==='Rings'?'/rings':'/interested';
      const result=await apiRequest<any>(token,path);
      const items=tab==='Discover'?result.users??[]:tab==='Rings'?(result.rings??[]).map((ring:any)=>({...ring.user,ringCreatedAt:ring.createdAt})):result.profiles??[];
      setProfiles(items);
      setIndex(0);
    }catch(e:any){setProfiles([]);setLoadError(e.message||'Could not load profiles.');}
    finally{setLoading(false);}
  },[token,tab]);
  useEffect(()=>{load();},[load]);
  const current=profiles[index];
  const togglePresence=async()=>{
    try{await setProximityEnabled(!proximityEnabled);}
    catch(e:any){Alert.alert('Could not update proximity',e.message);}
  };
  const act=async(action:string)=>{
    if(!token||!current)return;
    try{
      if(tab==='Rings'&&action==='remove')await apiRequest(token,`/rings/${current.id}`,{method:'DELETE'});
      else if(tab==='Saved'&&action==='remove')await apiRequest(token,`/interested/${current.id}`,{method:'DELETE'});
      else if(action==='ring'){
        const result=await apiRequest<any>(token,`/rings/${current.id}`,{method:'POST'});
        if(result.matched)Alert.alert('Mutual alarm match',`You and ${current.name} both rang each other within 10 meters. Chat is unlocked.`);
        else Alert.alert('Ring sent privately',`${current.name} will only see an anonymous alarm when nearby. You will match if they ring you too within 10 meters.`);
      }else if(action==='save')await apiRequest(token,`/interested/${current.id}`,{method:'POST'});
      else if(action==='pass')await apiRequest(token,`/passes/${current.id}`,{method:'POST'});
      setProfiles(items=>items.filter((_,i)=>i!==index));
      setIndex(0);
    }catch(e:any){Alert.alert('Could not update profile',e.message);}
  };

  return <View style={amorviGlassStyles.container}>
    <StatusBar barStyle="light-content"/>
    <LinearGradient colors={['#07131d','#0a1721','#07131d','#0a1721','#762333']} locations={[0,0.22,0.52,0.78,1]} start={{x:0,y:0.05}} end={{x:1,y:0.95}} style={StyleSheet.absoluteFillObject}/>
    <View pointerEvents="none" style={amorviGlassStyles.glowLeft}/>
    <View pointerEvents="none" style={amorviGlassStyles.glowRight}/>
    <ScrollView contentContainerStyle={amorviGlassStyles.scroll} showsVerticalScrollIndicator={false}>
      <View style={amorviGlassStyles.header}>
        <View style={amorviGlassStyles.brand}><Icon name="heart" size={33} color="#ff6b8f"/><View><Text style={amorviGlassStyles.logo}>Amorvi</Text><Text style={amorviGlassStyles.subtitle}>{p.t('Discover your connection')}</Text></View></View>
        <TouchableOpacity onPress={togglePresence} style={[amorviGlassStyles.locationButton,proximityEnabled&&amorviGlassStyles.presenceActive]} accessibilityLabel={proximityEnabled?'Pause proximity presence':'Enable proximity presence'}><Icon name={proximityEnabled?'radio-button-on':'radio-button-off'} size={22} color="#fff"/></TouchableOpacity>
      </View>
      <View style={amorviGlassStyles.tabs}>
        {['Discover','Rings','Saved'].map((item,indexTab)=>{
          const icon=indexTab===0?'sparkles':indexTab===1?'radio-button-on':'bookmark';
          return <TouchableOpacity key={item} onPress={()=>setTab(item)} activeOpacity={0.86} style={amorviGlassStyles.tabWrap}>
            {tab===item?<LinearGradient colors={['#f04472','#d9004f']} style={[amorviGlassStyles.tab,amorviGlassStyles.tabActive]}><Icon name={icon} size={18} color="#fff"/><Text style={amorviGlassStyles.tabText}>{p.t(item)}</Text></LinearGradient>:<View style={amorviGlassStyles.tab}><Icon name={icon} size={18} color="#fff"/><Text style={amorviGlassStyles.tabText}>{p.t(item)}</Text></View>}
          </TouchableOpacity>;
        })}
      </View>
      <View style={amorviGlassStyles.locationLabel}><Icon name="location" size={17} color="#ff6b8f"/><Text style={amorviGlassStyles.locationLabelText}>{current?.city||p.t(proximityEnabled?'People near you':'Proximity paused')}</Text><TouchableOpacity onPress={togglePresence}><Text style={amorviGlassStyles.changeLocation}>{p.t(proximityEnabled?'Pause':'Enable')}</Text></TouchableOpacity></View>
      {loading?<ActivityIndicator color="#ff6b8f" size="large" style={{marginTop:90}}/>:current?(
        <View style={amorviGlassStyles.profileCard}>
          <Image source={{uri:current.images?.[0]||photos.emily}} style={amorviGlassStyles.profileImage}/>
          <LinearGradient colors={['transparent','rgba(12,12,40,0.25)','rgba(14,10,40,0.94)']} locations={[0,0.42,1]} style={amorviGlassStyles.profileShade}/>
          <View style={amorviGlassStyles.cardContent}>
            <View style={amorviGlassStyles.distancePill}><Icon name="location-outline" size={14} color="#fff"/><Text style={amorviGlassStyles.distanceText}>{current.city||'Nearby'}{current.distance!=null?` · ${(current.distance/1000).toFixed(1)} km`:''}</Text></View>
            <Text style={amorviGlassStyles.personName}>{current.name}{current.age?`, ${current.age}`:''}</Text>
            <Text numberOfLines={3} style={amorviGlassStyles.personBio}>{current.bio||p.t('Say hello and start a conversation.')}</Text>
            <View style={amorviGlassStyles.interests}>{(current.interests??[]).slice(0,3).map((item:string)=><View key={item} style={amorviGlassStyles.interest}><Text style={amorviGlassStyles.interestText}>{item}</Text></View>)}</View>
          </View>
        </View>
      ):(
        <View style={amorviGlassStyles.emptyCard}>
          <View style={amorviGlassStyles.emptyIcon}><Icon name={loadError?'cloud-offline-outline':tab==='Saved'?'bookmark-outline':tab==='Rings'?'radio-button-on':'sparkles-outline'} size={38} color="#ff91a9"/></View>
          <Text style={amorviGlassStyles.emptyTitle}>{p.t(loadError?'Could not load profiles':tab==='Discover'?'No profiles nearby':tab==='Saved'?'No saved profiles yet':'No active rings')}</Text>
          <Text style={amorviGlassStyles.emptyCopy}>{loadError||p.t(tab==='Discover'?'Enable proximity to find active people nearby.':tab==='Saved'?'Profiles you save will appear here.':'Your private rings will appear here.')}</Text>
          <TouchableOpacity onPress={loadError.toLowerCase().includes('proximity')?togglePresence:load} style={amorviGlassStyles.retryButton}>
            <LinearGradient colors={['#f04472','#d9004f','#762333']} start={{x:0,y:0.5}} end={{x:1,y:0.5}} style={amorviGlassStyles.retryGradient}/>
            <Icon name={loadError.toLowerCase().includes('proximity')?'radio-button-on':'refresh'} size={19} color="#fff"/><Text style={amorviGlassStyles.retryText}>{p.t(loadError.toLowerCase().includes('proximity')?'Enable proximity':'Try again')}</Text>
          </TouchableOpacity>
        </View>
      )}
      {current&&<View style={amorviGlassStyles.actions}>
        {tab==='Discover'?<>
          <TouchableOpacity onPress={()=>act('pass')} style={amorviGlassStyles.secondaryAction}><Icon name="close" size={28} color="#fff"/></TouchableOpacity>
          <TouchableOpacity onPress={()=>act('ring')} style={amorviGlassStyles.likeAction}><LinearGradient colors={['#f04472','#d9004f']} style={amorviGlassStyles.actionGradient}/><Icon name="radio-button-on" size={29} color="#fff"/><Text style={amorviGlassStyles.likeBackText}>Ring</Text></TouchableOpacity>
          <TouchableOpacity onPress={()=>act('save')} style={amorviGlassStyles.secondaryAction}><Icon name="bookmark" size={23} color="#fff"/></TouchableOpacity>
        </>:<>
          <TouchableOpacity onPress={()=>act('remove')} style={amorviGlassStyles.secondaryAction}><Icon name="close" size={27} color="#fff"/></TouchableOpacity>
          <TouchableOpacity onPress={()=>act(tab==='Rings'?'remove':'ring')} style={amorviGlassStyles.likeAction}><LinearGradient colors={['#f04472','#d9004f']} style={amorviGlassStyles.actionGradient}/><Icon name={tab==='Rings'?'radio-button-on':'heart'} size={28} color="#fff"/><Text style={amorviGlassStyles.likeBackText}>{p.t(tab==='Rings'?'Cancel ring':'Ring')}</Text></TouchableOpacity>
        </>}
      </View>}
    </ScrollView>
  </View>;
}

const amorviGlassStyles = StyleSheet.create({
  container:{flex:1,backgroundColor:'#07131d'},
  glowLeft:{position:'absolute',top:20,left:-155,width:290,height:640,borderRadius:160,backgroundColor:'rgba(169,31,53,0.17)'},
  glowRight:{position:'absolute',right:-150,top:280,width:300,height:650,borderRadius:160,backgroundColor:'rgba(118,35,51,0.2)'},
  scroll:{paddingHorizontal:20,paddingTop:44,paddingBottom:35},
  header:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:23},
  brand:{flexDirection:'row',alignItems:'center',gap:10},
  logo:{fontSize:25,fontWeight:'900',color:'#fff'},
  subtitle:{fontSize:11,color:'rgba(255,255,255,0.72)',marginTop:1},
  locationButton:{width:46,height:46,borderRadius:23,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(125,86,237,0.23)',borderWidth:1,borderColor:'rgba(255,255,255,0.22)',shadowColor:'#762333',shadowOpacity:0.4,shadowRadius:10,elevation:6},
  presenceActive:{backgroundColor:'rgba(169,31,53,0.5)',borderColor:'rgba(224,128,133,0.8)'},
  tabs:{flexDirection:'row',gap:7,marginBottom:13},
  tabWrap:{flex:1},
  tab:{height:43,borderRadius:24,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:5,backgroundColor:'rgba(75,32,45,0.23)',borderWidth:1,borderColor:'rgba(255,255,255,0.14)'},
  tabActive:{borderColor:'rgba(255,255,255,0.62)',shadowColor:'#f20b5f',shadowOpacity:0.55,shadowRadius:10,elevation:7},
  tabText:{fontSize:12,fontWeight:'700',color:'#fff'},
  locationLabel:{height:39,flexDirection:'row',alignItems:'center',gap:7,marginBottom:12,paddingHorizontal:12,borderRadius:20,backgroundColor:'rgba(45,34,101,0.45)',borderWidth:1,borderColor:'rgba(255,255,255,0.15)'},
  locationLabelText:{flex:1,fontSize:13,fontWeight:'700',color:'#fff'},
  changeLocation:{fontSize:12,fontWeight:'800',color:'#ff6b8f'},
  profileCard:{width:'100%',height:450,borderRadius:26,overflow:'hidden',borderWidth:1.5,borderColor:'rgba(255,143,226,0.73)',backgroundColor:'rgba(45,30,91,0.72)',shadowColor:'#f20b5f',shadowOpacity:0.45,shadowRadius:17,elevation:10},
  profileImage:{...StyleSheet.absoluteFillObject,width:'100%',height:'100%',resizeMode:'cover'},
  profileShade:{...StyleSheet.absoluteFillObject},
  cardContent:{position:'absolute',left:18,right:18,bottom:18},
  distancePill:{alignSelf:'flex-start',height:29,paddingHorizontal:10,borderRadius:16,flexDirection:'row',alignItems:'center',gap:5,backgroundColor:'rgba(44,33,87,0.65)',borderWidth:1,borderColor:'rgba(255,255,255,0.24)',marginBottom:9},
  distanceText:{fontSize:12,fontWeight:'700',color:'#fff'},
  personName:{fontSize:27,fontWeight:'900',color:'#fff',textShadowColor:'rgba(0,0,0,0.38)',textShadowRadius:8},
  personBio:{fontSize:13,lineHeight:19,color:'rgba(255,255,255,0.88)',marginTop:5},
  interests:{flexDirection:'row',flexWrap:'wrap',gap:7,marginTop:12},
  interest:{paddingHorizontal:11,paddingVertical:6,borderRadius:17,backgroundColor:'rgba(101,46,139,0.65)',borderWidth:1,borderColor:'rgba(255,145,226,0.5)'},
  interestText:{fontSize:12,fontWeight:'700',color:'#ffe8ef'},
  actions:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:23,marginTop:19,marginBottom:6},
  secondaryAction:{width:54,height:54,borderRadius:27,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(77,55,142,0.42)',borderWidth:1.2,borderColor:'rgba(255,255,255,0.34)',shadowColor:'#762333',shadowOpacity:0.27,shadowRadius:9,elevation:5},
  likeAction:{minWidth:72,height:60,paddingHorizontal:18,borderRadius:32,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8,overflow:'hidden',borderWidth:1,borderColor:'rgba(255,255,255,0.55)',shadowColor:'#f20b5f',shadowOpacity:0.62,shadowRadius:13,elevation:8},
  actionGradient:{...StyleSheet.absoluteFillObject},
  likeBackText:{fontSize:14,fontWeight:'800',color:'#fff'},
  emptyCard:{minHeight:390,alignItems:'center',justifyContent:'center',paddingHorizontal:28,borderRadius:26,backgroundColor:'rgba(75,32,45,0.48)',borderWidth:1,borderColor:'rgba(255,255,255,0.19)',marginTop:4},
  emptyIcon:{width:76,height:76,borderRadius:38,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(169,31,53,0.18)',borderWidth:1,borderColor:'rgba(224,128,133,0.45)',marginBottom:17},
  emptyTitle:{fontSize:20,fontWeight:'900',color:'#fff',textAlign:'center'},
  emptyCopy:{fontSize:14,lineHeight:21,color:'rgba(255,255,255,0.72)',textAlign:'center',marginTop:8},
  retryButton:{height:46,minWidth:150,paddingHorizontal:18,borderRadius:24,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8,overflow:'hidden',borderWidth:1,borderColor:'rgba(255,255,255,0.48)',marginTop:19},
  retryGradient:{...StyleSheet.absoluteFillObject},
  retryText:{fontSize:14,fontWeight:'800',color:'#fff'},
});

export function RadarScreen(){
  const p=usePalette(); const {token,updateLocation}=useAuth(); const [mode,setMode]=useState('Love'); const [interest,setInterest]=useState('All interests'); const [profiles,setProfiles]=useState<any[]>([]); const [index,setIndex]=useState(0); const [loading,setLoading]=useState(false); const [error,setError]=useState('');
  const visibleProfiles=profiles.filter(profile=>{
    const goals=(profile.goals??[]).join(' ').toLowerCase();
    const modeMatches=!goals || (mode==='Love'
      ? /date|relationship|love/.test(goals)
      : mode==='Friends'
        ? /friend|social|network/.test(goals)
        : /event|activity|community/.test(goals));
    const interests=(profile.interests??[]).map((value:string)=>value.toLowerCase());
    const interestMatches=interest==='All interests'||interests.some((value:string)=>value.includes(interest.toLowerCase()));
    return modeMatches&&interestMatches;
  });
  const current=visibleProfiles[index];
  const load=useCallback(async()=>{if(!token)return;setLoading(true);setError('');try{const result=await apiRequest<{users?:any[]}>(token,'/users/nearby');setProfiles(result.users??[]);setIndex(0);}catch(e:any){setProfiles([]);setError(e.message||'Could not load nearby profiles.');}finally{setLoading(false);}},[token]);
  useEffect(()=>{load();},[load]);
  const setNearbyLocation=async()=>{try{const point=await getDeviceLocation();await updateLocation(point.latitude,point.longitude);await load();}catch(e:any){Alert.alert('Location unavailable',e.message);}};
  const act=async(action:'connect'|'pass'|'like')=>{if(!token||!current)return;try{if(action==='connect')await apiRequest(token,`/connections/${current.id}`,{method:'POST'});else if(action==='like'){const result=await apiRequest<any>(token,`/likes/${current.id}`,{method:'POST'});if(result.match)Alert.alert('It’s a match!',`You and ${current.name} can start chatting.`);}else await apiRequest(token,`/passes/${current.id}`,{method:'POST'});setProfiles(items=>items.filter(profile=>profile.id!==current.id));setIndex(0);}catch(e:any){Alert.alert('Could not update profile',e.message);}};
  return <View style={[s.page,{backgroundColor:p.bg}]}><Header title="Radar"/><ScrollView contentContainerStyle={s.scroll}><View style={s.radarTabs}>{[['heart','Love',pink],['people','Friends',purple],['star','Events','#f5ad12']].map(([icon,x,color]:any)=><TouchableOpacity key={x} onPress={()=>{setMode(x);setIndex(0);}} style={[s.radarTab,{backgroundColor:mode===x?color:p.surface}]}><Icon name={icon} color={mode===x?'#fff':color} size={22}/><Text style={{color:mode===x?'#fff':p.text,fontWeight:'700'}}>{p.t(x)}</Text></TouchableOpacity>)}</View><View style={s.location}><Icon name="location-outline" size={24} color={p.text}/><Text style={[s.locationText,{color:p.text}]}>{current?.city||p.t('Nearby people')}</Text><TouchableOpacity onPress={setNearbyLocation} style={s.travel}><Icon name="refresh" color={pink}/><Text style={s.pinkText}>{p.t('Use my location')}</Text></TouchableOpacity></View><Text style={[s.label,{color:p.text}]}>{p.t(mode==='Events'?'Explore people with shared interests':mode==='Friends'?'Find friends nearby':'People nearby')}</Text><View style={s.chips}>{['All interests','Coffee','Hiking','Music'].map(x=><TouchableOpacity onPress={()=>{setInterest(x);setIndex(0);}} key={x} style={[s.mapChip,{backgroundColor:interest===x?pink:p.surface}]}><Text style={{color:interest===x?'#fff':p.text}}>{p.t(x)}</Text></TouchableOpacity>)}</View>{loading?<ActivityIndicator color={pink} style={{marginTop:30}}/>:current?<><TouchableOpacity onPress={()=>Alert.alert(`${current.name}${current.age?`, ${current.age}`:''}`,[current.bio,current.city,current.jobTitle,current.interests?.join(' · ')].filter(Boolean).join('\n\n')||p.t('No extra profile details.'))} style={[s.radarCard,{backgroundColor:p.surface,marginTop:14}]}><Avatar uri={current.images?.[0]||photos.sara} size={72}/><View style={s.chatCopy}><Text style={[s.connectionName,{color:p.text}]}>{current.name}{current.age?`, ${current.age}`:''}</Text><Text style={[s.detail,{color:p.muted}]}>{current.city||p.t('Nearby')} · {current.distance!=null?`${(current.distance/1000).toFixed(1)} km away`:''}</Text><Text style={[s.detail,{color:p.muted}]}>{(current.interests??[]).filter((x:string)=>interest==='All interests'||x.toLowerCase().includes(interest.toLowerCase())).join(' · ')||'Shared interests'}</Text></View></TouchableOpacity><View style={s.radarButtons}><TouchableOpacity onPress={()=>act('pass')} style={[s.outlineButton,{minWidth:48,paddingHorizontal:14}]} accessibilityLabel={p.t('Pass')}><Icon name="close" size={19} color={pink}/></TouchableOpacity><TouchableOpacity onPress={()=>Alert.alert(`${current.name}${current.age?`, ${current.age}`:''}`,[current.bio,current.city,current.jobTitle,current.education,current.dailyRoutine,current.additionalInfo,current.interests?.join(' · ')].filter(Boolean).join('\n\n')||p.t('No extra profile details.'))} style={s.outlineButton}><Text style={s.pinkText}>{p.t('View profile')}</Text></TouchableOpacity><TouchableOpacity onPress={()=>act(mode==='Friends'?'connect':'like')} style={s.connectButton}><Text style={{color:'#fff',fontWeight:'700'}}>{p.t(mode==='Friends'?'Connect':'Like')}</Text></TouchableOpacity></View></>:<View style={s.emptyBlock}><Icon name="location-outline" size={38} color={pink}/><Text style={[s.sub,{color:p.muted,textAlign:'center'}]}>{error||p.t('No nearby profiles match these filters. Try another interest or refresh.')}</Text><TouchableOpacity onPress={error.toLowerCase().includes('location')?setNearbyLocation:load} style={s.outlineButton}><Text style={s.pinkText}>{p.t(error.toLowerCase().includes('location')?'Use my location':'Refresh')}</Text></TouchableOpacity></View>}</ScrollView></View>;
}

const s=StyleSheet.create({page:{flex:1},scroll:{paddingHorizontal:16,paddingBottom:25},header:{height:64,paddingHorizontal:18,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},headerTitle:{fontSize:25,fontWeight:'800'},search:{height:42,borderRadius:22,borderWidth:1,flexDirection:'row',alignItems:'center',paddingHorizontal:13,marginTop:5},searchInput:{flex:1,fontSize:15,marginLeft:8},sectionHead:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginTop:13},sectionTitle:{fontWeight:'800',fontSize:18},pinkText:{color:pink,fontWeight:'700'},stories:{flexDirection:'row',justifyContent:'space-between',marginVertical:11},story:{alignItems:'center',width:68},storyName:{fontWeight:'700',fontSize:12,marginTop:4},newBadge:{backgroundColor:pink,color:'#fff',fontSize:11,fontWeight:'800',paddingHorizontal:7,borderRadius:8,marginTop:-18,zIndex:1},online:{position:'absolute',width:15,height:15,borderRadius:8,backgroundColor:'#00bd39',borderWidth:1,borderColor:'#fff'},tabs:{flexDirection:'row',gap:7,marginVertical:7},pill:{flex:1,height:34,borderRadius:18,borderWidth:1,justifyContent:'center',alignItems:'center'},pillText:{fontWeight:'700',fontSize:14},chatRow:{minHeight:59,flexDirection:'row',alignItems:'center',gap:11,borderBottomWidth:1,paddingVertical:6},chatCopy:{flex:1},chatName:{fontWeight:'800',fontSize:16},chatMessage:{fontSize:14,marginTop:2},time:{fontSize:13,textAlign:'right'},unread:{backgroundColor:pink,color:'#fff',width:20,height:20,textAlign:'center',borderRadius:10,marginTop:4,overflow:'hidden',fontWeight:'700'},friendTag:{fontSize:11,paddingHorizontal:6,backgroundColor:'#fff0f4',color:'#536078',borderRadius:8},sub:{fontSize:14,marginTop:3},emptyBlock:{alignItems:'center',paddingTop:45,gap:12},emptySearch:{textAlign:'center',marginTop:35,fontSize:15},outlineButton:{height:41,borderWidth:1.5,borderColor:pink,borderRadius:22,justifyContent:'center',alignItems:'center',paddingHorizontal:35},conversationHeader:{height:67,paddingHorizontal:16,flexDirection:'row',alignItems:'center',gap:10,borderBottomWidth:1},messageList:{padding:16,gap:12},messageRow:{maxWidth:'82%'},messageMine:{alignSelf:'flex-end',alignItems:'flex-end'},messageTheirs:{alignSelf:'flex-start'},messageBubble:{paddingHorizontal:14,paddingVertical:10,borderRadius:17},messageTime:{fontSize:11,marginTop:3},composer:{borderTopWidth:1,padding:10,flexDirection:'row',gap:8,alignItems:'center'},composerInput:{flex:1,height:42,borderRadius:22,paddingHorizontal:15},sendButton:{width:42,height:42,borderRadius:21,alignItems:'center',justifyContent:'center',backgroundColor:pink},profileScroll:{padding:16,paddingBottom:25},profileTop:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},profileAvatar:{width:128,height:128,borderRadius:64,borderWidth:2,borderColor:pink,alignSelf:'center',marginTop:4},profileName:{fontWeight:'800',fontSize:22,textAlign:'center',marginTop:5},editButton:{borderWidth:1.5,borderColor:pink,height:39,borderRadius:21,flexDirection:'row',justifyContent:'center',alignItems:'center',gap:7,marginTop:9},stats:{flexDirection:'row',justifyContent:'space-around',paddingVertical:12,borderRadius:14,backgroundColor:'#f5f7fa',marginTop:8},statNumber:{fontSize:17,fontWeight:'800',textAlign:'center'},statLabel:{fontSize:12,textAlign:'center'},label:{fontWeight:'800',fontSize:14,marginTop:11,marginBottom:5},intention:{height:39,borderRadius:12,backgroundColor:'#ffe8ef',paddingHorizontal:14,flexDirection:'row',alignItems:'center',gap:11},detail:{fontSize:13,lineHeight:18},chips:{flexDirection:'row',flexWrap:'wrap',gap:6},chip:{backgroundColor:'#ffe8ef',borderRadius:14,paddingVertical:5,paddingHorizontal:17,minWidth:'30%',alignItems:'center'},chipText:{fontSize:12,color:pink},photoGrid:{flexDirection:'row',gap:6},gridImage:{width:(width-44)/3,height:82,borderRadius:8},likeGrid:{flexDirection:'row',flexWrap:'wrap',gap:8,marginTop:10},likeCard:{width:(width-40)/2,height:215},likeImage:{width:'100%',height:160,borderRadius:11},likeCaption:{position:'absolute',top:104,left:0,right:0,height:56,padding:9,borderRadius:11},likeName:{color:'#fff',fontWeight:'800',fontSize:17},likeDistance:{color:'#fff',fontSize:12,fontWeight:'700'},likeActions:{height:45,flexDirection:'row',alignItems:'center',gap:7},pass:{width:42,height:39,borderRadius:21,backgroundColor:'#f0f3f6',justifyContent:'center',alignItems:'center'},likeBack:{flex:1,height:39,borderRadius:20,backgroundColor:pink,alignItems:'center',justifyContent:'center',flexDirection:'row',gap:4},likeBackText:{color:'#fff',fontWeight:'700'},connectionsTitle:{fontSize:20,fontWeight:'800',marginTop:12},connection:{height:74,flexDirection:'row',alignItems:'center',gap:11,borderBottomWidth:1},connectionName:{fontSize:19,fontWeight:'800'},typeTag:{fontSize:12,overflow:'hidden',paddingHorizontal:8,paddingVertical:3,borderRadius:10},editScroll:{padding:16,paddingTop:0},editPhotos:{flexDirection:'row',flexWrap:'wrap',gap:7,marginTop:7},editPhoto:{width:(width-46)/3,height:80,borderRadius:8},addPhoto:{width:(width-46)/3,height:54,borderRadius:8,borderWidth:1,borderStyle:'dashed',justifyContent:'center',alignItems:'center'},addPlus:{fontSize:30,color:pink},bioBox:{borderWidth:1,borderRadius:11,padding:10},bioInput:{borderWidth:1,borderRadius:11,padding:10,minHeight:62,textAlignVertical:'top',fontSize:13},nameInput:{height:40,borderBottomWidth:1,flexDirection:'row',alignItems:'center',gap:12,paddingHorizontal:10},nameTextInput:{flex:1,fontSize:13},editRow:{height:38,borderBottomWidth:1,flexDirection:'row',alignItems:'center',gap:12,paddingHorizontal:10},rowLabel:{fontSize:13,flex:1},rowValue:{fontSize:12},preview:{height:32,borderWidth:1.5,borderColor:pink,borderRadius:16,flexDirection:'row',gap:8,justifyContent:'center',alignItems:'center',marginTop:15},discoveryImage:{height:405,width:'100%',borderRadius:16,marginTop:4},discoveryInfo:{position:'absolute',top:422,left:16,right:16,height:125,justifyContent:'flex-end',padding:13,borderRadius:16},discoveryName:{fontSize:27,color:'#fff',fontWeight:'800'},discoverySub:{color:'#fff',fontSize:16},discoveryChips:{flexDirection:'row',gap:7,marginTop:10},cardChip:{color:pink,borderColor:pink,borderWidth:1,borderRadius:13,paddingHorizontal:13,paddingVertical:4,backgroundColor:'#16131a',fontSize:12},bigActions:{flexDirection:'row',justifyContent:'space-around',alignItems:'center',marginTop:27},bigPass:{width:65,height:65,borderRadius:34,justifyContent:'center',alignItems:'center',backgroundColor:'#f4f5f7'},bigLike:{width:82,height:82,borderRadius:42,backgroundColor:pink,justifyContent:'center',alignItems:'center'},radarTabs:{flexDirection:'row',gap:7,marginVertical:5},radarTab:{flex:1,height:39,borderRadius:20,justifyContent:'center',alignItems:'center',flexDirection:'row',gap:7},location:{height:45,flexDirection:'row',alignItems:'center',gap:8},locationText:{fontWeight:'700',fontSize:16,flex:1},travel:{borderWidth:1.3,borderColor:pink,borderRadius:18,padding:7,flexDirection:'row',gap:5},mapChip:{paddingHorizontal:17,paddingVertical:7,borderRadius:17},fakeMap:{height:305,marginHorizontal:-16,marginTop:8,overflow:'hidden',position:'relative'},mapRoad:{fontSize:52,position:'absolute',top:110,left:0,fontWeight:'800'},mapCity:{position:'absolute',top:180,left:'40%',fontSize:21,fontWeight:'800'},mapPerson:{position:'absolute',alignItems:'center'},shared:{backgroundColor:'#fff',borderRadius:11,paddingHorizontal:7,paddingVertical:2,fontSize:11,fontWeight:'700',marginTop:-3},radarCard:{marginTop:-2,borderRadius:15,padding:11,flexDirection:'row',gap:12},radarButtons:{flexDirection:'row',gap:8,marginTop:8},connectButton:{flex:1,backgroundColor:pink,borderRadius:21,alignItems:'center',justifyContent:'center'},homeScroll:{padding:16,paddingBottom:24},homeTop:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginTop:5},homeLogo:{fontSize:27,fontWeight:'800'},homeStories:{flexDirection:'row',marginHorizontal:-5},addStory:{width:63,height:63,borderRadius:33,backgroundColor:'#ffe8ef',borderWidth:1,borderColor:'#fff0f4',justifyContent:'center',alignItems:'center'},addStoryText:{fontSize:35,color:pink,fontWeight:'200'},feedCard:{borderBottomWidth:1,paddingTop:9,paddingBottom:12},feedHead:{flexDirection:'row',alignItems:'center',gap:9},feedImage:{width:'100%',height:235,borderRadius:12,marginTop:9},feedCaption:{fontSize:14,fontWeight:'700',marginTop:7},feedActions:{flexDirection:'row',alignItems:'center',gap:23,marginTop:8},feedCount:{fontWeight:'700',fontSize:14},interested:{marginLeft:'auto',flexDirection:'row',borderWidth:1,borderColor:pink,borderRadius:18,paddingHorizontal:13,paddingVertical:7,gap:5},modalBackdrop:{flex:1,backgroundColor:'rgba(0,0,0,.55)',justifyContent:'center',padding:22},modalCard:{borderRadius:16,padding:18,gap:10},postInput:{minHeight:120,borderWidth:1,borderRadius:12,padding:12,textAlignVertical:'top'},modalActions:{flexDirection:'row',justifyContent:'flex-end',alignItems:'center',gap:20,marginTop:5},commentComposer:{flexDirection:'row',gap:8,alignItems:'center'},notificationRow:{minHeight:76,flexDirection:'row',alignItems:'center',gap:12,padding:12,borderBottomWidth:1,borderRadius:10},notificationDot:{width:9,height:9,borderRadius:5,backgroundColor:pink},storyViewer:{flex:1,justifyContent:'center'},storyClose:{position:'absolute',top:46,right:18,zIndex:2,padding:8},storyMedia:{width:'100%',height:'84%',resizeMode:'contain'},storyAuthor:{position:'absolute',top:50,left:18,color:'#fff',fontSize:17,fontWeight:'700'}});
