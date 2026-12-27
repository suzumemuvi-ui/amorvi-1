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
import { useTheme } from '../context/ThemeContext';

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
  const { dark } = useTheme();
  const inactive = dark ? 'rgba(255,255,255,0.78)' : '#64748b';
  const icon = (name: string) => ({ color, size }: any) => <Icon name={name} size={size} color={color}/>;
  return <Tab.Navigator screenOptions={{ headerShown:false, tabBarStyle:{ backgroundColor:dark?'#08131d':'#fff', borderTopWidth:dark?1:0, borderTopColor:'rgba(100,116,139,0.14)', height:82, paddingTop:7, elevation:dark?0:8 }, tabBarBackground:()=> <LinearGradient colors={dark?['rgba(8,19,29,0.98)','rgba(8,19,29,0.98)']:['rgba(255,255,255,0.98)','rgba(255,255,255,0.98)']} start={{x:0,y:0}} end={{x:1,y:1}} style={{flex:1,marginHorizontal:13,marginBottom:5,borderRadius:25,borderWidth:1,borderColor:dark?'rgba(255,255,255,0.12)':'rgba(15,23,42,0.08)'}} />, tabBarActiveTintColor:'#f20b5f', tabBarInactiveTintColor:inactive, tabBarLabelStyle:{fontSize:11,fontWeight:'700'} }}>
    <Tab.Screen name="Home" component={HomeStack} options={{tabBarLabel:t('Home'),tabBarIcon:icon('home-outline')}}/>
    <Tab.Screen name="Amorvi" component={AmorviScreen} options={{tabBarLabel:t('Amorvi'),tabBarIcon:icon('flame-outline')}}/>
    <Tab.Screen name="Radar" component={RadarScreen} options={{tabBarLabel:t('Radar'),tabBarIcon:icon('radio-button-on-outline')}}/>
    <Tab.Screen name="Chats" component={ChatStack} options={{tabBarLabel:t('Chats'),tabBarIcon:icon('chatbubble-outline'), tabBarBadge:'3', tabBarBadgeStyle:{backgroundColor:'#f20b5f',color:'#fff',fontSize:10}}}/>
    <Tab.Screen name="Profile" component={ProfileStack} options={{tabBarLabel:t('Profile'),tabBarIcon:icon('person-outline')}}/>
  </Tab.Navigator>;
}
