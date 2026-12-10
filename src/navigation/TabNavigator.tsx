import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import Icon from 'react-native-vector-icons/Ionicons';
import LinearGradient from 'react-native-linear-gradient';
import {
  AmorviScreen,
  ChatsScreen,
  ConnectionsScreen,
  ConversationScreen,
  EditProfileScreen,
  HomeDesignScreen,
  LikesScreen,
  NotificationsDesignScreen,
  ProfileScreen,
} from '../screens/DesignScreens';
import RadarScreen from '../screens/RadarScreen';
import SettingsScreen from '../screens/SettingsScreen';
import AccountScreen from '../screens/AccountScreen';
import { useLanguage } from '../context/LanguageContext';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

function ProfileStack() {
  return <Stack.Navigator screenOptions={{ headerShown: false }}>
    <Stack.Screen name="ProfileMain" component={ProfileScreen}/>
    <Stack.Screen name="EditProfile" component={EditProfileScreen}/>
    <Stack.Screen name="Likes" component={LikesScreen}/>
    <Stack.Screen name="Connections" component={ConnectionsScreen}/>
    <Stack.Screen name="Settings" component={SettingsScreen}/>
    <Stack.Screen name="Account" component={AccountScreen}/>
  </Stack.Navigator>;
}

function HomeStack() {
  return <Stack.Navigator screenOptions={{ headerShown: false }}><Stack.Screen name="HomeMain" component={HomeDesignScreen}/><Stack.Screen name="Notifications" component={NotificationsDesignScreen}/></Stack.Navigator>;
}

function ChatStack() {
  return <Stack.Navigator screenOptions={{ headerShown: false }}>
    <Stack.Screen name="ChatList" component={ChatsScreen}/>
    <Stack.Screen name="Conversation" component={ConversationScreen}/>
  </Stack.Navigator>;
}

export default function TabNavigator() {
  const { t } = useLanguage();
  const inactive = 'rgba(255,255,255,0.82)';
  const icon = (name: string) => ({ color, size }: any) => <Icon name={name} size={size} color={color}/>;
  return <Tab.Navigator screenOptions={{ headerShown:false, tabBarStyle:{ backgroundColor:'#201744', borderTopWidth:0, height:82, paddingTop:7, elevation:0 }, tabBarBackground:()=> <LinearGradient colors={['rgba(39,24,78,0.88)','rgba(22,21,69,0.94)']} start={{x:0,y:0}} end={{x:1,y:1}} style={{flex:1,marginHorizontal:13,marginBottom:5,borderRadius:29,borderWidth:1,borderColor:'rgba(255,255,255,0.25)'}} />, tabBarActiveTintColor:'#ff4da9', tabBarInactiveTintColor:inactive, tabBarLabelStyle:{fontSize:11,fontWeight:'700'} }}>
    <Tab.Screen name="Home" component={HomeStack} options={{tabBarLabel:t('Home'),tabBarIcon:icon('home-outline')}}/>
    <Tab.Screen name="Amorvi" component={AmorviScreen} options={{tabBarLabel:t('Amorvi'),tabBarIcon:icon('flame-outline')}}/>
    <Tab.Screen name="Radar" component={RadarScreen} options={{tabBarLabel:t('Radar'),tabBarIcon:icon('radio-button-on-outline')}}/>
    <Tab.Screen name="Chats" component={ChatStack} options={{tabBarLabel:t('Chats'),tabBarIcon:icon('chatbubble-outline'), tabBarBadge:'3', tabBarBadgeStyle:{backgroundColor:'#ff075b',color:'#fff',fontSize:10}}}/>
    <Tab.Screen name="Profile" component={ProfileStack} options={{tabBarLabel:t('Profile'),tabBarIcon:icon('person-outline')}}/>
  </Tab.Navigator>;
}
